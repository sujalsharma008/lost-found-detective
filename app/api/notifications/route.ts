import { NextRequest, NextResponse } from 'next/server';
import { getRepository } from '@/lib/repositories';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import {
  computeNotificationsETag,
  matchesIfNoneMatch,
} from '@/lib/services/notifications-helper';

export async function GET(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'notifications-get',
    limit: 120,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const repo = await getRepository();
  const notifications = await repo.listNotifications();
  const etag = computeNotificationsETag(notifications);

  if (matchesIfNoneMatch(req.headers.get('if-none-match'), etag)) {
    return new NextResponse(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': 'no-cache',
      },
    });
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return NextResponse.json(
    { notifications, unreadCount },
    {
      headers: {
        ETag: etag,
        'Cache-Control': 'no-cache',
      },
    }
  );
}

export async function POST(req: NextRequest) {
  const rateBlocked = enforceRateLimit(req, {
    keyPrefix: 'notifications-post',
    limit: 60,
    windowMs: 60_000,
  });
  if (rateBlocked) return rateBlocked;

  const repo = await getRepository();
  await repo.markAllNotificationsRead();
  const notifications = await repo.listNotifications();
  const etag = computeNotificationsETag(notifications);

  return NextResponse.json(
    { notifications, unreadCount: 0 },
    {
      headers: {
        ETag: etag,
        'Cache-Control': 'no-cache',
      },
    }
  );
}
