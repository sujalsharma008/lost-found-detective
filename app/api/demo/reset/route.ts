import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { LostFoundService } from '@/lib/services/item-service';

export async function POST(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'demo-reset-post',
    limit: 10,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const repo = await getRepository();
  const service = new LostFoundService(repo);
  await service.resetDemoData();

  return NextResponse.json({ ok: true, message: 'Demo dataset reset to initial 6 lost + 6 found items.' });
}
