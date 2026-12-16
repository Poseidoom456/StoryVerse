import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BookOpen } from 'lucide-react';
import { currentUser, googleReady, safePath, withQuery } from '../../lib/auth';
import { Notices, PasswordForm } from '../components';

export default async function AuthPage({ params, searchParams }) {
  const { auth } = await params;
  if (!['login', 'signup'].includes(auth)) notFound();
  const query = await searchParams;
  const next = safePath(query.next);
  if (await currentUser()) redirect(next);
  const signup = auth === 'signup';
  const title = signup ? 'Бүртгүүлэх' : 'Нэвтрэх';
  return <div className="shell page narrow">
    <section className="panel form-panel auth-panel">
      <span className="brand-icon"><BookOpen size={21} /></span>
      <h1>{title}</h1>
      <p>{signup ? 'Уншсан бүтээлээ хадгалж, өөрийн бүтээлээ нийтлээрэй.' : 'Унших жагсаалт, профайл, бүтээлүүддээ хандаарай.'}</p>
      <Notices error={query.error} />
      <PasswordForm mode={auth} next={next} title={title} />
      <div className="auth-divider">эсвэл</div>
      {googleReady() ? <Link className="button button-outline full" href={withQuery('/oauth/google', 'next', next)}>Google-ээр нэвтрэх</Link> : <button className="button button-outline full" type="button" disabled title="Google OAuth тохиргоо шаардлагатай">Google-ээр нэвтрэх</button>}
      <p className="auth-switch">{signup ? 'Бүртгэлтэй юу?' : 'Шинээр бүртгүүлэх үү?'} <Link href={withQuery(signup ? '/login' : '/signup', 'next', next)}>{signup ? 'Нэвтрэх' : 'Бүртгүүлэх'}</Link></p>
      {!signup && <p className="auth-switch"><Link href="/admin/login">Админаар нэвтрэх</Link></p>}
    </section>
  </div>;
}
