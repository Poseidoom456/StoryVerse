import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { currentUser } from '../../../lib/auth';
import { Notices, PasswordForm } from '../../components';

export const metadata = { title: 'Админаар нэвтрэх' };

export default async function AdminLogin({ searchParams }) {
  const user = await currentUser();
  if (user?.role === 'admin') redirect('/admin');
  const { error } = await searchParams;
  const title = 'Админаар нэвтрэх';
  return <div className="shell page narrow">
    <section className="panel form-panel auth-panel">
      <span className="brand-icon"><ShieldCheck size={21} /></span>
      <h1>{title}</h1>
      <Notices error={error} />
      <PasswordForm mode="admin" title={title} nicknameLabel="Хоч" />
      <p className="auth-switch"><Link href={user ? '/' : '/login'}>{user ? 'Нүүр хуудас' : 'Уншигчаар нэвтрэх'}</Link></p>
    </section>
  </div>;
}
