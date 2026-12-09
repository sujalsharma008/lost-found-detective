import type { AppNotification } from '@/lib/types/domain';

export const NOTIFICATION_POLL_INTERVAL_MS = 30_000;

export interface NotificationPollPayload {
  notifications: AppNotification[];
  unreadCount: number;
}

export interface NotificationPollerOptions {
  endpoint?: string;
  intervalMs?: number;
  fetchImpl?: typeof fetch;
  isHidden?: () => boolean;
  nowFn?: () => number;
  setIntervalFn?: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearIntervalFn?: (id: ReturnType<typeof setInterval>) => void;
  onUpdate: (data: NotificationPollPayload) => void;
  onUnchanged?: () => void;
}

export interface NotificationPoller {
  start: () => void;
  stop: () => void;
  handleVisibilityChange: () => void;
  pollNow: (options?: { force?: boolean }) => Promise<void>;
  getCurrentETag: () => string | null;
  isPollingActive: () => boolean;
}

export function createNotificationPoller(
  opts: NotificationPollerOptions
): NotificationPoller {
  const endpoint = opts.endpoint ?? '/api/notifications';
  const intervalMs = opts.intervalMs ?? NOTIFICATION_POLL_INTERVAL_MS;
  const fetchImpl = opts.fetchImpl ?? fetch;
  const isHidden =
    opts.isHidden ?? (() => typeof document !== 'undefined' && document.hidden);
  const nowFn = opts.nowFn ?? (() => Date.now());
  const setIntervalFn = opts.setIntervalFn ?? ((fn, ms) => setInterval(fn, ms));
  const clearIntervalFn = opts.clearIntervalFn ?? ((id) => clearInterval(id));

  let timerId: ReturnType<typeof setInterval> | null = null;
  let currentETag: string | null = null;
  let inFlight = false;
  let lastPolledAt = 0;
  let started = false;

  function startTimer() {
    if (timerId !== null || isHidden()) return;
    timerId = setIntervalFn(() => {
      void pollNow();
    }, intervalMs);
  }

  function stopTimer() {
    if (timerId !== null) {
      clearIntervalFn(timerId);
      timerId = null;
    }
  }

  async function pollNow(pollOpts?: { force?: boolean }): Promise<void> {
    if (inFlight) return;
    if (!pollOpts?.force && isHidden()) return;

    inFlight = true;
    try {
      const headers: Record<string, string> = {};
      if (currentETag) {
        headers['If-None-Match'] = currentETag;
      }

      const res = await fetchImpl(endpoint, {
        cache: 'no-store',
        headers,
      });

      lastPolledAt = nowFn();

      if (res.status === 304) {
        opts.onUnchanged?.();
        return;
      }

      if (!res.ok) return;

      const nextETag = res.headers.get('etag');
      if (nextETag && nextETag === currentETag && !pollOpts?.force) {
        opts.onUnchanged?.();
        return;
      }

      const data = (await res.json()) as NotificationPollPayload;
      if (nextETag) {
        currentETag = nextETag;
      }
      opts.onUpdate(data);
    } catch {
      // Ignore transient network errors during background polling
    } finally {
      inFlight = false;
    }
  }

  function start() {
    if (started) return;
    started = true;
    if (!isHidden()) {
      void pollNow();
      startTimer();
    }
  }

  function stop() {
    started = false;
    stopTimer();
  }

  function handleVisibilityChange() {
    if (!started) return;
    if (isHidden()) {
      stopTimer();
    } else {
      startTimer();
      if (nowFn() - lastPolledAt >= intervalMs) {
        void pollNow();
      }
    }
  }

  return {
    start,
    stop,
    handleVisibilityChange,
    pollNow,
    getCurrentETag: () => currentETag,
    isPollingActive: () => timerId !== null,
  };
}
