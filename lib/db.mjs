import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { samples } from './catalog.mjs';

const file = resolve(/* turbopackIgnore: true */ process.env.STORYVERSE_DB_PATH || 'data/storyverse.sqlite');
const cacheKey = Symbol.for('storyverse.db');

function openDatabase() {
  mkdirSync(dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, nickname TEXT NOT NULL, nickname_key TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', password TEXT,
      google_sub TEXT UNIQUE, role TEXT NOT NULL DEFAULT 'reader',
      avatar BLOB, avatar_type TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS stories (
      id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(id), title TEXT NOT NULL, summary TEXT NOT NULL,
      category TEXT NOT NULL, cover TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', created INTEGER NOT NULL,
      deleted INTEGER, format TEXT NOT NULL DEFAULT 'series' CHECK (format IN ('single', 'series'))
    );
    CREATE TABLE IF NOT EXISTS chapters (
      id TEXT PRIMARY KEY, story_id TEXT NOT NULL REFERENCES stories(id), position INTEGER NOT NULL,
      title TEXT NOT NULL, body TEXT NOT NULL, price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
      published INTEGER NOT NULL DEFAULT 0, UNIQUE(story_id, position)
    );
    CREATE TABLE IF NOT EXISTS story_likes (
      user_id TEXT NOT NULL REFERENCES users(id), story_id TEXT NOT NULL REFERENCES stories(id), PRIMARY KEY(user_id, story_id)
    );
    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id TEXT NOT NULL REFERENCES users(id), story_id TEXT NOT NULL REFERENCES stories(id), PRIMARY KEY(user_id, story_id)
    );
    CREATE TABLE IF NOT EXISTS follows (
      user_id TEXT NOT NULL REFERENCES users(id), author_id TEXT NOT NULL REFERENCES users(id), PRIMARY KEY(user_id, author_id)
    );
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY, story_id TEXT NOT NULL REFERENCES stories(id), user_id TEXT NOT NULL REFERENCES users(id),
      parent_id TEXT REFERENCES comments(id), body TEXT NOT NULL, created INTEGER NOT NULL, deleted INTEGER
    );
    CREATE TABLE IF NOT EXISTS comment_likes (
      user_id TEXT NOT NULL REFERENCES users(id), comment_id TEXT NOT NULL REFERENCES comments(id), PRIMARY KEY(user_id, comment_id)
    );
    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), chapter_id TEXT NOT NULL REFERENCES chapters(id),
      provider_ref TEXT UNIQUE NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0),
      author_amount INTEGER NOT NULL CHECK(author_amount >= 0 AND author_amount <= amount),
      paid_at INTEGER NOT NULL, UNIQUE(user_id, chapter_id)
    );
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY);
    CREATE INDEX IF NOT EXISTS comments_story ON comments(story_id, created);
    CREATE INDEX IF NOT EXISTS stories_author ON stories(author_id, created);
  `);
  database.exec('BEGIN IMMEDIATE');
  try {
    if (!database.prepare("SELECT 1 FROM settings WHERE key = 'seed-v1'").get()) {
      const addUser = database.prepare('INSERT OR IGNORE INTO users(id, nickname, nickname_key, name) VALUES(?, ?, ?, ?)');
      const addStory = database.prepare("INSERT INTO stories(id, author_id, title, summary, category, cover, status, created) VALUES(?, ?, ?, ?, ?, ?, 'published', ?)");
      const addChapter = database.prepare('INSERT INTO chapters(id, story_id, position, title, price, body, published) VALUES(?, ?, ?, ?, ?, ?, 1)');
      samples.forEach((sample, index) => {
        const authorId = `sample-${sample.nickname}`;
        addUser.run(authorId, sample.nickname, sample.nickname, sample.author);
        addStory.run(sample.id, authorId, sample.title, sample.summary, sample.category, sample.cover, Date.now() - index * 86400000);
        sample.chapters.forEach(([title, price, body], chapterIndex) => {
          const position = chapterIndex + 1;
          addChapter.run(`${sample.id}-${position}`, sample.id, position, title, price, body);
        });
      });
      database.exec("INSERT INTO settings VALUES ('seed-v1')");
    }
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    database.close();
    throw error;
  }
  return database;
}

export const db = globalThis[cacheKey] ??= openDatabase();

export function queries(sql) {
  const statement = db.prepare(sql);
  return {
    all: (...values) => statement.all(...values),
    get: (...values) => statement.get(...values),
    run: (...values) => statement.run(...values),
  };
}

export function transaction(callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const hasStoryFormat = () => db.prepare("SELECT 1 FROM pragma_table_info('stories') WHERE name = 'format'").get();
if (!hasStoryFormat()) {
  transaction(() => {
    if (!hasStoryFormat()) db.exec("ALTER TABLE stories ADD COLUMN format TEXT NOT NULL DEFAULT 'series' CHECK (format IN ('single', 'series'))");
  });
}

db.exec(`
  CREATE TABLE IF NOT EXISTS mdpay_invoices (
    reference TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
    chapter_id TEXT NOT NULL REFERENCES chapters(id),
    amount INTEGER NOT NULL CHECK (amount > 0),
    author_amount INTEGER NOT NULL CHECK (author_amount BETWEEN 0 AND amount),
    status TEXT NOT NULL CHECK (status IN ('creating', 'pending', 'unknown', 'failed', 'paid', 'expired', 'cancelled')),
    provider_id TEXT UNIQUE, qr_code TEXT, payment_url TEXT, expires_at INTEGER,
    created_at INTEGER NOT NULL, next_check_at INTEGER NOT NULL DEFAULT 0
  );
  CREATE UNIQUE INDEX IF NOT EXISTS mdpay_active_invoice ON mdpay_invoices(user_id, chapter_id)
    WHERE status IN ('creating', 'pending', 'unknown');
  CREATE INDEX IF NOT EXISTS mdpay_invoice_history ON mdpay_invoices(user_id, chapter_id, created_at);
`);

export function editableStory(id, user) {
  return queries(`SELECT * FROM stories WHERE id = ? AND deleted IS NULL
    AND (author_id = ? OR (? = 'admin' AND status = 'published'))`).get(id, user.id, user.role);
}

export const storyFields = `SELECT s.*, u.name AS author, u.nickname AS author_nickname,
  (SELECT COUNT(*) FROM story_likes l WHERE l.story_id = s.id) AS likes,
  (SELECT COUNT(*) FROM chapters c WHERE c.story_id = s.id AND c.published = 1) AS chapter_count,
  (SELECT MIN(c.price) FROM chapters c WHERE c.story_id = s.id AND c.published = 1) AS first_price,
  EXISTS (SELECT 1 FROM chapters c WHERE c.story_id = s.id AND c.published = 1 AND c.price > 0) AS premium
  FROM stories s JOIN users u ON u.id = s.author_id`;
