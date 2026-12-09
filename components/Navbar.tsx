'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bell,
  CheckCheck,
  FilePlus2,
  GitCompareArrows,
  SearchCheck,
  X,
} from 'lucide-react';
import type { AppNotification } from '@/lib/types/domain';
import {
  createNotificationPoller,
  NOTIFICATION_POLL_INTERVAL_MS,
  type NotificationPoller,
} from '@/lib/client/notification-poller';

const NAV_LINKS = [
  { href: '/', label: 'Dashboard', icon: SearchCheck },
  { href: '/report', label: 'Report Item', icon: FilePlus2 },
  { href: '/matches', label: 'Matches & Verify', icon: GitCompareArrows },
  { href: '/activity', label: 'Agent Activity Log', icon: Activity },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const prevCountRef = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pollerRef = useRef<NotificationPoller | null>(null);

  const applyNotifications = useCallback(
    (data: { notifications: AppNotification[]; unreadCount: number }) => {
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);

      if (prevCountRef.current !== null && data.unreadCount > prevCountRef.current) {
        const newest = data.notifications[0];
        if (newest) {
          setLiveAnnouncement(`New notification: ${newest.title}. ${newest.message}`);
        }
      }
      prevCountRef.current = data.unreadCount;
    },
    []
  );

  const loadNotifications = useCallback(async () => {
    if (pollerRef.current) {
      await pollerRef.current.pollNow({ force: true });
    }
  }, []);

  useEffect(() => {
    const poller = createNotificationPoller({
      intervalMs: NOTIFICATION_POLL_INTERVAL_MS,
      onUpdate: applyNotifications,
    });
    pollerRef.current = poller;
    poller.start();

    const onVisibility = () => poller.handleVisibilityChange();
    const onRefresh = () => {
      void poller.pollNow({ force: true });
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('lfd:refresh-notifications', onRefresh);

    return () => {
      poller.stop();
      pollerRef.current = null;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('lfd:refresh-notifications', onRefresh);
    };
  }, [applyNotifications]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  async function markOneRead(id: string) {
    await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
    await loadNotifications();
  }

  async function markAllRead() {
    await fetch('/api/notifications', { method: 'POST' });
    setLiveAnnouncement('All notifications marked as read.');
    await loadNotifications();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg px-1 py-0.5 text-slate-900 hover:text-blue-800"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-800 text-white shadow-sm">
            <SearchCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-base font-bold tracking-tight">
              Lost &amp; Found Detective
            </span>
            <span className="block text-xs font-medium text-slate-600">
              Agentic Campus Recovery
            </span>
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1 sm:gap-2">
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="relative" ref={panelRef}>
            <button
              type="button"
              onClick={() => setOpen((prev) => !prev)}
              aria-expanded={open}
              aria-controls="notification-drawer"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Alerts</span>
              {unreadCount > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-700 px-1.5 py-0.5 text-xs font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {open && (
              <section
                id="notification-drawer"
                aria-label="Notification Centre"
                className="absolute right-0 mt-2 w-80 max-w-[92vw] rounded-xl border border-slate-200 bg-white p-4 shadow-xl sm:w-96"
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Notification Centre ({unreadCount} unread)
                  </h2>
                  <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Close notifications"
                      className="rounded p-1 text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {notifications.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-600">
                    No notifications yet.
                  </p>
                ) : (
                  <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {notifications.map((n) => (
                      <li
                        key={n.id}
                        className={`rounded-lg border p-3 text-sm ${
                          n.read
                            ? 'border-slate-200 bg-slate-50 text-slate-700'
                            : 'border-blue-200 bg-blue-50/70 text-slate-900'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold">{n.title}</span>
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => markOneRead(n.id)}
                              className="shrink-0 rounded bg-white px-2 py-0.5 text-xs font-medium text-blue-800 ring-1 ring-blue-300 hover:bg-blue-100"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {n.message}
                        </p>
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          {new Date(n.createdAt).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}
