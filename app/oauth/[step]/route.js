import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { googleReady, nicknameKey, safePath, secureCookies, startSession, withQuery } from '../../../lib/auth';
import { queries, transaction } from '../../../lib/db.mjs';

const oauthCookie = 'storyverse_google';
const random = () => randomBytes(32).toString('base64url');

export async function GET(request, { params }) {
  const { step } = await params;
  if (!['google', 'callback'].includes(step)) notFound();
  if (!googleReady()) redirect(withQuery('/login', 'error', 'Google нэвтрэлтийн тохиргоо хийгдээгүй байна.'));
  const url = new URL(request.url);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const callback = new URL('/oauth/callback', process.env.APP_URL).href;
  const client = new OAuth2Client(clientId, process.env.GOOGLE_CLIENT_SECRET, callback);
  const jar = await cookies();
  if (step === 'google') {
    const flow = { state: random(), nonce: random(), verifier: random(), next: safePath(url.searchParams.get('next')) };
    jar.set(oauthCookie, Buffer.from(JSON.stringify(flow)).toString('base64url'), {
      httpOnly: true, sameSite: 'lax', secure: secureCookies(), path: '/oauth', maxAge: 600,
    });
    const authorization = client.generateAuthUrl({
      scope: ['openid', 'profile'], state: flow.state, nonce: flow.nonce,
      code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'), code_challenge_method: 'S256',
    });
    redirect(authorization);
  }
  const saved = jar.get(oauthCookie)?.value;
  jar.set(oauthCookie, '', { path: '/oauth', maxAge: 0 });
  let flow;
  try {
    flow = JSON.parse(Buffer.from(saved ?? '', 'base64url').toString());
  } catch {
    flow = null;
  }
  const code = url.searchParams.get('code');
  if (!flow?.state || flow.state !== url.searchParams.get('state') || !code) {
    redirect(withQuery('/login', 'error', 'Google нэвтрэлтийн хугацаа дууссан эсвэл цуцлагдсан байна.'));
  }
  let userId;
  try {
    const { tokens } = await client.getToken({ code, codeVerifier: flow.verifier });
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const profile = ticket.getPayload();
    if (!profile?.sub || !flow.nonce || profile.nonce !== flow.nonce) throw new Error('Invalid Google identity');
    userId = transaction(() => {
      const existing = queries('SELECT id FROM users WHERE google_sub = ?').get(profile.sub);
      if (existing) return existing.id;
      const id = randomUUID();
      const nickname = `google-${id.slice(0, 8)}`;
      const name = String(profile.name ?? '').trim().slice(0, 60) || nickname;
      queries('INSERT INTO users(id, nickname, nickname_key, name, google_sub) VALUES(?, ?, ?, ?, ?)')
        .run(id, nickname, nicknameKey(nickname), name, profile.sub);
      return id;
    });
    await startSession(userId);
  } catch {
    redirect(withQuery(withQuery('/login', 'next', safePath(flow.next)), 'error', 'Google-ээр нэвтэрч чадсангүй. Дахин оролдоно уу.'));
  }
  redirect(safePath(flow.next));
}
