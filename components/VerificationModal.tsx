'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import type { PublicVerificationSession } from '@/lib/types/domain';

interface VerificationModalProps {
  matchId: string;
  itemTitle: string;
  initialSession: PublicVerificationSession | null;
  onClose: () => void;
  onCompleted: () => void;
}

export function VerificationModal({
  matchId,
  itemTitle,
  initialSession,
  onClose,
  onCompleted,
}: VerificationModalProps) {
  const [session, setSession] = useState<PublicVerificationSession | null>(initialSession);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(!initialSession);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (session) {
      const prefilled: Record<string, string> = {};
      for (const q of session.questions) {
        const existing = session.claimantAnswers?.find((a) => a.questionId === q.id);
        prefilled[q.id] = existing?.answer ?? '';
      }
      setAnswers(prefilled);
      return;
    }

    let cancelled = false;
    async function start() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/verify/start`, {
          method: 'POST',
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to generate verification questions.');
        }
        if (!cancelled) {
          setSession(data.session);
          onCompleted();
          window.dispatchEvent(new Event('lfd:refresh-notifications'));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unexpected error.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [matchId, session, onCompleted]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;

    const payloadAnswers = session.questions.map((q) => ({
      questionId: q.id,
      answer: (answers[q.id] ?? '').trim(),
    }));

    if (payloadAnswers.some((a) => a.answer.length === 0)) {
      setError('Please answer all 3 ownership verification questions.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}/verify/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: payloadAnswers }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verification evaluation failed.');
      }
      setSession(data.session);
      onCompleted();
      window.dispatchEvent(new Event('lfd:refresh-notifications'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected error.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2
              id="verify-modal-title"
              ref={headingRef}
              tabIndex={-1}
              className="flex items-center gap-2 text-lg font-bold text-slate-900"
            >
              <ShieldCheck className="h-5 w-5 text-blue-800" aria-hidden="true" />
              Ownership Verification: {itemTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              AI generated 3 questions from private details on the found item. Hidden answers are never exposed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close verification dialog"
            className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4" aria-live="polite">
          {loading && (
            <p className="rounded-lg bg-blue-50 p-4 text-sm font-medium text-blue-900">
              Verification Agent is generating 3 ownership questions from the found item&apos;s hidden details...
            </p>
          )}

          {error && (
            <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-900">
              {error}
            </p>
          )}

          {session && session.verified === true && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                <div className="flex items-center gap-2 text-base font-bold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  Ownership Verified ({session.confidence}% confidence)
                </div>
                <p className="mt-1 text-sm">{session.judgementReason}</p>
              </div>

              {session.pickupDetails && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-slate-900">
                  <h3 className="text-sm font-bold text-blue-950">Pickup Instructions</h3>
                  <dl className="mt-2 space-y-1 text-sm">
                    <div>
                      <dt className="inline font-semibold">Pickup Desk: </dt>
                      <dd className="inline">{session.pickupDetails.desk}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Hours: </dt>
                      <dd className="inline">{session.pickupDetails.hours}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold">Pickup Code: </dt>
                      <dd className="inline rounded bg-white px-2 py-0.5 font-mono font-bold text-blue-900">
                        {session.pickupDetails.code}
                      </dd>
                    </div>
                    <div className="pt-1 text-xs text-slate-700">
                      {session.pickupDetails.instructions}
                    </div>
                  </dl>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {session && session.verified !== true && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {session.verified === false && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <ShieldAlert className="h-4 w-4 text-amber-800" aria-hidden="true" />
                    Not Verified Yet ({session.confidence}% confidence)
                  </div>
                  <p className="mt-1 text-xs">{session.judgementReason}</p>
                </div>
              )}

              {session.questions.map((q, index) => {
                const inputId = `verify-q-${q.id}`;
                return (
                  <div key={q.id}>
                    <label
                      htmlFor={inputId}
                      className="block text-sm font-semibold text-slate-900"
                    >
                      Question {index + 1}: {q.prompt}
                    </label>
                    <textarea
                      id={inputId}
                      rows={2}
                      required
                      value={answers[q.id] ?? ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Enter your specific answer..."
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700"
                    />
                  </div>
                );
              })}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
                >
                  {submitting ? 'Judging Answers...' : 'Submit Answers for AI Check'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
