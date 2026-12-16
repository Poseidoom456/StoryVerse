import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Plus } from 'lucide-react';
import { requireUser } from '../../../lib/auth';
import { editableStory, queries } from '../../../lib/db.mjs';
import { saveChapter, updateStory } from '../../actions';
import { formatPrice, Notices } from '../../components';
import StoryFields from '../story-fields';
import BodyPriceFields from '../body-price-fields';

function SaveContentButtons({ published }) {
  return <div className="row">
    {published ? <button className="button" name="mode" value="publish">Өөрчлөлт хадгалах</button> : <>
      <button className="button button-outline" name="mode" value="draft">Ноорог хадгалах</button>
      <button className="button" name="mode" value="publish">Нийтлэх</button>
    </>}
  </div>;
}

export default async function Editor({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const path = `/write/${id}`;
  const user = await requireUser(path);
  const story = editableStory(id, user);
  if (!story) notFound();
  const isAuthor = story.author_id === user.id;
  const single = story.format === 'single';
  const published = story.status === 'published';
  const chapters = queries(`SELECT id, position, title, published, price FROM chapters
    WHERE story_id = ? AND (published = 1 OR ? = 1) ORDER BY position`).all(id, Number(isAuthor));
  const selected = query.chapter ? chapters.find((item) => item.id === query.chapter) : query.new === '1' && isAuthor && !single ? null : chapters[0];
  if (query.chapter && !selected) notFound();
  const chapter = selected ? queries('SELECT * FROM chapters WHERE id = ? AND story_id = ?').get(selected.id, id) : null;
  return <div className="shell page">
    <div className="row spread"><Link className="back" href={isAuthor ? '/write' : '/admin'}><ArrowLeft size={17} /> {isAuthor ? 'Миний бүтээлүүд' : 'Админ'}</Link>
      {published && <Link className="back" href={`/read/${id}`}>Нийтэлсэн бүтээл <ArrowUpRight size={16} /></Link>}</div>
    <h1>{story.title}</h1>
    <Notices error={query.error} saved={query.saved} />
    {!single && <a className="back mobile-story-details" href="#story-details">Бүтээлийн гарчиг, мэдээлэл засах</a>}
    {single ? <section className="panel form-panel section-gap">
      <h2>Бүтээл засах</h2>
      <form action={updateStory} className="form-stack" key={query.saved ?? 'edit'}>
        <input type="hidden" name="story" value={id} />
        <StoryFields story={story} />
        <BodyPriceFields content={chapter} />
        <SaveContentButtons published={published} />
      </form>
    </section> : <div className="workspace section-gap">
      <section className="panel form-panel">
        <h2>{chapter ? `${chapter.position}. ${chapter.title}` : 'Шинэ бүлэг'}</h2>
        <form action={saveChapter} className="form-stack" key={chapter?.id ?? 'new'}>
          <input type="hidden" name="story" value={id} />{chapter && <input type="hidden" name="chapter" value={chapter.id} />}
          <label>Бүлгийн гарчиг<input name="title" required maxLength={120} defaultValue={chapter?.title} /></label>
          <BodyPriceFields content={chapter} />
          <SaveContentButtons published={chapter?.published} />
        </form>
      </section>
      <aside className="editor-aside">
        <section className="panel form-panel" id="story-details"><h2>Бүтээлийн мэдээлэл</h2>
          <form action={updateStory} className="form-stack">
            <input type="hidden" name="story" value={id} />
            {chapter && <input type="hidden" name="chapter" value={chapter.id} />}
            <StoryFields story={story} />
            <button className="button">Бүтээлийн мэдээлэл хадгалах</button>
          </form>
        </section>
        <section className="panel form-panel"><h2>Бүлгүүд</h2>
          <ul className="plain-list">{chapters.map((item) => <li key={item.id}><div><Link href={`${path}?chapter=${item.id}`} aria-current={item.id === chapter?.id ? 'page' : undefined}>{item.position}. {item.title}</Link><br /><span className="subtle">{item.published ? 'Нийтэлсэн' : 'Ноорог'} · {item.price ? formatPrice(item.price) : 'Үнэгүй'}</span></div></li>)}</ul>
          {isAuthor && <Link className="button button-outline button-small" href={`${path}?new=1`}><Plus size={17} /> Бүлэг нэмэх</Link>}
        </section>
      </aside>
    </div>}
  </div>;
}
