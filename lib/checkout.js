import { randomUUID } from 'node:crypto';
import { queries, transaction } from './db.mjs';
import { checkMDPayInvoice, createMDPayInvoice, MDPayError, mdpaySettings } from './mdpay.js';

export function checkoutChapter(userId, chapterId) {
  return queries(`SELECT c.id, c.title, c.price, s.id AS story_id, s.title AS story_title, s.author_id, s.format,
    EXISTS(SELECT 1 FROM purchases p WHERE p.chapter_id = c.id AND p.user_id = ?) AS purchased
    FROM chapters c JOIN stories s ON s.id = c.story_id
    WHERE c.id = ? AND c.published = 1 AND s.status = 'published' AND s.deleted IS NULL`).get(userId, chapterId);
}

export function checkoutBack(chapter) {
  return chapter.format === 'single' ? `/read/${chapter.story_id}` : `/read/${chapter.story_id}?chapter=${chapter.id}`;
}

export function latestInvoice(userId, chapterId) {
  return queries(`SELECT * FROM mdpay_invoices WHERE user_id = ? AND chapter_id = ?
    ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(userId, chapterId);
}

export const activeInvoice = (invoice) => ['creating', 'pending', 'unknown'].includes(invoice?.status);

export async function beginCheckout(user, chapterId) {
  const { key, percent } = mdpaySettings();
  if (!key || percent === null) return 'unavailable';

  const reservation = transaction(() => {
    const chapter = checkoutChapter(user.id, chapterId);
    if (!chapter || !chapter.price || chapter.purchased || chapter.author_id === user.id || user.role === 'admin') return null;
    if (activeInvoice(latestInvoice(user.id, chapterId))) return null;
    const reference = randomUUID();
    queries(`INSERT INTO mdpay_invoices(reference, user_id, chapter_id, amount, author_amount, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'creating', ?)`).run(reference, user.id, chapterId, chapter.price, Math.floor(chapter.price * percent / 100), Date.now());
    const description = chapter.format === 'single' ? chapter.story_title : `${chapter.story_title} · ${chapter.title}`;
    return { reference, amount: chapter.price, description: description.slice(0, 150) };
  });
  if (!reservation) return null;

  let response;
  try {
    response = await createMDPayInvoice(key, reservation);
  } catch (error) {
    const status = error instanceof MDPayError && error.rejected ? 'failed' : 'unknown';
    queries('UPDATE mdpay_invoices SET status = ? WHERE reference = ?').run(status, reservation.reference);
    console.warn('MDPay invoice creation failed', {
      reference: reservation.reference,
      status,
      reason: error instanceof MDPayError ? error.message : 'Unexpected payment integration error',
    });
    return status;
  }
  queries(`UPDATE mdpay_invoices SET status = 'pending', provider_id = ?, qr_code = ?, payment_url = ?, expires_at = ?
    WHERE reference = ? AND status = 'creating'`).run(response.invoiceId, response.qrCode, response.paymentUrl, response.expiresAt, reservation.reference);
  return 'pending';
}

export async function refreshCheckout(userId, chapterId, reference) {
  const invoice = queries('SELECT * FROM mdpay_invoices WHERE reference = ? AND user_id = ? AND chapter_id = ?')
    .get(reference, userId, chapterId);
  if (!invoice || invoice.status !== 'pending') return invoice?.status ?? 'unavailable';
  const { key } = mdpaySettings();
  if (!key) return 'unavailable';

  const now = Date.now();
  const lease = now + 12000;
  const reserved = queries(`UPDATE mdpay_invoices SET next_check_at = ? WHERE reference = ? AND status = 'pending' AND next_check_at <= ?`)
    .run(lease, reference, now);
  if (!reserved.changes) return 'pending';

  let result;
  try {
    result = await checkMDPayInvoice(key, invoice);
  } catch {
    return 'unavailable';
  }
  return transaction(() => {
    const current = queries('SELECT status, next_check_at FROM mdpay_invoices WHERE reference = ?').get(reference);
    if (current.status !== 'pending' || current.next_check_at !== lease) return current.status;
    if (result.status === 'pending') {
      queries('UPDATE mdpay_invoices SET next_check_at = ? WHERE reference = ?').run(Date.now() + 4500, reference);
      return 'pending';
    }
    if (result.status === 'paid') {
      queries(`INSERT INTO purchases(id, user_id, chapter_id, provider_ref, amount, author_amount, paid_at)
        VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, chapter_id) DO NOTHING`)
        .run(reference, userId, chapterId, invoice.provider_id, invoice.amount, invoice.author_amount, result.paidAt);
    }
    queries('UPDATE mdpay_invoices SET status = ?, qr_code = NULL WHERE reference = ?').run(result.status, reference);
    return result.status;
  });
}
