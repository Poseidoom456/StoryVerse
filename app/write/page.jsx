import Link from 'next/link';
import { Feather } from 'lucide-react';
import { requireUser } from '../../lib/auth';
import { queries } from '../../lib/db.mjs';
import { Notices } from '../components';
import StoryFields from './story-fields';
import NewStoryForm from './new-story-form';

export const metadata = { title: 'Бүтээл бичих' };

export default async function Write({ searchParams }) {
  const user = await requireUser('/write');
  const { error } = await searchParams;
  const stories = queries('SELECT id, title, status FROM stories WHERE author_id = ? AND deleted IS NULL ORDER BY created DESC').all(user.id);
  return <div className="shell page workspace">
    <section className="panel form-panel">
      <Feather size={25} /><h1>Шинэ бүтээл</h1>
      <Notices error={error} />
      <NewStoryForm><StoryFields /></NewStoryForm>
    </section>
    <aside className="panel form-panel"><h2>Миний бүтээлүүд</h2>
      {stories.length ? <ul className="plain-list">{stories.map((story) => <li key={story.id}>
        <div><Link href={`/write/${story.id}`}>{story.title}</Link><br /><span className="subtle">{story.status === 'published' ? 'Нийтэлсэн' : 'Ноорог'}</span></div>
        <Link className="button button-outline button-small" href={`/write/${story.id}`} aria-label={`${story.title} засах`}>Засах</Link>
      </li>)}</ul>
        : <p className="subtle">Бичсэн бүтээл хараахан алга.</p>}
    </aside>
  </div>;
}
