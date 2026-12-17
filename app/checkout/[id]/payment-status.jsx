'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { checkPayment } from './actions';

export default function PaymentStatus({ chapterId, reference, back }) {
  const router = useRouter();
  const checking = useRef(false);
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setBusy(true);
    try {
      const status = await checkPayment(chapterId, reference);
      setUnavailable(status === 'unavailable');
      if (status === 'paid') {
        router.replace(back);
        router.refresh();
      }
      if (status === 'expired' || status === 'cancelled') router.refresh();
    } catch {
      setUnavailable(true);
    } finally {
      setBusy(false);
      checking.current = false;
    }
  }, [back, chapterId, reference, router]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void check();
    }, 6000);
    return () => window.clearInterval(interval);
  }, [check]);

  return <>
    <p className="notice" role="status">{unavailable
      ? 'Төлбөрийн төлөвийг түр шалгах боломжгүй байна. Дахин шалгана уу.'
      : 'Төлбөр баталгаажмагц унших хуудас автоматаар нээгдэнэ.'}</p>
    <button className="button button-outline" type="button" onClick={check} disabled={busy}>
      {busy ? 'Шалгаж байна…' : 'Төлбөр шалгах'}
    </button>
  </>;
}
