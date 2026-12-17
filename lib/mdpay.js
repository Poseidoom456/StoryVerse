const origin = 'https://mdpay-web.vercel.app';
const endpoint = `${origin}/api/merchant`;
const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function mdpaySettings() {
  const key = process.env.MDPAY_API_KEY?.trim();
  const share = process.env.MDPAY_AUTHOR_SHARE_PERCENT?.trim() ?? '';
  const percent = /^\d{1,3}$/.test(share) && Number(share) <= 100 ? Number(share) : null;
  return { key, percent };
}

export class MDPayError extends Error {
  constructor(message, rejected = false) {
    super(message);
    this.rejected = rejected;
  }
}

async function send(url, key, body) {
  let response;
  try {
    response = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(body ? 20000 : 8000),
    });
  } catch (error) {
    // A failed connection differs from a request timeout after the provider may have received the POST.
    const code = error?.cause?.code;
    const unreachable = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT'].includes(code);
    throw new MDPayError(unreachable ? `MDPay connection failed (${code})` : 'MDPay request ended without a response', unreachable);
  }
  if (!response.ok) {
    throw new MDPayError(`MDPay returned HTTP ${response.status}`, [400, 401, 403, 404, 422].includes(response.status));
  }
  const result = await response.json().catch(() => null);
  if (!result || typeof result !== 'object' || Array.isArray(result)) throw new MDPayError('Invalid MDPay response');
  return result;
}

function matchesAmount(amount, expected) {
  return /^\d+(?:\.0+)?$/.test(String(amount)) && Number(amount) === expected;
}

function isPng(value) {
  const prefix = 'data:image/png;base64,';
  if (typeof value !== 'string' || value.length > 700000 || !value.startsWith(prefix)) return false;
  const data = value.slice(prefix.length);
  return /^[a-zA-Z0-9+/]+={0,2}$/.test(data) && Buffer.from(data.slice(0, 12), 'base64').subarray(0, 8).equals(pngHeader);
}

export async function createMDPayInvoice(key, { amount, description, reference }) {
  const result = await send(endpoint, key, { amount, description, reference });
  const invoiceId = String(result.invoice_id ?? '');
  const expiresAt = Date.parse(result.expires_at);
  const paymentUrl = URL.parse(result.payment_url ?? '');
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(invoiceId) || result.reference !== reference) {
    throw new MDPayError('MDPay response did not match the invoice reference');
  }
  if (result.status !== 'PENDING' || result.currency !== 'MNT' || !matchesAmount(result.amount, amount)) {
    throw new MDPayError('MDPay invoice status, currency or amount did not match');
  }
  const payPath = `/pay/${invoiceId}`;
  const validLink = paymentUrl?.origin === origin && !paymentUrl.username && !paymentUrl.password && paymentUrl.pathname === payPath;
  return {
    invoiceId,
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : null,
    paymentUrl: validLink ? paymentUrl.href : new URL(payPath, origin).href,
    qrCode: isPng(result.qr_code) ? result.qr_code : null,
  };
}

export async function checkMDPayInvoice(key, invoice) {
  const url = new URL(endpoint);
  url.searchParams.set('invoice_id', invoice.provider_id);
  const result = await send(url, key);
  if (String(result.invoice_id) !== invoice.provider_id || result.reference !== invoice.reference ||
      (result.amount != null && !matchesAmount(result.amount, invoice.amount)) ||
      (result.currency != null && result.currency !== 'MNT')) {
    throw new MDPayError('MDPay payment did not match the invoice');
  }
  if (result.status === 'PAID' && result.paid === true) {
    const paidAt = Date.parse(result.paid_at);
    if (Number.isFinite(paidAt)) return { status: 'paid', paidAt };
  }
  if ((result.paid === false || result.paid == null) && ['PENDING', 'EXPIRED', 'CANCELLED'].includes(result.status)) {
    return { status: result.status.toLowerCase() };
  }
  throw new MDPayError('Invalid MDPay payment status');
}
