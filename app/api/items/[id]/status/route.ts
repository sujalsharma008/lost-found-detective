import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { LostFoundService } from '@/lib/services/item-service';
import { updateItemStatusSchema } from '@/lib/validation/schemas';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'items-status-patch',
    limit: 30,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid item ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = updateItemStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid status value.', issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const repo = await getRepository();
  const service = new LostFoundService(repo);
  const updated = await service.updateItemStatus(id, parsed.data.status);

  if (!updated) {
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 });
  }

  return NextResponse.json({ item: updated });
}
