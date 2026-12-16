import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { requireUser } from '../../lib/auth';
import { queries } from '../../lib/db.mjs';
import { saveProfile } from '../actions';
import { Avatar, formatPrice, Notices } from '../components';

export const metadata = { title: 'Миний профайл' };

export default async function Profile({ searchParams }) {
  const user = await requireUser('/profile');
  const query = await searchParams;
  const earnings = queries(`SELECT COUNT(*) AS sales, COALESCE(SUM(p.author_amount), 0) AS total
    FROM purchases p JOIN chapters c ON p.chapter_id = c.id JOIN stories s ON s.id = c.story_id WHERE s.author_id = ?`).get(user.id);
  return <div className="shell page profile-layout">
    <section className="panel form-panel">
      <div className="profile-title"><Avatar person={user} size={70} /><div><h1>Миний профайл</h1><p className="subtle">@{user.nickname}</p></div></div>
      <Notices error={query.error} saved={query.saved} />
      <form action={saveProfile} className="form-stack">
        <label>Харагдах нэр<input name="name" maxLength={60} required defaultValue={user.name} /></label>
        <label>Танилцуулга<textarea name="bio" rows={4} maxLength={500} defaultValue={user.bio} /></label>
        <label>Профайл зураг<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" /><small>JPG, PNG эсвэл WebP · 2 МБ хүртэл</small></label>
        {user.has_avatar ? <label className="checkbox"><input type="checkbox" name="remove" value="1" /> Одоогийн зургийг арилгах</label> : null}
        <button className="button">Хадгалах</button>
      </form>
    </section>
    <aside className="panel form-panel earnings">
      <h2>Зохиолчийн орлого</h2><strong>{formatPrice(earnings.total)}</strong><p className="subtle">{earnings.sales} баталгаажсан борлуулалт</p>
      <Link href={`/author/${user.id}`}>Нийтийн профайл <ArrowUpRight size={16} /></Link>
    </aside>
  </div>;
}
