import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { queries } from './db.mjs';

const derive = promisify(scrypt);
const sessionCookie = 'storyverse_session';
const sessionAge = 30 * 86400;
export const nicknameKey = (name) => name.normalize('NFKC').toLowerCase();
export const googleReady = () => Boolean(process.env.APP_URL && process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const secureCookies = () => process.env.APP_URL ? new URL(process.env.APP_URL).protocol === 'https:' : process.env.NODE_ENV === 'production';

export function safePath(value, fallback = '/') {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(value)) return fallback;
  return value;
}

export function withQuery(path, key, value) {
  const url = new URL(path, 'http://localhost');
  url.searchParams.set(key, value);
  return url.pathname + url.search;
}

const hashToken = (value) => createHash('sha256').update(value).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, encoded) {
  const [salt, saved] = (encoded ?? '00000000000000000000000000000000:' + '00'.repeat(64)).split(':');
  const hash = await derive(password, salt, 64);
  return timingSafeEqual(hash, Buffer.from(saved, 'hex')) && Boolean(encoded);
}

export function takeAttempt(bucket, limit) {
  const now = Date.now();
  queries('DELETE FROM attempts WHERE expires <= ?').run(now);
  const result = queries(`INSERT INTO attempts(bucket, count, expires) VALUES(?, 1, ?)
    ON CONFLICT(bucket) DO UPDATE SET count = count + 1 WHERE count < ?`).run(bucket, now + 15 * 60 * 1000, limit);
  return result.changes === 1;
}

export async function currentUser() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  return queries(`SELECT u.id, u.name, u.nickname, u.role, u.bio, u.avatar IS NOT NULL AS has_avatar
    FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ? AND s.expires > ?`).get(hashToken(token), Date.now()) ?? null;
}

export async function requireUser(back = '/') {
  const user = await currentUser();
  if (!user) redirect(withQuery('/login', 'next', back));
  return user;
}

export async function startSession(userId) {
  const jar = await cookies();
  const prior = jar.get(sessionCookie)?.value;
  const token = randomBytes(32).toString('base64url');
  if (prior) queries('DELETE FROM sessions WHERE token = ?').run(hashToken(prior));
  queries('DELETE FROM sessions WHERE expires <= ?').run(Date.now());
  queries('INSERT INTO sessions VALUES(?, ?, ?)').run(hashToken(token), userId, Date.now() + sessionAge * 1000);
  jar.set(sessionCookie, token, { httpOnly: true, sameSite: 'lax', secure: secureCookies(), path: '/', maxAge: sessionAge });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(sessionCookie)?.value;
  if (token) queries('DELETE FROM sessions WHERE token = ?').run(hashToken(token));
  jar.delete(sessionCookie);
}
