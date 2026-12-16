import Link from 'next/link';
import { requireUser } from '../../lib/auth';
import { queries, storyFields } from '../../lib/db.mjs';
import { Avatar, StoryGrid } from '../components';

export const metadata = { title: 'Миний сан' };

export default async function Library() {
  const user = await requireUser('/library');
  const saved = queries(`${storyFields} JOIN bookmarks b ON b.story_id = s.id
    WHERE b.user_id = ? AND s.status = 'published' AND s.deleted IS NULL ORDER BY s.created DESC`).all(user.id);
  const following = queries(`SELECT u.id, u.name, u.avatar IS NOT NULL AS has_avatar FROM follows f JOIN users u ON u.id = f.author_id
    WHERE f.user_id = ? ORDER BY u.name`).all(user.id);
  const purchased = queries(`SELECT c.id, c.title, s.id AS story_id, s.title AS story_title, s.format FROM purchases p
    JOIN chapters c ON c.id = p.chapter_id JOIN stories s ON s.id = c.story_id
    WHERE p.user_id = ? AND c.published = 1 AND s.deleted IS NULL ORDER BY p.paid_at DESC`).all(user.id);
  return <div className="shell page">
    <h1>Миний сан</h1>
    <section className="section-gap"><h2>Хадгалсан бүтээлүүд</h2><StoryGrid stories={saved} empty="Хадгалсан бүтээл хараахан алга." /></section>
    <section className="section-gap"><h2>Дагасан зохиолчид</h2>
      {following.length ? <div className="row">{following.map((author) => <Link key={author.id} className="author-chip" href={`/author/${author.id}`}><Avatar person={author} />{author.name}</Link>)}</div> : <p className="subtle">Дагасан зохиолч хараахан алга.</p>}
    </section>
    <section className="section-gap"><h2>Худалдан авсан унших эрх</h2>
      {purchased.length ? <ul className="plain-list">{purchased.map((chapter) => <li key={chapter.id}><Link href={`/read/${chapter.story_id}${chapter.format === 'single' ? '' : `?chapter=${chapter.id}`}`}>{chapter.story_title}{chapter.format !== 'single' && ` · ${chapter.title}`}</Link></li>)}</ul> : <p className="subtle">Унших эрх хараахан аваагүй байна.</p>}
    </section>
  </div>;
}
