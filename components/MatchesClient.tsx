'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { StatusTracker } from '@/components/StatusTracker';
import { VerificationModal } from '@/components/VerificationModal';
import { getLocationLabel } from '@/lib/services/campus-locations';
import type {
  ItemStatus,
  MatchRecord,
  PublicItemReport,
  PublicVerificationSession,
} from '@/lib/types/domain';

interface EnrichedMatch extends MatchRecord {
  lostItem: PublicItemReport | null;
  foundItem: PublicItemReport | null;
  verification: PublicVerificationSession | null;
}

export function MatchesClient() {
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMatch, setActiveMatch] = useState<EnrichedMatch | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string>('');

  const fetchMatches = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/matches', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { matches: EnrichedMatch[] };
      setMatches(data.matches);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMatches();
  }, [fetchMatches]);

  async function markRecovered(itemId: string, title: string) {
    const res = await fetch(`/api/items/${encodeURIComponent(itemId)}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Recovered' }),
    });
    if (res.ok) {
      setStatusFeedback(`Marked "${title}" as Recovered.`);
      window.dispatchEvent(new Event('lfd:refresh-notifications'));
      await fetchMatches();
    }
  }

  return (
    <div className="space-y-6">
      <div role="status" aria-live="polite" className="sr-only">
        {statusFeedback}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading qualifying matches above 60%...
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          No matches above 60% confidence yet. Submit a Lost or Found report to trigger the Matching Agent.
        </div>
      ) : (
        <div className="space-y-5">
          {matches.map((match) => {
            const trackerStatus: ItemStatus =
              match.status === 'Rejected'
                ? 'Verification Pending'
                : (match.status as ItemStatus);

            return (
              <article
                key={match.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-800 px-3 py-1 text-xs font-bold text-white">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {match.totalScore}% Match Score
                      </span>
                      <span className="text-xs font-medium text-slate-600">
                        Gemini: {match.geminiScore}% • Location: {match.locationScore}% • Time: {match.timeScore}%
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {match.lostItem?.title ?? match.lostItemId} ↔{' '}
                      {match.foundItem?.title ?? match.foundItemId}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {match.status !== 'Verified' && match.status !== 'Recovered' && (
                      <button
                        type="button"
                        onClick={() => setActiveMatch(match)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900"
                      >
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        {match.verification
                          ? 'Answer Verification Questions'
                          : 'Start Ownership Verification'}
                      </button>
                    )}

                    {match.status === 'Verified' && match.lostItem && (
                      <button
                        type="button"
                        onClick={() => markRecovered(match.lostItem!.id, match.lostItem!.title)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Confirm Pickup &amp; Mark Recovered
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 rounded-lg bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800">
                  <strong className="font-semibold">AI Match Reason:</strong> {match.reason}
                </p>

                <div className="mt-4">
                  <StatusTracker currentStatus={trackerStatus} />
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {match.lostItem && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
                      <span className="inline-block rounded bg-rose-700 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                        Lost Report
                      </span>
                      <div className="mt-2 flex gap-3">
                        {match.lostItem.imageDataUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={match.lostItem.imageDataUrl}
                            alt={`Photo of lost ${match.lostItem.title}`}
                            className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900">
                            {match.lostItem.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-700">
                            {match.lostItem.description}
                          </p>
                          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            {getLocationLabel(match.lostItem.location)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {match.foundItem && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
                      <span className="inline-block rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                        Found Report ({match.foundItem.extracted.hiddenDetailsCount} private clues locked)
                      </span>
                      <div className="mt-2 flex gap-3">
                        {match.foundItem.imageDataUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={match.foundItem.imageDataUrl}
                            alt={`Photo of found ${match.foundItem.title}`}
                            className="h-16 w-20 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                          />
                        )}
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900">
                            {match.foundItem.title}
                          </h3>
                          <p className="mt-1 text-xs text-slate-700">
                            {match.foundItem.description}
                          </p>
                          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-slate-600">
                            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                            {getLocationLabel(match.foundItem.location)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {match.verification?.pickupDetails && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-900">
                    <span className="font-bold text-blue-950">Verified Pickup Desk:</span>{' '}
                    {match.verification.pickupDetails.desk} •{' '}
                    <span className="font-semibold">Code:</span>{' '}
                    <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-blue-900">
                      {match.verification.pickupDetails.code}
                    </code>{' '}
                    • {match.verification.pickupDetails.hours}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {activeMatch && (
        <VerificationModal
          matchId={activeMatch.id}
          itemTitle={activeMatch.lostItem?.title ?? 'Matched Item'}
          initialSession={activeMatch.verification}
          onClose={() => setActiveMatch(null)}
          onCompleted={() => {
            void fetchMatches();
          }}
        />
      )}
    </div>
  );
}
