import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, QrCode } from 'lucide-react';
import { requireUser } from '../../../lib/auth';
import { activeInvoice, checkoutBack, checkoutChapter, latestInvoice } from '../../../lib/checkout';
import { mdpaySettings } from '../../../lib/mdpay';
import { formatPrice } from '../../components';
import { createPayment } from './actions';
import PaymentStatus from './payment-status';

const expiryFormat = new Intl.DateTimeFormat('mn-MN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ulaanbaatar' });

const invoiceMessages = {
  failed: 'Нэхэмжлэл үүсгэж чадсангүй. Дахин оролдоно уу.',
  expired: 'QR төлбөрийн хугацаа дууссан. Шинэ QR үүсгэж болно.',
  cancelled: 'Нэхэмжлэл цуцлагдсан. Шинээр QR үүсгэж болно.',
};

export default async function Checkout({ params }) {
  const { id } = await params;
  const user = await requireUser(`/checkout/${encodeURIComponent(id)}`);
  const chapter = checkoutChapter(user.id, id);
  if (!chapter) notFound();
  const single = chapter.format === 'single';
  const back = checkoutBack(chapter);
  const invoice = latestInvoice(user.id, id);
  const active = activeInvoice(invoice);
  if ((!chapter.price && !active) || chapter.purchased || chapter.author_id === user.id || user.role === 'admin') redirect(back);
  const { key, percent } = mdpaySettings();
  const creating = invoice?.status === 'creating' && Date.now() - invoice.created_at < 25000;
  return <div className="shell page narrow">
    <Link className="back" href={back}><ArrowLeft size={17} /> {single ? 'Бүтээл рүү буцах' : 'Бүлэг рүү буцах'}</Link>
    <section className="panel form-panel">
      <QrCode size={28} /><h1>Унших эрх</h1><p>{chapter.story_title}{!single && ` · ${chapter.title}`}</p>
      <div className="checkout-amount">{formatPrice(active ? invoice.amount : chapter.price)}</div>
      {invoice?.status === 'pending' ? <div className="checkout-invoice">
        {invoice.qr_code ? <img className="payment-qr" src={invoice.qr_code} width={240} height={240} alt="MDPay төлбөрийн QR код" />
          : <p className="subtle">QR харах бол MDPay төлбөрийн хуудсыг нээнэ үү.</p>}
        {invoice.expires_at && <p className="subtle">Хүчинтэй хугацаа {expiryFormat.format(invoice.expires_at)}</p>}
        <a className="button" href={invoice.payment_url} target="_blank" rel="noopener noreferrer">MDPay төлбөрийн хуудас</a>
        <PaymentStatus key={invoice.reference} chapterId={chapter.id} reference={invoice.reference} back={back} />
      </div> : active ? <p className="notice" role="status">{creating
        ? 'Нэхэмжлэл үүсэж байна. Түр хүлээгээд хуудсаа шинэчилнэ үү.'
        : <>Нэхэмжлэлийн төлөв тодорхойгүй байна. Дугаараа ашиглан дэмжлэгтэй холбогдоно уу. <code>{invoice.reference}</code></>}</p>
        : key && percent !== null ? <>
          {invoiceMessages[invoice?.status] && <p className="notice" role="status">{invoiceMessages[invoice.status]}</p>}
          <form action={createPayment.bind(null, chapter.id)}><button className="button"><QrCode size={19} /> Төлбөрийн QR үүсгэх</button></form>
        </> : <p className="notice">MDPay-ийн тохиргоо дутуу байна. QR төлбөр одоогоор боломжгүй.</p>}
    </section>
  </div>;
}
