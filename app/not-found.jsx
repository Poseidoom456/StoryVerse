import Link from 'next/link';
export default function NotFound() {
  return <div className="shell page"><div className="panel empty"><h1>Хуудас олдсонгүй</h1><Link className="button" href="/">Нүүр хуудас</Link></div></div>;
}
