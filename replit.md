# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **File uploads**: Multer (disk storage, /uploads directory)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Artifacts

### StreamVault (`artifacts/streamvault`)

A Crunchyroll-style video streaming platform.

**Pages:**
- `/` — Home: hero banner, recent videos, browse library
- `/upload` — Upload page with real XHR-based progress tracking
- `/library` — Full video grid with search, genre filter, and stats
- `/watch/:id` — Video player with view count tracking

**Key features:**
- Video upload via POST /api/videos/upload (multipart/form-data)
- Real upload progress using XMLHttpRequest `onprogress` events (actual network speed, not fake)
- Videos served as static files from `/uploads/` path
- Automatic view count increment on watch page

### API Server (`artifacts/api-server`)

**Routes:**
- `GET /api/videos` — list all videos (supports ?genre=&search= filters)
- `GET /api/videos/stats` — aggregate stats
- `GET /api/videos/recent` — 8 most recent videos
- `GET /api/videos/:id` — single video
- `PATCH /api/videos/:id` — update metadata
- `DELETE /api/videos/:id` — delete video + file
- `POST /api/videos/:id/view` — increment view count
- `POST /api/videos/upload` — upload video file

**Static files:** `/uploads/*` served from workspace root `/uploads/` directory

## Database Schema

### `videos` table

| Column | Type | Notes |
|--------|------|-------|
| id | serial | PK |
| title | text | NOT NULL |
| description | text | nullable |
| genre | text | nullable |
| filename | text | stored filename on disk |
| file_size | integer | bytes |
| mime_type | text | |
| duration | real | seconds, nullable |
| view_count | integer | default 0 |
| thumbnail_url | text | nullable |
| created_at | timestamptz | auto |
| updated_at | timestamptz | auto |

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
