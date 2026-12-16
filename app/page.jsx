import Link from 'next/link';
import { ArrowDown, ArrowRight, BookOpen, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { categories } from '../lib/catalog.mjs';
import { queries, storyFields } from '../lib/db.mjs';
import { Cover, StoryGrid } from './components';

function catalogLink(q, category, access) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (category) params.set('category', category);
  if (access) params.set('access', access);
  return `/${params.size ? `?${params}` : ''}#catalog`;
}

export default async function Home({ searchParams }) {
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const category = categories.includes(params.category) ? params.category : '';
  const access = ['free', 'paid'].includes(params.access) ? params.access : '';
  const stories = queries(`${storyFields} WHERE s.status = 'published' AND s.deleted IS NULL ORDER BY s.created DESC`).all();
  const featured = stories.find((story) => story.id === 'sarny-tsoonog') ?? stories[0];
  const query = q.toLocaleLowerCase('mn');
  const filtered = stories.filter((story) => {
    const text = [story.title, story.summary, story.author, story.author_nickname, story.category].join(' ').toLocaleLowerCase('mn');
    return (!query || text.includes(query)) && (!category || story.category === category) &&
      (!access || (access === 'free' ? story.first_price === 0 : story.premium));
  });
  return <div className="shell home">
    {!q && !category && !access && featured && <section className="hero" aria-label="Онцлох бүтээл">
      <Cover cover={featured.cover} className="hero-art" />
      <div className="hero-content">
        <span className="hero-label"><Sparkles size={15} /> ОНЦЛОХ БҮТЭЭЛ</span>
        <h1>{featured.title}</h1>
        {featured.summary && <p>{featured.summary}</p>}
        <div className="hero-actions"><Link className="button button-blue" href={`/read/${featured.id}`}><BookOpen size={18} /> Уншиж эхлэх <ArrowRight size={18} /></Link><a className="hero-more" href="#catalog">Бусад бүтээл <ArrowDown size={16} /></a></div>
      </div>
    </section>}
    <section id="catalog" className="catalog">
      <div className="section-heading">
        <div><h2>{q ? 'Хайлтын үр дүн' : 'Бүтээлүүд'}</h2><p>{q ? `«${q}» · ${filtered.length} бүтээл` : 'Өгүүллэг, зохиол, шүлэг болон унших дараагийн бүтээлээ олоорой.'}</p></div>
        <form action="/#catalog" className="search">
          <Search size={19} /><input type="search" name="q" defaultValue={q} maxLength={100} aria-label="Бүтээл, зохиолч хайх" placeholder="Бүтээл, зохиолч хайх..." />
          {category && <input type="hidden" name="category" value={category} />}{access && <input type="hidden" name="access" value={access} />}
          <button aria-label="Хайх" type="submit"><ArrowRight size={17} /></button>
        </form>
      </div>
      <div className="catalog-filters">
        <nav aria-label="Бүтээлийн төрөл" className="pills">
          <Link href={catalogLink(q, '', access)} className={!category ? 'selected' : ''} aria-current={!category ? 'true' : undefined}>Бүгд</Link>
          {categories.map((item) => <Link href={catalogLink(q, item, access)} className={category === item ? 'selected' : ''} aria-current={category === item ? 'true' : undefined} key={item}>{item}</Link>)}
        </nav>
        <nav aria-label="Унших эрх" className="access-filters"><SlidersHorizontal size={16} aria-hidden="true" />
          {[['', 'Бүх үнэ'], ['free', 'Үнэгүй'], ['paid', 'Төлбөртэй']].map(([value, label]) => <Link key={label} href={catalogLink(q, category, value)} aria-current={access === value ? 'true' : undefined}>{label}</Link>)}
        </nav>
      </div>
      <StoryGrid stories={filtered} empty="Таны хайлтад тохирох бүтээл олдсонгүй." />
    </section>
  </div>;
}
