import React from 'react';
import { ReportItemForm } from '@/components/ReportItemForm';
import type { ItemType } from '@/lib/types/domain';

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  const initialType: ItemType = params.type === 'found' ? 'found' : 'lost';

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Report a Lost or Found Item
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Submit details and an optional photo. Our Gemini Extraction Agent extracts structured
          attributes, and the Matching Agent checks opposite-type items for scores above 60%.
        </p>
      </div>
      <ReportItemForm initialType={initialType} />
    </div>
  );
}
