'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  FilePlus2,
  GitCompareArrows,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { StatusTracker } from '@/components/StatusTracker';
import { getLocationLabel } from '@/lib/services/campus-locations';
import {
  ITEM_STATUSES,
  type ItemStatus,
  type ItemType,
  type MatchRecord,
  type PublicItemReport,
} from '@/lib/types/domain';

export function DashboardClient() {
  const [items, setItems] = useState<PublicItemReport[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<'all' | ItemType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ItemStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [resetting, setResetting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [itemsRes, matchesRes] = await Promise.all([
        fetch('/api/items', { cache: 'no-store' }),
        fetch('/api/matches', { cache: 'no-store' }),
      ]);
      if (itemsRes.ok) {
        const itemsJson = (await itemsRes.json()) as { items: PublicItemReport[] };
        setItems(itemsJson.items);
      }
      if (matchesRes.ok) {
        const matchesJson = (await matchesRes.json()) as { matches: MatchRecord[] };
        setMatches(matchesJson.matches);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleResetDemo() {
    setResetting(true);
    try {
      const res = await fetch('/api/demo/reset', { method: 'POST' });
      if (res.ok) {
        setAnnouncement('Demo dataset reset to 6 lost and 6 found items.');
        window.dispatchEvent(new Event('lfd:refresh-notifications'));
        await loadData();
      }
    } finally {
      setResetting(false);
    }
  }

  async function handleMarkRecovered(itemId: string, title: string) {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Recovered' }),
    });
    if (res.ok) {
      setAnnouncement(`Marked ${title} as Recovered.`);
      window.dispatchEvent(new Event('lfd:refresh-notifications'));
      await loadData();
    }
  }

  const filteredItems = items.filter((item) => {
    if (typeFilter !== 'all' && item.type !== typeFilter) return false;
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const haystack = `${item.title} ${item.description} ${item.extracted.category} ${item.extracted.colour} ${item.extracted.brand} ${getLocationLabel(item.location)}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const lostCount = items.filter((i) => i.type === 'lost').length;
  const foundCount = items.filter((i) => i.type === 'found').length;
  const verifiedOrRecoveredCount = items.filter(
    (i) => i.status === 'Verified' || i.status === 'Recovered'
  ).length;

  return (
    <div className="space-y-8">
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {/* Hero / Overview */}
      <section className="rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-800/80 px-3 py-1 text-xs font-semibold text-blue-100 ring-1 ring-blue-400/30">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Powered by Google Gemini Multimodal Agents
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Autonomous Lost &amp; Found Matching &amp; Ownership Verification
            </h1>
            <p className="text-sm leading-relaxed text-blue-100 sm:text-base">
              Report lost or found campus items with a photo and description. Our Extraction,
              Matching, Verification, and Notification agents inspect attributes, score spatial
              and temporal proximity, verify true owners with private 3-question checks, and issue
              pickup codes.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/report?type=lost"
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-rose-700"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Report Lost
            </Link>
            <Link
              href="/report?type=found"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-emerald-700"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              Report Found
            </Link>
            <Link
              href="/matches"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-blue-950 shadow hover:bg-blue-50"
            >
              <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
              Matches ({matches.length})
            </Link>
          </div>
        </div>
      </section>

      {/* Summary Stats */}
      <section aria-label="Platform statistics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Lost Reports
          </p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">{lostCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Found Reports
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">{foundCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Matches &gt; 60%
          </p>
          <p className="mt-1 text-2xl font-extrabold text-blue-800">{matches.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Verified / Recovered
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            {verifiedOrRecoveredCount}
          </p>
        </div>
      </section>

      {/* Filters */}
      <section
        aria-label="Filter reported items"
        className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Filter by item type" className="inline-flex rounded-lg bg-slate-100 p-1">
            {(['all', 'lost', 'found'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={typeFilter === t}
                onClick={() => setTypeFilter(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-bold capitalize ${
                  typeFilter === t
                    ? 'bg-blue-800 text-white'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="status-filter" className="sr-only">
              Filter by recovery status
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ItemStatus)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Statuses</option>
              {ITEM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <label htmlFor="item-search" className="sr-only">
              Search items by keyword, brand, colour, or location
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="item-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search brand, colour, location..."
              className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
            />
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {resetting ? 'Resetting...' : 'Reset Demo Data'}
          </button>
        </div>
      </section>

      {/* Item Cards */}
      <section aria-label="Reported items list">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Loading Lost &amp; Found items...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
            No items match your current filters.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredItems.map((item) => {
              const itemMatches = matches.filter(
                (m) => m.lostItemId === item.id || m.foundItemId === item.id
              );
              const bestMatch = itemMatches[0];

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-white ${
                            item.type === 'lost' ? 'bg-rose-700' : 'bg-emerald-700'
                          }`}
                        >
                          {item.type}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {item.extracted.category}
                        </span>
                      </div>

                      {bestMatch && (
                        <Link
                          href="/matches"
                          className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-900 ring-1 ring-blue-300 hover:bg-blue-100"
                        >
                          {bestMatch.totalScore}% Match
                        </Link>
                      )}
                    </div>

                    <div className="mt-3 flex gap-4">
                      {item.imageDataUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.imageDataUrl}
                          alt={`${item.type} item thumbnail: ${item.title}`}
                          className="h-20 w-24 shrink-0 rounded-xl border border-slate-200 bg-slate-50 object-contain p-1"
                        />
                      )}
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                      <div>
                        <dt className="font-semibold text-slate-900">Colour / Brand</dt>
                        <dd>
                          {item.extracted.colour} • {item.extracted.brand}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-slate-900">Reporter</dt>
                        <dd>{item.reporterName}</dd>
                      </div>
                      <div className="col-span-2 flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <MapPin className="h-3.5 w-3.5 text-blue-800" aria-hidden="true" />
                          {getLocationLabel(item.location)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-600">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {new Date(item.occurredAt).toLocaleString()}
                        </span>
                      </div>
                    </dl>

                    {item.extracted.uniqueMarks.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {item.extracted.uniqueMarks.map((mark) => (
                          <span
                            key={mark}
                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {mark}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                    <StatusTracker currentStatus={item.status} compact />

                    {item.status === 'Verified' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
                        <span>
                          Pickup Code:{' '}
                          <strong className="font-mono">{item.pickupCode ?? 'Issued'}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleMarkRecovered(item.id, item.title)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 font-bold text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Mark Recovered
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
