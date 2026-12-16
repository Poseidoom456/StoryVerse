import { currentUser } from '../lib/auth';
import { Footer, Header } from './components';
import { SideNav } from './site-navigation';
import './styles.css';

const initTheme = `try {
  const theme = localStorage.getItem('storyverse-theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}`;

export const metadata = {
  title: { default: 'StoryVerse — Өгүүлэмж бүр нэг ертөнц', template: '%s | StoryVerse' },
  description: 'Монгол хэлээр өгүүллэг, зохиол, түүх, шүлэг уншиж, өөрийн бүтээлийг нийтлэх орон зай.',
};

export default async function RootLayout({ children }) {
  const user = await currentUser();
  return <html lang="mn" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: initTheme }} /></head>
    <body>
      <a className="skip" href="#main">Үндсэн хэсэг рүү алгасах</a>
      <Header user={user} />
      <div className="site-layout">
        <aside className="desktop-sidebar"><SideNav signedIn={Boolean(user)} admin={user?.role === 'admin'} /></aside>
        <main id="main">{children}</main>
      </div>
      <Footer />
    </body>
  </html>;
}
