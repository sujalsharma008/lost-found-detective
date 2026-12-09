import React from 'react';
import { MatchesClient } from '@/components/MatchesClient';

export default function MatchesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Matches &amp; Ownership Verification
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Only pairs scoring above 60% (65% Gemini AI similarity + 20% campus proximity + 15%
          time gap) are shown. Complete the 3-question verification challenge to receive pickup
          instructions.
        </p>
      </div>
      <MatchesClient />
    </div>
  );
}
