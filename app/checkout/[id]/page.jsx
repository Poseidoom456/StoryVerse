import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, QrCode } from 'lucide-react';
import { requireUser } from '../../../lib/auth';
import { queries } from '../../../lib/db.mjs';
import { formatPrice } from '../../components';

export default async function Checkout({ params }) {
  const { id } = await params;
  const user = await requireUser(`/checkout/${encodeURIComponent(id)}`);
  const chapter = queries(`SELECT c.id, c.title, c.price, s.id AS story_id, s.title AS story_title, s.author_id, s.format,
    EXISTS(SELECT 1 FROM purchases p WHERE p.chapter_id = c.id AND p.user_id = ?) AS purchased
    FROM chapters c JOIN stories s ON s.id = c.story_id
    WHERE c.id = ? AND c.published = 1 AND s.status = 'published' AND s.deleted IS NULL`).get(user.id, id);
  if (!chapter) notFound();
  const single = chapter.format === 'single';
  const back = single ? `/read/${chapter.story_id}` : `/read/${chapter.story_id}?chapter=${chapter.id}`;
  if (!chapter.price || chapter.purchased || chapter.author_id === user.id || user.role === 'admin') redirect(back);
  return <div className="shell page narrow">
    <Link className="back" href={back}><ArrowLeft size={17} /> {single ? 'Бүтээл рүү буцах' : 'Бүлэг рүү буцах'}</Link>
    <section className="panel form-panel">
      <QrCode size={28} /><h1>Унших эрх</h1><p>{chapter.story_title}{!single && ` · ${chapter.title}`}</p>
      <div className="checkout-amount">{formatPrice(chapter.price)}</div>
      <div className="notice">MDPay холбогдоогүй байна. QR төлбөр одоогоор боломжгүй.</div>
    </section>
  </div>;
}
