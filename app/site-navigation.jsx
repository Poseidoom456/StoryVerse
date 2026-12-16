'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { BookOpen, Bookmark, Feather, LockKeyhole, Menu, Moon, ShieldCheck, Sun, UserRound, X } from 'lucide-react';

export function ThemeToggle() {
  function switchTheme() {
    const root = document.documentElement;
    const current = root.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const theme = current === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try {
      localStorage.setItem('storyverse-theme', theme);
    } catch {}
  }

  return <button type="button" className="icon-button theme-toggle" onClick={switchTheme}>
    <span className="to-dark"><Moon size={19} aria-hidden="true" /><span className="sr-only">Бараан горимд шилжих</span></span>
    <span className="to-light"><Sun size={19} aria-hidden="true" /><span className="sr-only">Гэрэлтэй горимд шилжих</span></span>
  </button>;
}

export function SideNav({ signedIn, admin, onNavigate }) {
  const path = usePathname();
  const entries = [
    ['/#catalog', 'Бүтээлүүд', BookOpen],
    ['/library', 'Миний сан', Bookmark],
    ['/write', signedIn ? 'Бичих, засах' : 'Бүтээл бичих', Feather],
  ];
  if (signedIn) entries.push(['/profile', 'Миний профайл', UserRound]);
  if (admin) entries.push(['/admin', 'Админ', ShieldCheck]);

  return <nav aria-label="Үндсэн цэс" className="side-nav">
    {entries.map(([href, label, Icon]) => {
      const route = href === '/#catalog' ? '/' : href;
      const active = path === route || path?.startsWith(route + '/');
      return <Link key={href} href={href} onClick={onNavigate} aria-current={active ? 'page' : undefined}><Icon size={18} /> {label}</Link>;
    })}
    <div className="side-nav-access">
      <Link href="/?access=free#catalog" onClick={onNavigate}><BookOpen size={18} /> Үнэгүй бүтээл</Link>
      <Link href="/?access=paid#catalog" onClick={onNavigate}><LockKeyhole size={18} /> Төлбөртэй бүтээл</Link>
    </div>
  </nav>;
}

export function MobileNavigation({ signedIn, admin }) {
  const drawer = useRef(null);
  const close = () => drawer.current?.close();

  useEffect(() => {
    const desktop = matchMedia('(min-width: 1000px)');
    const handleResize = (event) => {
      if (event.matches) drawer.current?.close();
    };
    desktop.addEventListener('change', handleResize);
    return () => desktop.removeEventListener('change', handleResize);
  }, []);

  return <div className="mobile-navigation">
    <button type="button" className="icon-button" aria-label="Цэс нээх" aria-haspopup="dialog" aria-controls="site-drawer" onClick={() => drawer.current?.showModal()}>
      <Menu size={21} />
    </button>
    <dialog ref={drawer} className="site-drawer" id="site-drawer" aria-labelledby="site-drawer-title" onClick={(event) => {
      if (event.target === event.currentTarget) close();
    }}>
      <div className="drawer-content">
        <div className="drawer-heading">
          <h2 id="site-drawer-title">Цэс</h2>
          <button type="button" className="icon-button" aria-label="Цэс хаах" onClick={close}><X size={20} /></button>
        </div>
        <SideNav signedIn={signedIn} admin={admin} onNavigate={close} />
      </div>
    </dialog>
  </div>;
}
