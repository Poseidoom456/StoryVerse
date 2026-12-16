'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { categories, covers } from '../lib/catalog.mjs';
import { nicknameKey, safePath, withQuery, requireUser, startSession, endSession, hashPassword, verifyPassword, takeAttempt } from '../lib/auth';
import { editableStory, queries, transaction } from '../lib/db.mjs';

const field = (data, name) => String(data.get(name) ?? '').trim();
const fail = (path, error) => redirect(withQuery(path, 'error', error));
function changed(path) {
  revalidatePath('/', 'layout');
  redirect(path);
}

export async function authenticate(data) {
  const mode = field(data, 'mode');
  const signup = mode === 'signup';
  const admin = mode === 'admin';
  const next = admin ? '/admin' : safePath(field(data, 'next'));
  const page = admin ? '/admin/login' : withQuery(signup ? '/signup' : '/login', 'next', next);
  const nickname = field(data, 'nickname').normalize('NFKC');
  const key = nicknameKey(nickname);
  const password = String(data.get('password') ?? '');
  if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(nickname) || password.length < 8 || password.length > 128) {
    fail(page, 'Хоч 3–24 тэмдэгт, нууц үг 8–128 тэмдэгт байна.');
  }
  const requestHeaders = await headers();
  const source = requestHeaders.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local';
  if (!takeAttempt(`ip:${source}`, 60) || !takeAttempt(`user:${key}`, 10)) {
    fail(page, 'Олон удаа оролдсон байна. 15 минутын дараа дахин оролдоорой.');
  }
  if (signup) {
    const id = randomUUID();
    const encrypted = await hashPassword(password);
    const result = queries('INSERT INTO users(id, nickname, nickname_key, name, password) VALUES(?, ?, ?, ?, ?) ON CONFLICT(nickname_key) DO NOTHING')
      .run(id, nickname, key, nickname, encrypted);
    if (!result.changes) fail(page, 'Энэ хочийг өөр хүн ашиглаж байна.');
    await startSession(id);
  } else {
    const user = queries('SELECT id, password, role FROM users WHERE nickname_key = ?').get(key);
    if (!(await verifyPassword(password, user?.password))) fail(page, 'Хоч эсвэл нууц үг буруу байна.');
    if (admin && user.role !== 'admin') fail(page, 'Энэ бүртгэлд админ эрх олгоогүй байна.');
    await startSession(user.id);
  }
  changed(next);
}

export async function logout() {
  await endSession();
  changed('/');
}

const toggleTables = {
  like: ['story_likes', 'story_id', "SELECT id FROM stories WHERE id = ? AND status = 'published' AND deleted IS NULL"],
  bookmark: ['bookmarks', 'story_id', "SELECT id FROM stories WHERE id = ? AND status = 'published' AND deleted IS NULL"],
  follow: ['follows', 'author_id', 'SELECT id FROM users WHERE id = ?'],
  comment: ['comment_likes', 'comment_id', `SELECT c.id FROM comments c JOIN stories s ON s.id = c.story_id
    WHERE c.id = ? AND c.deleted IS NULL AND s.status = 'published' AND s.deleted IS NULL`],
};

export async function toggle(data) {
  const path = safePath(field(data, 'back'));
  const user = await requireUser(path);
  const kind = field(data, 'kind');
  const id = field(data, 'id');
  if (!Object.hasOwn(toggleTables, kind) || (kind === 'follow' && id === user.id)) notFound();
  const [table, column, exists] = toggleTables[kind];
  transaction(() => {
    if (!queries(exists).get(id)) notFound();
    const selected = field(data, 'selected') === '1';
    if (selected) {
      queries(`INSERT OR IGNORE INTO ${table}(user_id, ${column}) VALUES(?, ?)`).run(user.id, id);
    } else {
      queries(`DELETE FROM ${table} WHERE user_id = ? AND ${column} = ?`).run(user.id, id);
    }
  });
  changed(path);
}

export async function postComment(data) {
  const id = field(data, 'story');
  const path = `/read/${encodeURIComponent(id)}`;
  const user = await requireUser(path);
  const body = field(data, 'body');
  if (!body || body.length > 1500) fail(path, 'Сэтгэгдэл 1–1500 тэмдэгт байна.');
  const parent = field(data, 'parent') || null;
  transaction(() => {
    if (!queries("SELECT id FROM stories WHERE id = ? AND status = 'published' AND deleted IS NULL").get(id)) notFound();
    if (parent && !queries('SELECT id FROM comments WHERE id = ? AND story_id = ? AND deleted IS NULL').get(parent, id)) notFound();
    queries('INSERT INTO comments(id, story_id, user_id, parent_id, body, created) VALUES(?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, user.id, parent, body, Date.now());
  });
  changed(`${path}#comments`);
}

function storyDetails(data, path) {
  const title = field(data, 'title');
  const summary = field(data, 'summary');
  const category = field(data, 'category');
  const cover = field(data, 'cover');
  if (!title || title.length > 100 || summary.length > 500 || !categories.includes(category) || !covers.includes(cover)) {
    fail(path, 'Гарчиг, төрөл, товч танилцуулгаа шалгана уу.');
  }
  return [title, summary, category, cover];
}

function storyBody(data, path) {
  const body = field(data, 'body');
  const price = field(data, 'price');
  if (!body || body.length > 80000 || !/^\d{1,7}$/.test(price) || Number(price) > 1000000) {
    fail(path, 'Агуулга болон үнийн дүнгээ шалгана уу.');
  }
  return [body, Number(price)];
}

function saveSingleContent(id, title, content, publish) {
  queries(`INSERT INTO chapters(id, story_id, position, title, body, price, published)
    VALUES(?, ?, 1, ?, ?, ?, ?)
    ON CONFLICT(story_id, position) DO UPDATE SET title = excluded.title, body = excluded.body,
    price = excluded.price, published = MAX(chapters.published, excluded.published)`)
    .run(randomUUID(), id, title, ...content, Number(publish));
}

export async function saveStory(data) {
  const user = await requireUser('/write');
  const id = randomUUID();
  const format = field(data, 'format');
  if (format !== 'single' && format !== 'series') fail('/write', 'Бүтээлийн хэлбэрээ сонгоно уу.');
  const details = storyDetails(data, '/write');
  const content = format === 'single' ? storyBody(data, '/write') : null;
  const publish = Boolean(content && field(data, 'mode') === 'publish');
  transaction(() => {
    queries('INSERT INTO stories(id, author_id, title, summary, category, cover, created, format, status) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, user.id, ...details, Date.now(), format, publish ? 'published' : 'draft');
    if (content) saveSingleContent(id, details[0], content, publish);
  });
  changed(publish ? `/read/${id}` : `/write/${id}`);
}

export async function updateStory(data) {
  const user = await requireUser('/write');
  const id = field(data, 'story');
  const path = `/write/${encodeURIComponent(id)}`;
  const editor = field(data, 'chapter') ? withQuery(path, 'chapter', field(data, 'chapter')) : path;
  const details = storyDetails(data, editor);
  transaction(() => {
    const story = editableStory(id, user);
    if (!story) notFound();
    const publish = story.status === 'published' || field(data, 'mode') === 'publish';
    if (story.format === 'single') saveSingleContent(id, details[0], storyBody(data, editor), publish);
    queries('UPDATE stories SET title = ?, summary = ?, category = ?, cover = ?, status = ? WHERE id = ?')
      .run(...details, story.format === 'single' && publish ? 'published' : story.status, id);
  });
  changed(withQuery(editor, 'saved', '1'));
}

export async function saveChapter(data) {
  const user = await requireUser('/write');
  const storyId = field(data, 'story');
  const chapterId = field(data, 'chapter');
  const path = `/write/${encodeURIComponent(storyId)}`;
  const editor = chapterId ? withQuery(path, 'chapter', chapterId) : withQuery(path, 'new', '1');
  const title = field(data, 'title');
  if (!title || title.length > 120) fail(editor, 'Бүлгийн гарчгийг шалгана уу.');
  const [body, price] = storyBody(data, editor);
  const publish = field(data, 'mode') === 'publish';
  const savedId = transaction(() => {
    const story = editableStory(storyId, user);
    if (!story || story.format !== 'series') notFound();
    const isAuthor = story.author_id === user.id;
    let id = chapterId;
    if (id) {
      const result = queries(`UPDATE chapters SET title = ?, body = ?, price = ?, published = MAX(published, ?)
        WHERE id = ? AND story_id = ? AND (published = 1 OR ? = 1)`).run(title, body, price, Number(publish), id, storyId, Number(isAuthor));
      if (!result.changes) notFound();
    } else {
      if (!isAuthor) notFound();
      const { position } = queries('SELECT COALESCE(MAX(position), 0) + 1 AS position FROM chapters WHERE story_id = ?').get(storyId);
      id = randomUUID();
      queries('INSERT INTO chapters VALUES(?, ?, ?, ?, ?, ?, ?)').run(id, storyId, position, title, body, price, Number(publish));
    }
    if (publish) queries("UPDATE stories SET status = 'published' WHERE id = ?").run(storyId);
    return id;
  });
  changed(withQuery(withQuery(path, 'chapter', savedId), 'saved', '1'));
}

function avatarType(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return 'image/jpeg';
  if (buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

export async function saveProfile(data) {
  const user = await requireUser('/profile');
  const name = field(data, 'name');
  const bio = field(data, 'bio');
  if (!name || name.length > 60 || bio.length > 500) fail('/profile', 'Нэр болон танилцуулгын уртыг шалгана уу.');
  const image = data.get('avatar');
  if (image?.size) {
    if (image.size > 2 * 1024 * 1024) fail('/profile', 'Зургийн хэмжээ 2 МБ-аас ихгүй байна.');
    const buffer = Buffer.from(await image.arrayBuffer());
    const type = avatarType(buffer);
    if (!type) fail('/profile', 'JPG, PNG эсвэл WebP зураг оруулна уу.');
    queries('UPDATE users SET name = ?, bio = ?, avatar = ?, avatar_type = ? WHERE id = ?').run(name, bio, buffer, type, user.id);
  } else if (field(data, 'remove') === '1') {
    queries('UPDATE users SET name = ?, bio = ?, avatar = NULL, avatar_type = NULL WHERE id = ?').run(name, bio, user.id);
  } else {
    queries('UPDATE users SET name = ?, bio = ? WHERE id = ?').run(name, bio, user.id);
  }
  changed('/profile?saved=1');
}

export async function moderate(data) {
  const user = await requireUser('/admin');
  if (user.role !== 'admin') notFound();
  const id = field(data, 'id');
  const kind = field(data, 'kind');
  if (kind === 'story') queries("UPDATE stories SET deleted = ? WHERE id = ? AND status = 'published' AND deleted IS NULL").run(Date.now(), id);
  if (kind === 'comment') queries('UPDATE comments SET deleted = ? WHERE id = ? AND deleted IS NULL').run(Date.now(), id);
  changed('/admin');
}
