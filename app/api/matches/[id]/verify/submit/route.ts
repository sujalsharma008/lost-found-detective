import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { LostFoundService } from '@/lib/services/item-service';
import { verifyAnswersSchema } from '@/lib/validation/schemas';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'verify-submit-post',
    limit: 20,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const { id } = await context.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid match ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = verifyAnswersSchema.safeParse(body);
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
    const session = await service.submitVerification(id, parsed.data.answers);
    return NextResponse.json({ session });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not evaluate answers.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
