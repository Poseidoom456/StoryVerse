'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '../../../lib/auth';
import { beginCheckout, checkoutChapter, refreshCheckout } from '../../../lib/checkout';

export async function createPayment(chapterId) {
  if (typeof chapterId !== 'string' || !chapterId || chapterId.length > 120) return;
  const path = `/checkout/${encodeURIComponent(chapterId)}`;
  const user = await requireUser(path);
  await beginCheckout(user, chapterId);
  redirect(path);
}

export async function checkPayment(chapterId, reference) {
  if (typeof chapterId !== 'string' || typeof reference !== 'string' || chapterId.length > 120 || reference.length !== 36) {
    return 'unavailable';
  }
  const user = await requireUser(`/checkout/${encodeURIComponent(chapterId)}`);
  const status = await refreshCheckout(user.id, chapterId, reference);
  if (status === 'paid') {
    const chapter = checkoutChapter(user.id, chapterId);
    if (chapter) revalidatePath(`/read/${chapter.story_id}`);
    revalidatePath('/library');
    revalidatePath('/profile');
  }
  return status;
}
