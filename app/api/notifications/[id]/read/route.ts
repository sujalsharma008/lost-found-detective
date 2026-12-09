import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'notifications-read-patch',
    limit: 60,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const { id } = await context.params;
  const repo = await getRepository();
  const updated = await repo.markNotificationRead(id);
  if (!updated) {
    return NextResponse.json({ error: 'Notification not found.' }, { status: 404 });
  }
  return NextResponse.json({ notification: updated });
}
