import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';

export async function GET(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'activity-get',
    limit: 120,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const repo = await getRepository();
  const logs = await repo.listAgentLogs();

  return NextResponse.json({ logs });
}
