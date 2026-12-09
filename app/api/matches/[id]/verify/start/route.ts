import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { LostFoundService } from '@/lib/services/item-service';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'verify-start-post',
    limit: 25,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid match ID.' }, { status: 400 });
  }

  try {
    const repo = await getRepository();
    const service = new LostFoundService(repo);
    const session = await service.startVerification(id);
    return NextResponse.json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not start verification.';
    const status = message.includes('not found') ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
