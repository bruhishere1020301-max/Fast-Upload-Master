import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { eq, desc, sql } from "drizzle-orm";
import { db, videosTable } from "@workspace/db";
import {
  ListVideosQueryParams,
  GetVideoParams,
  UpdateVideoParams,
  UpdateVideoBody,
  DeleteVideoParams,
  IncrementViewParams,
  GetTranscodeStatusParams,
  GetVideoResponse,
  UpdateVideoResponse,
  IncrementViewResponse,
  GetTranscodeStatusResponse,
  ListVideosResponse,
  GetVideoStatsResponse,
  GetRecentVideosResponse,
} from "@workspace/api-zod";
import { UPLOADS_DIR, transcodeVideo } from "../lib/transcoder";

const router: IRouter = Router();

/**
 * Converts all Date objects in a DB row to ISO strings so Zod
 * schemas (which expect `string` for date fields) don't reject them.
 */
function serializable<T>(row: T): T {
  return JSON.parse(JSON.stringify(row)) as T;
}

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    cb(null, `${unique}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 * 1024 }, // 10GB — handles large anime files
  fileFilter: (_req, file, cb) => {
    // Accept all video MIME types including common anime containers
    const allowed = [
      "video/mp4",
      "video/webm",
      "video/x-matroska",
      "video/mkv",
      "video/avi",
      "video/x-msvideo",
      "video/quicktime",
      "video/x-flv",
      "video/x-ms-wmv",
      "video/mpeg",
      "video/ogg",
      "video/3gpp",
      "application/octet-stream", // Some browsers send MKV as this
    ];
    // Also accept by extension if MIME type isn't detected properly
    const ext = path.extname(file.originalname).toLowerCase();
    const validExts = [".mp4", ".mkv", ".webm", ".avi", ".mov", ".flv", ".wmv", ".mpg", ".mpeg", ".m4v", ".ts", ".ogv"];
    if (allowed.includes(file.mimetype) || validExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported file type: ${file.mimetype} (${ext})`));
    }
  },
});

router.post("/videos/upload", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "No video file provided" });
    return;
  }

  const title = (req.body.title as string)?.trim() || req.file.originalname.replace(/\.[^/.]+$/, "");
  const description = (req.body.description as string)?.trim() || null;
  const genre = (req.body.genre as string)?.trim() || null;
  const seriesId = req.body.seriesId ? parseInt(req.body.seriesId as string, 10) : null;
  const episodeNumber = req.body.episodeNumber ? parseInt(req.body.episodeNumber as string, 10) : null;
  const seasonNumber = req.body.seasonNumber ? parseInt(req.body.seasonNumber as string, 10) : 1;

  const [video] = await db
    .insert(videosTable)
    .values({
      title,
      description,
      genre,
      filename: req.file.filename,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      thumbnailUrl: null,
      duration: null,
      seriesId: seriesId || null,
      episodeNumber: episodeNumber || null,
      seasonNumber: seasonNumber || 1,
    })
    .returning();

  req.log.info({ videoId: video.id, filename: req.file.filename }, "Video uploaded, queuing transcode");

  // Respond immediately — transcoding happens in background
  res.status(201).json(GetVideoResponse.parse(serializable(video)));

  // Start transcoding in background (don't await)
  transcodeVideo(video.id, req.file.filename).catch((err) => {
    req.log.error({ videoId: video.id, err: String(err) }, "Background transcode crashed");
  });
});

router.get("/videos/stats", async (req, res): Promise<void> => {
  const videos = await db.select().from(videosTable);

  const totalVideos = videos.length;
  const totalViews = videos.reduce((sum, v) => sum + v.viewCount, 0);
  const totalSizeBytes = videos.reduce((sum, v) => sum + v.fileSize, 0);

  const genreCounts: Record<string, number> = {};
  for (const v of videos) {
    const g = v.genre ?? "Uncategorized";
    genreCounts[g] = (genreCounts[g] ?? 0) + 1;
  }

  req.log.info("Fetched video stats");
  res.json(
    GetVideoStatsResponse.parse({
      totalVideos,
      totalViews,
      totalSizeBytes,
      genreCounts,
    }),
  );
});

router.get("/videos/recent", async (req, res): Promise<void> => {
  const videos = await db
    .select()
    .from(videosTable)
    .orderBy(desc(videosTable.createdAt))
    .limit(8);

  req.log.info("Fetched recent videos");
  res.json(GetRecentVideosResponse.parse(serializable(videos)));
});

router.get("/videos", async (req, res): Promise<void> => {
  const parsed = ListVideosQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { genre, search, seriesId } = parsed.data as { genre?: string; search?: string; seriesId?: number };

  let query = db.select().from(videosTable).orderBy(desc(videosTable.createdAt)).$dynamic();

  if (genre) {
    query = query.where(eq(videosTable.genre, genre));
  } else if (seriesId) {
    const { asc } = await import("drizzle-orm");
    query = db
      .select()
      .from(videosTable)
      .where(eq(videosTable.seriesId, seriesId))
      .orderBy(asc(videosTable.seasonNumber), asc(videosTable.episodeNumber))
      .$dynamic();
  }

  const videos = await query;

  const filtered = search
    ? videos.filter(
        (v) =>
          v.title.toLowerCase().includes(search.toLowerCase()) ||
          (v.description?.toLowerCase().includes(search.toLowerCase()) ?? false),
      )
    : videos;

  req.log.info({ count: filtered.length }, "Listed videos");
  res.json(ListVideosResponse.parse(serializable(filtered)));
});

// transcode-status MUST be before /:id to avoid being caught by the param route
router.get("/videos/:id/transcode-status", async (req, res): Promise<void> => {
  const params = GetTranscodeStatusParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [video] = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.id, params.data.id));

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  res.json(GetTranscodeStatusResponse.parse(serializable(video)));
});

router.get("/videos/:id", async (req, res): Promise<void> => {
  const params = GetVideoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [video] = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.id, params.data.id));

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  req.log.info({ videoId: video.id }, "Fetched video");
  res.json(GetVideoResponse.parse(serializable(video)));
});

router.patch("/videos/:id", async (req, res): Promise<void> => {
  const params = UpdateVideoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateVideoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [video] = await db
    .update(videosTable)
    .set(parsed.data)
    .where(eq(videosTable.id, params.data.id))
    .returning();

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  req.log.info({ videoId: video.id }, "Updated video");
  res.json(UpdateVideoResponse.parse(serializable(video)));
});

router.delete("/videos/:id", async (req, res): Promise<void> => {
  const params = DeleteVideoParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [video] = await db
    .delete(videosTable)
    .where(eq(videosTable.id, params.data.id))
    .returning();

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  // Delete original file
  const filePath = path.join(UPLOADS_DIR, video.filename);
  if (fs.existsSync(filePath)) {
    try { fs.unlinkSync(filePath); } catch (_) { /* ignore */ }
  }

  // Delete transcoded directory
  const transcodeDir = path.join(UPLOADS_DIR, "transcoded", String(params.data.id));
  if (fs.existsSync(transcodeDir)) {
    try { fs.rmSync(transcodeDir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
  }

  req.log.info({ videoId: params.data.id }, "Deleted video");
  res.sendStatus(204);
});

router.post("/videos/:id/view", async (req, res): Promise<void> => {
  const params = IncrementViewParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [video] = await db
    .update(videosTable)
    .set({ viewCount: sql`${videosTable.viewCount} + 1` })
    .where(eq(videosTable.id, params.data.id))
    .returning();

  if (!video) {
    res.status(404).json({ error: "Video not found" });
    return;
  }

  req.log.info({ videoId: video.id, viewCount: video.viewCount }, "View incremented");
  res.json(IncrementViewResponse.parse(serializable(video)));
});

export default router;
