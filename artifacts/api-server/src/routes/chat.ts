import { Router, type IRouter } from "express";
import { eq, gt, asc } from "drizzle-orm";
import { db, chatMessagesTable } from "@workspace/db";
import { z } from "zod";

const router: IRouter = Router();

function serializable<T>(row: T): T {
  return JSON.parse(JSON.stringify(row)) as T;
}

const ChatParams = z.object({ id: z.coerce.number().int().positive() });
const PostBody = z.object({
  username: z.string().min(1).max(50).trim(),
  message: z.string().min(1).max(500).trim(),
});
const SinceQuery = z.object({ since: z.coerce.number().int().optional() });

router.get("/videos/:id/chat", async (req, res): Promise<void> => {
  const params = ChatParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const query = SinceQuery.safeParse(req.query);
  const since = query.success ? query.data.since : undefined;

  let rows;
  if (since !== undefined) {
    rows = await db
      .select()
      .from(chatMessagesTable)
      .where(
        eq(chatMessagesTable.videoId, params.data.id),
      )
      .orderBy(asc(chatMessagesTable.createdAt));
    rows = rows.filter((r) => r.id > since);
  } else {
    rows = await db
      .select()
      .from(chatMessagesTable)
      .where(eq(chatMessagesTable.videoId, params.data.id))
      .orderBy(asc(chatMessagesTable.createdAt));
    // Return last 100 messages
    rows = rows.slice(-100);
  }

  res.json(serializable(rows));
});

router.post("/videos/:id/chat", async (req, res): Promise<void> => {
  const params = ChatParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = PostBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [row] = await db
    .insert(chatMessagesTable)
    .values({ videoId: params.data.id, ...parsed.data })
    .returning();
  res.status(201).json(serializable(row));
});

export default router;
