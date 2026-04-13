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
  GetVideoResponse,
  UpdateVideoResponse,
  IncrementViewResponse,
  ListVideosResponse,
  GetVideoStatsResponse,
  GetRecentVideosResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

const UPLOADS_DIR = path.resolve(process.cwd(), "../../uploads");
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
  limits: { fileSize: 5 * 1024 * 1024 * 1024 }, // 5GB
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("video/")) {
      cb(null, true);
    } else {
      cb(new Error("Only video files are allowed"));
    }
  },
});

router.post("/videos/upload", upload.single("file"), async (req, res): Promise<void> => {
  if (!req.file) {
    res.status(400).json({ error: "No video file provided" });
    return;
  }

  const title = (req.body.title as string) || req.file.originalname.replace(/\.[^/.]+$/, "");
  const description = (req.body.description as string) || null;
  const genre = (req.body.genre as string) || null;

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
    })
    .returning();

  req.log.info({ videoId: video.id }, "Video uploaded");
  res.status(201).json(GetVideoResponse.parse(video));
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
  res.json(GetRecentVideosResponse.parse(videos));
});

router.get("/videos", async (req, res): Promise<void> => {
  const parsed = ListVideosQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { genre, search } = parsed.data;

  let query = db.select().from(videosTable).orderBy(desc(videosTable.createdAt)).$dynamic();

  if (genre) {
    query = query.where(eq(videosTable.genre, genre));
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
  res.json(ListVideosResponse.parse(filtered));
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
  res.json(GetVideoResponse.parse(video));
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
  res.json(UpdateVideoResponse.parse(video));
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

  // Delete the file from disk
  const filePath = path.join(UPLOADS_DIR, video.filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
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
  res.json(IncrementViewResponse.parse(video));
});

export default router;
