import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { toPublicItem } from '@/lib/security/sanitize';
import { LostFoundService } from '@/lib/services/item-service';
import { createItemSchema } from '@/lib/validation/schemas';
import { ITEM_STATUSES, type ItemStatus, type ItemType } from '@/lib/types/domain';

export async function GET(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'items-get',
    limit: 120,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const { searchParams } = new URL(req.url);
  const typeParam = searchParams.get('type');
  const statusParam = searchParams.get('status');

  const type: ItemType | undefined =
    typeParam === 'lost' || typeParam === 'found' ? typeParam : undefined;
  const status: ItemStatus | undefined = ITEM_STATUSES.includes(statusParam as ItemStatus)
    ? (statusParam as ItemStatus)
    : undefined;

  const repo = await getRepository();
  const items = await repo.listItems({ type, status });

  return NextResponse.json({
    items: items.map(toPublicItem),
  });
}

export async function POST(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'items-post',
    limit: 20,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const contentLength = Number(req.headers.get('content-length') ?? '0');
  if (contentLength > 2_000_000) {
    return NextResponse.json(
      { error: 'Request payload too large. Maximum image upload is under 1 MB.' },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Validation failed.',
        issues: parsed.error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  try {
    const repo = await getRepository();
    const service = new LostFoundService(repo);
    const result = await service.reportItem(parsed.data);

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
