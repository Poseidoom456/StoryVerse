import { queries } from '../../../lib/db.mjs';

export async function GET(_request, { params }) {
  const { id } = await params;
  const image = queries('SELECT avatar, avatar_type FROM users WHERE id = ? AND avatar IS NOT NULL').get(id);
  if (!image) return new Response(null, { status: 404 });
  return new Response(image.avatar, {
    headers: { 'Content-Type': image.avatar_type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' },
  });
}
