import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.databaseFile), { recursive: true });
export const db = new Database(config.databaseFile);
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    video_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    channel_title TEXT,
    published_at TEXT,
    added_at TEXT,
    description TEXT,
    url TEXT NOT NULL,
    privacy_status TEXT,
    duration_seconds INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    first_seen_at TEXT NOT NULL,
    processed_at TEXT,
    input_tokens INTEGER,
    output_tokens INTEGER,
    thought_tokens INTEGER,
    tool_use_tokens INTEGER,
    error_message TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status);
`);

// Migração idempotente para bancos criados pelo MVP anterior.
const columns = new Set(db.prepare('PRAGMA table_info(videos)').all().map((column) => column.name));
if (!columns.has('privacy_status')) db.exec('ALTER TABLE videos ADD COLUMN privacy_status TEXT');
if (!columns.has('duration_seconds')) db.exec('ALTER TABLE videos ADD COLUMN duration_seconds INTEGER');
if (!columns.has('thought_tokens')) db.exec('ALTER TABLE videos ADD COLUMN thought_tokens INTEGER');
if (!columns.has('tool_use_tokens')) db.exec('ALTER TABLE videos ADD COLUMN tool_use_tokens INTEGER');

export function hasAnyVideos() {
  return db.prepare('SELECT 1 FROM videos LIMIT 1').get() !== undefined;
}

export function getKnownVideoIds() {
  return new Set(db.prepare('SELECT video_id FROM videos').all().map((row) => row.video_id));
}

export function insertVideo(video) {
  db.prepare(`
    INSERT OR IGNORE INTO videos
      (video_id, title, channel_title, published_at, added_at, description, url, privacy_status, duration_seconds, status, first_seen_at)
    VALUES
      (@video_id, @title, @channel_title, @published_at, @added_at, @description, @url, @privacy_status, @duration_seconds, @status, @first_seen_at)
  `).run({ ...video, privacy_status: video.privacy_status ?? 'unknown', duration_seconds: video.duration_seconds ?? null });
}


export function refreshVideoMetadata(video) {
  db.prepare(`UPDATE videos SET
    privacy_status = @privacy_status,
    duration_seconds = @duration_seconds,
    title = @title,
    channel_title = @channel_title,
    published_at = @published_at,
    added_at = @added_at,
    description = @description,
    url = @url
    WHERE video_id = @video_id`).run({
      ...video,
      privacy_status: video.privacy_status ?? 'unknown',
      duration_seconds: video.duration_seconds ?? null
    });
}

export function markProcessed(videoId, usage = {}) {
  db.prepare(`UPDATE videos
    SET status='processed', processed_at=?, input_tokens=?, output_tokens=?, thought_tokens=?, tool_use_tokens=?, error_message=NULL
    WHERE video_id=?`).run(
      new Date().toISOString(), usage.input_tokens ?? null, usage.output_tokens ?? null,
      usage.thought_tokens ?? null, usage.tool_use_tokens ?? null, videoId
    );
}

export function markSkipped(videoId, reason) {
  db.prepare("UPDATE videos SET status='skipped', error_message=? WHERE video_id=?").run(reason, videoId);
}

export function getPendingVideos(limit) {
  return db.prepare(`SELECT * FROM videos WHERE status='pending' ORDER BY COALESCE(added_at, first_seen_at) DESC LIMIT ?`).all(limit);
}

export function closeDb() {
  db.close();
}
