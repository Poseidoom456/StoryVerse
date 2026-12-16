import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '../../lib/auth';
import { queries, storyFields } from '../../lib/db.mjs';
import { moderate } from '../actions';
import { formatPrice } from '../components';

export const metadata = { title: 'Админ' };

function Delete({ id, kind }) {
  return <form action={moderate}><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value={kind} /><button className="button button-outline button-small">Устгах</button></form>;
}

export default async function Admin({ searchParams }) {
  const user = await currentUser();
  if (!user) redirect('/admin/login');
  if (user.role !== 'admin') return <div className="shell page narrow">
    <section className="panel form-panel">
      <h1>Админ эрх</h1>
      <p>Таны бүртгэлд админ эрх хараахан олгоогүй байна.</p>
      <ol>
        <li>VS Code дээр StoryVerse төслийн хавтсыг нээнэ.</li>
        <li><strong>Terminal → New Terminal</strong> сонгоод энэ тушаалыг ажиллуулна.<pre className="admin-command"><code>npm run admin -- {user.nickname}</code></pre></li>
        <li>«Админы эрх олголоо» гэсэн хариу гарсны дараа энэ хуудсыг шинэчилнэ.</li>
      </ol>
      <Link className="button button-outline" href="/admin/login">Админы бүртгэлээр нэвтрэх</Link>
    </section>
  </div>;
  const { q } = await searchParams;
  const term = typeof q === 'string' ? q.trim().slice(0, 100).toLocaleLowerCase('mn') : '';
  const stories = queries(`${storyFields} WHERE s.status = 'published' AND s.deleted IS NULL ORDER BY s.created DESC`).all()
    .filter((row) => !term || `${row.title} ${row.author}`.toLocaleLowerCase('mn').includes(term));
  const comments = queries(`SELECT c.id, c.body, s.id AS story_id, s.title, u.name FROM comments c
    JOIN stories s ON c.story_id = s.id JOIN users u ON c.user_id = u.id
    WHERE c.deleted IS NULL AND s.deleted IS NULL ORDER BY c.created DESC`).all()
    .filter((row) => !term || `${row.title} ${row.name} ${row.body}`.toLocaleLowerCase('mn').includes(term));
  return <div className="shell page">
    <h1>Админ</h1><p className="subtle">Нийтэлсэн бүтээлийн агуулга, гарчиг, үнийг засаж, бүтээл болон сэтгэгдлийг устгана.</p>
    <form className="row admin-search"><label className="sr-only" htmlFor="admin-query">Хайх</label><input id="admin-query" name="q" defaultValue={typeof q === 'string' ? q : ''} maxLength={100} placeholder="Бүтээл, нэр эсвэл сэтгэгдэл" /><button className="button">Хайх</button></form>
    <div className="workspace section-gap">
      <section className="panel form-panel"><h2>Бүтээлүүд</h2>{stories.length ? <ul className="plain-list">{stories.map((item) => <li key={item.id}>
        <div><Link href={`/read/${item.id}`}>{item.title}</Link><br /><span className="subtle">{item.author} · {item.format === 'series' && item.chapter_count > 1 ? `${item.chapter_count} бүлэг` : item.first_price ? formatPrice(item.first_price) : 'Үнэгүй'}</span></div>
        <div className="row"><Link className="button button-outline button-small" href={`/write/${item.id}`} aria-label={`${item.title} засах`}>Засах</Link><Delete id={item.id} kind="story" /></div>
      </li>)}</ul> : <p className="subtle">Бүтээл алга.</p>}</section>
      <section className="panel form-panel"><h2>Сэтгэгдэл</h2>{comments.length ? <ul className="plain-list">{comments.map((item) => <li key={item.id}><div><Link href={`/read/${item.story_id}#comments`}>{item.title}</Link><p className="admin-comment">{item.body}</p><span className="subtle">{item.name}</span></div><Delete id={item.id} kind="comment" /></li>)}</ul> : <p className="subtle">Сэтгэгдэл алга.</p>}</section>
    </div>
  </div>;
}
