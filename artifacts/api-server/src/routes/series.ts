import { Router, type IRouter } from "express";
import { eq, desc, asc } from "drizzle-orm";
import { db, seriesTable, videosTable } from "@workspace/db";
import { z } from "zod";

const router: IRouter = Router();

function serializable<T>(row: T): T {
  return JSON.parse(JSON.stringify(row)) as T;
}

const CreateSeriesBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(1000).nullable().optional(),
  coverImageUrl: z.string().nullable().optional(),
  genre: z.string().max(100).nullable().optional(),
});

const SeriesParams = z.object({ id: z.coerce.number().int().positive() });

router.get("/series", async (req, res): Promise<void> => {
  const rows = await db.select().from(seriesTable).orderBy(desc(seriesTable.createdAt));
  res.json(serializable(rows));
});

router.post("/series", async (req, res): Promise<void> => {
  const parsed = CreateSeriesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [row] = await db.insert(seriesTable).values(parsed.data).returning();
  res.status(201).json(serializable(row));
});

router.get("/series/:id", async (req, res): Promise<void> => {
  const params = SeriesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [series] = await db.select().from(seriesTable).where(eq(seriesTable.id, params.data.id));
  if (!series) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  const episodes = await db
    .select()
    .from(videosTable)
    .where(eq(videosTable.seriesId, params.data.id))
    .orderBy(asc(videosTable.seasonNumber), asc(videosTable.episodeNumber));
  res.json(serializable({ ...series, episodes }));
});

router.patch("/series/:id", async (req, res): Promise<void> => {
  const params = SeriesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateSeriesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [row] = await db
    .update(seriesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(seriesTable.id, params.data.id))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  res.json(serializable(row));
});

router.delete("/series/:id", async (req, res): Promise<void> => {
  const params = SeriesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  // Unlink episodes but don't delete them
  await db
    .update(videosTable)
    .set({ seriesId: null, episodeNumber: null })
    .where(eq(videosTable.seriesId, params.data.id));
  await db.delete(seriesTable).where(eq(seriesTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
