import Link from 'next/link';
import { ArrowRight, ArrowUpRight, BookOpen, Bookmark, ChevronDown, Feather, Heart, LockKeyhole, LogOut, UserRound, UsersRound } from 'lucide-react';
import { authenticate, logout, toggle } from './actions';
import { withQuery } from '../lib/auth';
import { coverOptions } from '../lib/catalog.mjs';
import { MobileNavigation, ThemeToggle } from './site-navigation';

export const formatPrice = (amount) => `${new Intl.NumberFormat('mn-MN').format(amount)} ₮`;
export const formatDate = (value) => new Intl.DateTimeFormat('mn-MN', { dateStyle: 'medium', timeZone: 'Asia/Ulaanbaatar' }).format(value);

export function Brand() {
  return <Link href="/" className="brand"><span className="brand-icon"><BookOpen size={21} strokeWidth={1.8} /></span><span>Story<span className="brand-verse">Verse</span></span></Link>;
}

export function Avatar({ person, size = 34 }) {
  const initials = person.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();
  return <span className="avatar" style={{ '--avatar-size': `${size}px` }}>{person.has_avatar ? <img src={`/avatar/${person.id}`} alt="" /> : initials}</span>;
}

export function Header({ user }) {
  return <header className="site-header">
    <div className="shell header-inner">
      <div className="header-start"><MobileNavigation signedIn={Boolean(user)} admin={user?.role === 'admin'} /><Brand /></div>
      <div className="header-actions">
        <ThemeToggle />
        <Link className="button button-small write-link" href="/write"><Feather size={16} /> <span>Бүтээл бичих</span></Link>
        {user ? <details className="account">
          <summary aria-label="Бүртгэлийн цэс"><Avatar person={user} /><ChevronDown size={14} /></summary>
          <div className="account-menu">
            <Link href="/profile"><UserRound size={16} /> Миний профайл</Link>
            <Link href="/library"><Bookmark size={16} /> Миний сан</Link>
            <Link href="/write"><Feather size={16} /> Миний бүтээлүүд</Link>
            {user.role === 'admin' && <Link href="/admin"><UsersRound size={16} /> Админ</Link>}
            <form action={logout}><button type="submit"><LogOut size={16} /> Гарах</button></form>
          </div>
        </details> : <Link className="button button-outline button-small" href="/login"><UserRound size={16} /> Нэвтрэх</Link>}
      </div>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer"><div className="shell footer-inner"><Brand /><span>Монгол хэлээр уншиж, бичих орон зай.</span><Link href="/write">Бүтээл бичих <ArrowUpRight size={15} /></Link></div></footer>;
}

export function Cover({ cover, className = '' }) {
  const image = coverOptions[cover]?.image;
  return <div aria-hidden="true" className={`cover cover-${cover} ${className}`}
    style={image ? { '--cover-image': `url("${image}")`, '--cover-size': '100%' } : undefined} />;
}

export function StoryCard({ story }) {
  return <article className="story-card">
    <Link href={`/read/${story.id}`} className="card-cover" aria-label={story.title}>
      <Cover cover={story.cover} />
      {story.premium ? <span className="premium-badge"><LockKeyhole size={13} /> {story.first_price ? 'Төлбөртэй' : 'Төлбөртэй бүлэгтэй'}</span> : null}
    </Link>
    <div className="card-body">
      <div className="card-meta"><span>{story.category}</span>{story.format === 'series' && <span className="card-chapters"><BookOpen size={13} /> {story.chapter_count} бүлэг</span>}</div>
      <h3><Link href={`/read/${story.id}`}>{story.title}</Link></h3>
      {story.summary && <p>{story.summary}</p>}
      <div className="card-footer"><Link href={`/author/${story.author_id}`}>{story.author}</Link><span aria-label={`${story.likes} зүрх`}><Heart size={15} /> {story.likes}</span></div>
    </div>
  </article>;
}

export function StoryGrid({ stories, empty = 'Бүтээл олдсонгүй.' }) {
  return stories.length ? <div className="story-grid">{stories.map((story) => <StoryCard story={story} key={story.id} />)}</div> : <div className="empty"><BookOpen size={26} /><p>{empty}</p></div>;
}

export function ToggleButton({ user, kind, id, back, active, children, className = '' }) {
  const style = `button button-outline button-small ${active ? 'is-active' : ''} ${className}`;
  if (!user) return <Link href={withQuery('/login', 'next', back)} className={style}>{children}</Link>;
  return <form action={toggle} className="inline-form">
    <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
    <input type="hidden" name="back" value={back} /><input type="hidden" name="selected" value={active ? '0' : '1'} />
    <button className={style} aria-pressed={Boolean(active)}>{children}</button>
  </form>;
}

export function Notices({ error, saved }) {
  return <>
    {typeof error === 'string' && <p className="notice error" role="alert">{error}</p>}
    {saved === '1' && <p className="notice" role="status">Амжилттай хадгаллаа.</p>}
  </>;
}

export function PasswordForm({ mode, next, title, nicknameLabel = 'nickname' }) {
  return <form action={authenticate} className="form-stack">
    <input type="hidden" name="mode" value={mode} />
    {next && <input type="hidden" name="next" value={next} />}
    <label>{nicknameLabel}<input name="nickname" required minLength={3} maxLength={24} autoComplete="username" placeholder={nicknameLabel} /></label>
    <label>Нууц үг<input name="password" type="password" required minLength={8} maxLength={128} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder="Хамгийн багадаа 8 тэмдэгт" /></label>
    <button className="button">{title} <ArrowRight size={16} /></button>
  </form>;
}
