import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Heart, LockKeyhole, MessageCircle, UserPlus } from 'lucide-react';
import { currentUser, withQuery } from '../../../lib/auth';
import { queries, storyFields } from '../../../lib/db.mjs';
import { postComment } from '../../actions';
import { Avatar, Cover, formatDate, formatPrice, Notices, ToggleButton } from '../../components';

function CommentForm({ storyId, parent }) {
  return <form action={postComment} className="comment-form">
    <input type="hidden" name="story" value={storyId} />
    {parent && <input type="hidden" name="parent" value={parent} />}
    <label className="sr-only" htmlFor={`reply-${parent || 'new'}`}>{parent ? 'Хариулт' : 'Сэтгэгдэл'}</label>
    <textarea id={`reply-${parent || 'new'}`} name="body" required maxLength={1500} rows={parent ? 2 : 3} placeholder={parent ? 'Хариулт бичих...' : 'Сэтгэгдлээ бичээрэй...'} />
    <button className="button button-small">{parent ? 'Хариулах' : 'Илгээх'}</button>
  </form>;
}

function Comments({ storyId, user, back, error }) {
  const comments = queries(`SELECT c.id, c.parent_id, CASE WHEN c.deleted IS NULL THEN c.body END AS body, c.deleted,
    c.created, u.id AS author_id, u.name, u.avatar IS NOT NULL AS has_avatar,
    (SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id = c.id) AS likes,
    EXISTS(SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = ?) AS liked
    FROM comments c JOIN users u ON u.id = c.user_id WHERE c.story_id = ? ORDER BY c.created, c.id`).all(user?.id ?? '', storyId);
  const branches = new Map();
  for (const comment of comments) {
    const branch = branches.get(comment.parent_id) ?? [];
    branch.push(comment);
    branches.set(comment.parent_id, branch);
  }
  const ordered = [];
  const pending = (branches.get(null) ?? []).map((comment) => [comment, 0]).reverse();
  while (pending.length) {
    const [comment, depth] = pending.pop();
    const replies = branches.get(comment.id) ?? [];
    if (!comment.deleted || replies.length) ordered.push([comment, depth]);
    for (let index = replies.length - 1; index >= 0; index--) pending.push([replies[index], depth + 1]);
  }
  return <section id="comments" className="panel discussion">
    <h2><MessageCircle size={22} /> Сэтгэгдэл <span className="count">{comments.filter((item) => !item.deleted).length}</span></h2>
    <Notices error={error} />
    {user ? <CommentForm storyId={storyId} /> : <p className="subtle"><Link href={withQuery('/login', 'next', `${back}#comments`)}>Нэвтэрч</Link> сэтгэгдэл бичээрэй.</p>}
    {ordered.map(([comment, depth]) => <article className="comment" key={comment.id} style={{ '--depth': Math.min(depth, 3) }}>
      {comment.deleted ? <p className="subtle">Сэтгэгдлийг устгасан.</p> : <>
        <Avatar person={{ ...comment, id: comment.author_id }} />
        <div className="comment-content">
          <div className="comment-by"><Link href={`/author/${comment.author_id}`}>{comment.name}</Link><time>{formatDate(comment.created)}</time></div>
          <p>{comment.body}</p>
          <div className="comment-actions">
            <ToggleButton user={user} kind="comment" id={comment.id} back={`${back}#comments`} active={comment.liked}><Heart size={14} fill={comment.liked ? 'currentColor' : 'none'} /> <span className="sr-only">Зүрх</span>{comment.likes}</ToggleButton>
            {user ? <details><summary>Хариулах</summary><CommentForm storyId={storyId} parent={comment.id} /></details> : <Link href={withQuery('/login', 'next', `${back}#comments`)}>Хариулах</Link>}
          </div>
        </div>
      </>}
    </article>)}
  </section>;
}

export default async function Reader({ params, searchParams }) {
  const { id } = await params;
  const { chapter, error } = await searchParams;
  const user = await currentUser();
  const story = queries(`${storyFields} WHERE s.id = ? AND s.status = 'published' AND s.deleted IS NULL`).get(id);
  if (!story) notFound();
  const single = story.format === 'single';
  const chapters = queries(`SELECT c.id, c.position, c.title, c.price,
    EXISTS(SELECT 1 FROM purchases p WHERE p.chapter_id = c.id AND p.user_id = ?) AS purchased
    FROM chapters c WHERE story_id = ? AND c.published = 1 ORDER BY c.position`).all(user?.id ?? '', id);
  const current = chapter ? chapters.find((item) => item.id === chapter) : chapters[0];
  if (!current) notFound();
  const manager = user && (user.id === story.author_id || user.role === 'admin');
  const canRead = manager || !current.price || current.purchased;
  const body = canRead ? queries(`SELECT c.body FROM chapters c JOIN stories s ON s.id = c.story_id
    WHERE c.id = ? AND c.published = 1 AND s.deleted IS NULL`).get(current.id)?.body : null;
  const path = `/read/${id}`;
  const chapterPath = (item) => withQuery(path, 'chapter', item.id);
  const back = single ? path : chapterPath(current);
  const membership = queries(`SELECT
    EXISTS(SELECT 1 FROM story_likes WHERE user_id = ? AND story_id = ?) AS liked,
    EXISTS(SELECT 1 FROM bookmarks WHERE user_id = ? AND story_id = ?) AS saved,
    EXISTS(SELECT 1 FROM follows WHERE user_id = ? AND author_id = ?) AS followed`).get(user?.id ?? '', id, user?.id ?? '', id, user?.id ?? '', story.author_id);
  const index = chapters.findIndex((item) => item.id === current.id);
  return <div className="shell page">
    <Link className="back" href="/#catalog"><ArrowLeft size={17} /> Бүтээлүүд</Link>
    <section className="reader-intro panel">
      <Cover cover={story.cover} />
      <div><span className="category-label">{story.category}</span><h1>{story.title}</h1>{story.summary && <p>{story.summary}</p>}
        <Link className="reader-author" href={`/author/${story.author_id}`}>{story.author}</Link>
        <div className="row reader-actions">
          <ToggleButton user={user} kind="like" id={id} back={back} active={membership.liked}><Heart size={16} fill={membership.liked ? 'currentColor' : 'none'} /> Зүрх {story.likes}</ToggleButton>
          <ToggleButton user={user} kind="bookmark" id={id} back={back} active={membership.saved}><Bookmark size={16} fill={membership.saved ? 'currentColor' : 'none'} /> {membership.saved ? 'Хадгалсан' : 'Хадгалах'}</ToggleButton>
          {user?.id !== story.author_id && <ToggleButton user={user} kind="follow" id={story.author_id} back={back} active={membership.followed}><UserPlus size={16} /> {membership.followed ? 'Дагасан' : 'Дагах'}</ToggleButton>}
          {manager && <Link className="button button-outline button-small" href={single ? `/write/${id}` : `/write/${id}?chapter=${current.id}`}>Засах</Link>}
        </div>
      </div>
    </section>
    <div className={single ? 'single-reading' : 'reading-layout'}>
      {!single && <aside className="panel chapter-list"><h2><BookOpen size={19} /> Бүлгүүд <span className="count">{chapters.length}</span></h2>
        {chapters.map((item) => <Link aria-current={item.id === current.id ? 'page' : undefined} href={chapterPath(item)} key={item.id}>
          <span>{item.position}. {item.title}</span>{item.price > 0 && (manager || item.purchased ? <span className="unlocked">Нээлттэй</span> : <LockKeyhole size={15} aria-label="Төлбөртэй" />)}
        </Link>)}
      </aside>}
      <div>
        <section className="panel reading-panel">
          {!single && <><span className="category-label">Бүлэг {current.position}</span><h2>{current.title}</h2></>}
          {body != null ? <div className="prose">{body}</div> : <div className="paywall">
            <LockKeyhole size={24} /><h3>{single ? 'Төлбөртэй бүтээл' : 'Төлбөртэй бүлэг'}</h3><p>Унших эрхийн үнэ {formatPrice(current.price)}.</p>
            <Link className="button" href={user ? `/checkout/${current.id}` : withQuery('/login', 'next', `/checkout/${current.id}`)}>{user ? 'Төлбөрийн мэдээлэл' : 'Нэвтрээд үргэлжлүүлэх'}</Link>
          </div>}
          {!single && <div className="chapter-navigation">{index > 0 && <Link href={chapterPath(chapters[index - 1])}><ArrowLeft size={16} /> Өмнөх бүлэг</Link>}
            {index < chapters.length - 1 && <Link href={chapterPath(chapters[index + 1])}>Дараагийн бүлэг <ArrowRight size={16} /></Link>}</div>}
        </section>
        <Comments storyId={id} back={back} user={user} error={error} />
      </div>
    </div>
  </div>;
}
