'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { compressImageFile } from '@/lib/client/image-compressor';
import { CAMPUS_LOCATIONS } from '@/lib/services/campus-locations';
import type {
  CampusLocationId,
  ItemType,
  MatchRecord,
  PublicItemReport,
} from '@/lib/types/domain';

function getLocalDateTimeDefault(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

interface ReportItemFormProps {
  initialType?: ItemType;
  onSubmitted?: () => void;
}

export function ReportItemForm({ initialType = 'lost', onSubmitted }: ReportItemFormProps) {
  const [type, setType] = useState<ItemType>(initialType);
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<CampusLocationId>('main-library');
  const [occurredAt, setOccurredAt] = useState(getLocalDateTimeDefault);
  const [reporterName, setReporterName] = useState('');
  const [hiddenNotes, setHiddenNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submissionResult, setSubmissionResult] = useState<{
    item: PublicItemReport;
    matches: MatchRecord[];
    extractionCacheHit: boolean;
  } | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setImageError(null);
    if (!file) return;

    try {
      const { dataUrl, bytes } = await compressImageFile(file);
      const kb = Math.max(1, Math.round(bytes / 1024));
      setImageDataUrl(dataUrl);
      setImageName(`${file.name} (${kb} KB)`);
    } catch (err) {
      setImageDataUrl(undefined);
      setImageName(null);
      setImageError(err instanceof Error ? err.message : 'Invalid image.');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSubmissionResult(null);

    try {
      const isoDate = new Date(occurredAt).toISOString();
      const res = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          description,
          location,
          occurredAt: isoDate,
          reporterName: reporterName.trim() || 'Campus Reporter',
          imageDataUrl,
          hiddenNotes: type === 'found' ? hiddenNotes : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        const issueMsg = data.issues?.[0]?.message;
        throw new Error(issueMsg || data.error || 'Failed to submit report.');
      }

      setSubmissionResult(data);
      setDescription('');
      setHiddenNotes('');
      setImageDataUrl(undefined);
      setImageName(null);
      window.dispatchEvent(new Event('lfd:refresh-notifications'));
      onSubmitted?.();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unexpected submission error.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div
        role="tablist"
        aria-label="Report type"
        className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={type === 'lost'}
          onClick={() => setType('lost')}
          className={`rounded-lg px-4 py-2.5 text-sm font-bold transition-colors ${
            type === 'lost'
              ? 'bg-rose-700 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          Report Lost Item
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={type === 'found'}
          onClick={() => setType('found')}
          className={`rounded-lg px-4 py-2.5 text-sm font-bold transition-colors ${
            type === 'found'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'text-slate-700 hover:bg-white/70'
          }`}
        >
          Report Found Item
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div>
          <label htmlFor="item-reporter-name" className="block text-sm font-semibold text-slate-900">
            Your Name or Campus Handle
          </label>
          <input
            id="item-reporter-name"
            type="text"
            value={reporterName}
            onChange={(e) => setReporterName(e.target.value)}
            placeholder="e.g., Alex Morgan"
            maxLength={80}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700"
          />
        </div>

        <div>
          <label htmlFor="item-photo" className="block text-sm font-semibold text-slate-900">
            Item Photo (optional, JPEG/PNG/WebP/GIF, resized automatically)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <label
              htmlFor="item-photo"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100"
            >
              <ImagePlus className="h-4 w-4 text-blue-800" aria-hidden="true" />
              <span>{imageName ? 'Change Photo' : 'Upload Photo'}</span>
            </label>
            <input
              id="item-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handleFileChange}
              aria-describedby="photo-help"
              aria-invalid={Boolean(imageError)}
              className="sr-only"
            />
            {imageName && (
              <span className="text-xs font-medium text-slate-700">{imageName}</span>
            )}
            {imageDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(undefined);
                  setImageName(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            )}
          </div>
          <p id="photo-help" className="mt-1 text-xs text-slate-600">
            Images are resized and compressed client-side to under 1 MB before upload.
          </p>
          {imageError && (
            <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-700">
              {imageError}
            </p>
          )}
          {imageDataUrl && (
            <div className="mt-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt={`Uploaded preview for ${type} item report`}
                className="h-32 w-44 rounded-lg border border-slate-200 object-cover"
              />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="item-description" className="block text-sm font-semibold text-slate-900">
            Item Description <span className="text-rose-700">*</span>
          </label>
          <textarea
            id="item-description"
            rows={4}
            required
            minLength={10}
            maxLength={1200}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-describedby="description-help"
            placeholder={
              type === 'lost'
                ? 'Describe colour, brand, stickers, scratches, or contents (e.g., Black Fossil bifold wallet with campus transit card inside)...'
                : 'Describe where you found it and visible attributes (brand, colour, condition)...'
            }
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700"
          />
          <p id="description-help" className="mt-1 text-xs text-slate-600">
            Minimum 10 characters. More detail improves AI matching accuracy.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="item-location" className="block text-sm font-semibold text-slate-900">
              Campus Location <span className="text-rose-700">*</span>
            </label>
            <select
              id="item-location"
              value={location}
              onChange={(e) => setLocation(e.target.value as CampusLocationId)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700"
            >
              {CAMPUS_LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="item-occurred-at" className="block text-sm font-semibold text-slate-900">
              Date &amp; Time {type === 'lost' ? 'Lost' : 'Found'} <span className="text-rose-700">*</span>
            </label>
            <input
              id="item-occurred-at"
              type="datetime-local"
              required
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700"
            />
          </div>
        </div>

        {type === 'found' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
            <label htmlFor="item-hidden-notes" className="block text-sm font-semibold text-amber-950">
              Private Verification Details (Never shown to claimants)
            </label>
            <textarea
              id="item-hidden-notes"
              rows={2}
              maxLength={500}
              value={hiddenNotes}
              onChange={(e) => setHiddenNotes(e.target.value)}
              placeholder="e.g., Lockscreen photo is a golden retriever, initials M.K. inside pocket, key tag #4B..."
              className="mt-1.5 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700"
            />
            <p className="mt-1 text-xs text-amber-900">
              Our Verification Agent uses these secret details to quiz claimants without revealing answers.
            </p>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>
            {submitting
              ? 'Running Extraction & Matching Agents...'
              : `Submit ${type === 'lost' ? 'Lost' : 'Found'} Report`}
          </span>
        </button>
      </form>

      <div aria-live="polite" className="mt-5">
        {submissionResult && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
            <div className="flex items-center gap-2 text-sm font-bold">
              <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
              Report Saved &amp; Analyzed: {submissionResult.item.title}
            </div>
            <p className="mt-1 text-xs text-emerald-900">
              Extracted {submissionResult.item.extracted.category} ({submissionResult.item.extracted.colour},{' '}
              {submissionResult.item.extracted.brand})
              {submissionResult.extractionCacheHit ? ' • served from extraction cache' : ''}.
            </p>
            <p className="mt-2 text-sm font-semibold">
              {submissionResult.matches.length > 0
                ? `Found ${submissionResult.matches.length} qualifying match(es) above 60%!`
                : 'No immediate matches above 60% yet. Future opposite reports will automatically be checked.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/matches"
                className="rounded-lg bg-emerald-800 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-900"
              >
                View Matches &amp; Verify
              </Link>
              <Link
                href="/activity"
                className="rounded-lg border border-emerald-700 bg-white px-3.5 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
              >
                Inspect Agent Log
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
