import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { eq } from "drizzle-orm";
import { db, videosTable, type VideoQuality } from "@workspace/db";
import { logger } from "./logger";

export const UPLOADS_DIR = path.resolve(process.cwd(), "../../uploads");

export function getTranscodeDir(videoId: number): string {
  return path.join(UPLOADS_DIR, "transcoded", String(videoId));
}

export function getVideoUrl(filename: string): string {
  return `/uploads/${filename}`;
}

export function getTranscodedUrl(videoId: number, quality: string): string {
  return `/uploads/transcoded/${videoId}/${quality}.mp4`;
}

export function getThumbnailUrl(videoId: number): string {
  return `/uploads/transcoded/${videoId}/thumbnail.jpg`;
}

/**
 * Run ffprobe to get video dimensions and duration
 */
async function probeVideo(inputPath: string): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const args = [
      "-v", "quiet",
      "-print_format", "json",
      "-show_streams",
      "-show_format",
      inputPath,
    ];

    let stdout = "";
    let stderr = "";

    const proc = spawn("ffprobe", args);
    proc.stdout.on("data", (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`ffprobe failed (code ${code}): ${stderr}`));
        return;
      }
      try {
        const info = JSON.parse(stdout);
        const videoStream = info.streams?.find((s: { codec_type: string }) => s.codec_type === "video");
        const duration = parseFloat(info.format?.duration ?? "0");
        const width = videoStream?.width ?? 0;
        const height = videoStream?.height ?? 0;
        resolve({ width, height, duration });
      } catch (e) {
        reject(new Error(`Failed to parse ffprobe output: ${e}`));
      }
    });

    proc.on("error", reject);
  });
}

/**
 * Run FFmpeg to transcode to a specific height, saving as output path.
 * Uses libx264 + aac, which has universal browser support.
 */
async function transcodeToQuality(
  inputPath: string,
  outputPath: string,
  targetHeight: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-i", inputPath,
      "-vf", `scale=-2:${targetHeight}`,
      "-c:v", "libx264",
      "-preset", "ultrafast",
      "-crf", "28",
      "-threads", "0",
      "-c:a", "aac",
      "-b:a", "128k",
      "-movflags", "+faststart",
      "-y",
      outputPath,
    ];

    let stderr = "";
    const proc = spawn("ffmpeg", args);
    proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`FFmpeg failed for ${targetHeight}p (code ${code}): ${stderr.slice(-500)}`));
      } else {
        resolve();
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`FFmpeg spawn error: ${err.message}`));
    });
  });
}

/**
 * Extract a thumbnail at ~5 seconds (or 10% into the video)
 */
async function extractThumbnail(
  inputPath: string,
  outputPath: string,
  duration: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const seekTime = Math.min(5, duration * 0.1);
    const args = [
      "-ss", String(seekTime),
      "-i", inputPath,
      "-frames:v", "1",
      "-vf", "scale=-2:360",
      "-q:v", "3",
      "-y",
      outputPath,
    ];

    let stderr = "";
    const proc = spawn("ffmpeg", args);
    proc.stderr.on("data", (d: Buffer) => { stderr += d.toString(); });

    proc.on("close", (code) => {
      if (code !== 0) {
        // Thumbnail failure is non-fatal — just log and continue
        logger.warn({ stderr: stderr.slice(-200) }, "Thumbnail extraction failed (non-fatal)");
        resolve();
      } else {
        resolve();
      }
    });

    proc.on("error", () => resolve()); // non-fatal
  });
}

const QUALITIES = [
  { name: "1080p", height: 1080 },
  { name: "720p", height: 720 },
  { name: "480p", height: 480 },
] as const;

/**
 * Main transcoding function — runs in background after upload.
 * Marks the video as 'processing', transcodes each applicable quality,
 * then marks it as 'done' (or 'error' if all qualities fail).
 */
export async function transcodeVideo(videoId: number, filename: string): Promise<void> {
  const inputPath = path.join(UPLOADS_DIR, filename);
  const transcodeDir = getTranscodeDir(videoId);

  logger.info({ videoId, filename }, "Starting transcoding");

  // Mark as processing
  await db
    .update(videosTable)
    .set({ transcodeStatus: "processing" })
    .where(eq(videosTable.id, videoId));

  // Probe source
  let probeResult: { width: number; height: number; duration: number };
  try {
    probeResult = await probeVideo(inputPath);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    logger.error({ videoId, err: errMsg }, "ffprobe failed");
    await db
      .update(videosTable)
      .set({ transcodeStatus: "error", transcodeError: `Probe failed: ${errMsg}` })
      .where(eq(videosTable.id, videoId));
    return;
  }

  const { width, height: srcHeight, duration } = probeResult;
  logger.info({ videoId, width, srcHeight, duration }, "Probed source video");

  // Update duration in DB now that we know it
  await db
    .update(videosTable)
    .set({ duration })
    .where(eq(videosTable.id, videoId));

  // Ensure transcode directory exists
  fs.mkdirSync(transcodeDir, { recursive: true });

  // Extract thumbnail (non-fatal)
  const thumbnailPath = path.join(transcodeDir, "thumbnail.jpg");
  await extractThumbnail(inputPath, thumbnailPath, duration);
  if (fs.existsSync(thumbnailPath)) {
    await db
      .update(videosTable)
      .set({ thumbnailUrl: getThumbnailUrl(videoId) })
      .where(eq(videosTable.id, videoId));
  }

  // Only transcode to resolutions at or below source height (no upscaling)
  // Also include the source resolution as "original" if it doesn't match any preset
  const applicableQualities = QUALITIES.filter((q) => q.height <= srcHeight);

  if (applicableQualities.length === 0) {
    // Source is lower than 480p — just mark original as the only quality
    logger.warn({ videoId, srcHeight }, "Source resolution below 480p, skipping transcode");
    // Calculate approximate output dimensions for original
    const origWidth = width;
    const origHeight = srcHeight;
    const originalQuality: VideoQuality = {
      quality: "Original",
      filename: filename,
      fileSize: fs.statSync(inputPath).size,
      width: origWidth,
      height: origHeight,
    };
    await db
      .update(videosTable)
      .set({ transcodeStatus: "done", qualities: [originalQuality] })
      .where(eq(videosTable.id, videoId));
    return;
  }

  // All qualities run in parallel — each updates the DB the moment it finishes
  // so the watch page can show each resolution as soon as it's ready.
  const completedQualities: VideoQuality[] = [];
  let lastError: string | null = null;

  await Promise.all(
    applicableQualities.map(async (q) => {
      const outputPath = path.join(transcodeDir, `${q.name}.mp4`);
      logger.info({ videoId, quality: q.name }, "Transcoding quality (parallel)");

      try {
        await transcodeToQuality(inputPath, outputPath, q.height);

        const aspectRatio = width / srcHeight;
        const outWidth = Math.round((aspectRatio * q.height) / 2) * 2;
        const fileSize = fs.existsSync(outputPath) ? fs.statSync(outputPath).size : 0;

        const newQuality: VideoQuality = {
          quality: q.name,
          filename: `transcoded/${videoId}/${q.name}.mp4`,
          fileSize,
          width: outWidth,
          height: q.height,
        };

        // JS is single-threaded — push is atomic between async boundaries
        completedQualities.push(newQuality);

        // Persist immediately so watch page can switch to this quality right away
        const sorted = [...completedQualities].sort((a, b) => b.height - a.height);
        await db
          .update(videosTable)
          .set({ qualities: sorted })
          .where(eq(videosTable.id, videoId));

        logger.info({ videoId, quality: q.name, fileSize }, "Quality transcoded successfully");
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        logger.error({ videoId, quality: q.name, err: lastError }, "Quality transcode failed");
      }
    }),
  );

  if (completedQualities.length === 0) {
    await db
      .update(videosTable)
      .set({ transcodeStatus: "error", transcodeError: lastError ?? "All qualities failed" })
      .where(eq(videosTable.id, videoId));
    logger.error({ videoId }, "All transcode qualities failed");
  } else {
    await db
      .update(videosTable)
      .set({ transcodeStatus: "done" })
      .where(eq(videosTable.id, videoId));
    logger.info({ videoId, completedCount: completedQualities.length }, "Transcoding complete");
  }
}
