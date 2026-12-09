import { createHash } from 'node:crypto';
import type { AppNotification } from '@/lib/types/domain';

export function computeNotificationsETag(notifications: AppNotification[]): string {
  const fingerprint = notifications
    .map((n) => `${n.id}:${n.read ? '1' : '0'}:${n.createdAt}`)
    .join('|');
  const digest = createHash('sha256').update(fingerprint).digest('hex').slice(0, 16);
  return `"${digest}"`;
}

export function matchesIfNoneMatch(headerValue: string | null, currentETag: string): boolean {
  if (!headerValue) return false;
  const normalizedCurrent = currentETag.replace(/^W\//, '').trim();
  return headerValue
    .split(',')
    .map((part) => part.replace(/^W\//, '').trim())
    .some((tag) => tag === '*' || tag === normalizedCurrent);
}
