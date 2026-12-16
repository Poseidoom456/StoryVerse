import { notFound } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { currentUser } from '../../../lib/auth';
import { queries, storyFields } from '../../../lib/db.mjs';
import { Avatar, StoryGrid, ToggleButton } from '../../components';

export default async function Author({ params }) {
  const { id } = await params;
  const user = await currentUser();
  const author = queries(`SELECT u.id, u.nickname, u.name, u.bio, u.avatar IS NOT NULL AS has_avatar,
    (SELECT COUNT(*) FROM follows f WHERE f.author_id = u.id) AS follower_count,
    EXISTS(SELECT 1 FROM follows f WHERE f.author_id = u.id AND f.user_id = ?) AS followed FROM users u WHERE u.id = ?`).get(user?.id ?? '', id);
  if (!author) notFound();
  const stories = queries(`${storyFields} WHERE s.author_id = ? AND s.status = 'published' AND s.deleted IS NULL ORDER BY s.created DESC`).all(id);
  return <div className="shell page">
    <section className="panel author-panel">
      <Avatar person={author} size={80} />
      <div><h1>{author.name}</h1><p className="subtle">@{author.nickname} · {author.follower_count} дагагч</p>{author.bio && <p className="author-bio">{author.bio}</p>}</div>
      {user?.id !== id && <ToggleButton user={user} kind="follow" id={id} back={`/author/${id}`} active={author.followed}><UserPlus size={16} /> {author.followed ? 'Дагасан' : 'Дагах'}</ToggleButton>}
    </section>
    <section className="section-gap"><h2>Нийтэлсэн бүтээлүүд</h2><StoryGrid stories={stories} empty="Нийтэлсэн бүтээл хараахан алга." /></section>
  </div>;
}
