import { describe, expect, it, vi } from 'vitest';
import {
  createNotificationPoller,
  NOTIFICATION_POLL_INTERVAL_MS,
} from '@/lib/client/notification-poller';
import {
  computeNotificationsETag,
  matchesIfNoneMatch,
} from '@/lib/services/notifications-helper';
import type { AppNotification } from '@/lib/types/domain';

describe('Notification Polling & Conditional ETag Optimization', () => {
  it('computes stable ETags that change only when notification state changes', () => {
    const base: AppNotification[] = [
      {
        id: 'n-1',
        type: 'match',
        title: 'Match',
        message: 'Found match',
        read: false,
        createdAt: '2026-12-09T10:00:00.000Z',
      },
    ];

    const tag1 = computeNotificationsETag(base);
    const tagSame = computeNotificationsETag([...base]);
    const tagRead = computeNotificationsETag([{ ...base[0], read: true }]);

    expect(tag1).toBe(tagSame);
    expect(tagRead).not.toBe(tag1);
    expect(matchesIfNoneMatch(tag1, tag1)).toBe(true);
    expect(matchesIfNoneMatch(`W/${tag1}`, tag1)).toBe(true);
    expect(matchesIfNoneMatch(tagRead, tag1)).toBe(false);
  });

  it('polls every 30s when visible, pauses when tab is hidden, and skips updates on 304 Not Modified', async () => {
    vi.useFakeTimers();
    let hidden = false;
    let serverEtag = '"etag-v1"';
    let serverChanged = true;

    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (!serverChanged && headers['If-None-Match'] === serverEtag) {
        return new Response(null, { status: 304, headers: { ETag: serverEtag } });
      }
      serverChanged = false;
      return new Response(
        JSON.stringify({ notifications: [], unreadCount: 0 }),
        { status: 200, headers: { ETag: serverEtag, 'Content-Type': 'application/json' } }
      );
    });

    const onUpdate = vi.fn();
    const onUnchanged = vi.fn();

    const poller = createNotificationPoller({
      fetchImpl: fetchMock as unknown as typeof fetch,
      isHidden: () => hidden,
      onUpdate,
      onUnchanged,
    });

    expect(NOTIFICATION_POLL_INTERVAL_MS).toBe(30_000);

    poller.start();
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Advance 30s -> second poll sends If-None-Match and receives 304 Not Modified
    await vi.advanceTimersByTimeAsync(30_000);
    await vi.waitFor(() => expect(onUnchanged).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Hide the tab -> polling stops completely
    hidden = true;
    poller.handleVisibilityChange();
    expect(poller.isPollingActive()).toBe(false);

    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Restore visibility after 120s -> resumes timer and sends 1 conditional poll
    hidden = false;
    serverEtag = '"etag-v2"';
    serverChanged = true;
    poller.handleVisibilityChange();
    expect(poller.isPollingActive()).toBe(true);
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(fetchMock).toHaveBeenCalledTimes(3);

    poller.stop();
    vi.useRealTimers();
  });
});
