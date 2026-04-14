import { pgTable, text, serial, timestamp, integer, real, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const VideoQualitySchema = z.object({
  quality: z.string(),
  filename: z.string(),
  fileSize: z.number(),
  width: z.number(),
  height: z.number(),
});
export type VideoQuality = z.infer<typeof VideoQualitySchema>;

export const videosTable = pgTable("videos", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  genre: text("genre"),
  filename: text("filename").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: text("mime_type").notNull(),
  duration: real("duration"),
  viewCount: integer("view_count").notNull().default(0),
  thumbnailUrl: text("thumbnail_url"),
  transcodeStatus: text("transcode_status").notNull().default("pending"),
  transcodeError: text("transcode_error"),
  qualities: jsonb("qualities").$type<VideoQuality[]>().default([]),
  // Series / episode fields
  seriesId: integer("series_id"),
  episodeNumber: integer("episode_number"),
  seasonNumber: integer("season_number").default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertVideoSchema = createInsertSchema(videosTable).omit({
  id: true,
  viewCount: true,
  transcodeStatus: true,
  transcodeError: true,
  qualities: true,
  createdAt: true,
  updatedAt: true,
});
export type InsertVideo = z.infer<typeof insertVideoSchema>;
export type Video = typeof videosTable.$inferSelect;
