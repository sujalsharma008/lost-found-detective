import React from 'react';
import { Check } from 'lucide-react';
import { ITEM_STATUSES, type ItemStatus } from '@/lib/types/domain';

interface StatusTrackerProps {
  currentStatus: ItemStatus;
  compact?: boolean;
}

export function StatusTracker({ currentStatus, compact = false }: StatusTrackerProps) {
  const currentIndex = ITEM_STATUSES.indexOf(currentStatus);

  return (
    <nav aria-label="Item recovery progress">
      <ol className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {ITEM_STATUSES.map((step, idx) => {
          const isCompleted = idx < currentIndex || currentStatus === 'Recovered';
          const isCurrent = idx === currentIndex && currentStatus !== 'Recovered';

          return (
            <li
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex items-center gap-1.5"
            >
              <span
                className={`inline-flex items-center gap-1 rounded-full border font-medium ${
                  compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
                } ${
                  isCompleted
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : isCurrent
                      ? 'border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700'
                      : 'border-slate-300 bg-white text-slate-600'
                }`}
              >
                {isCompleted ? (
                  <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      isCurrent ? 'bg-blue-700' : 'bg-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>{step}</span>
              </span>
              {idx < ITEM_STATUSES.length - 1 && (
                <span className="text-xs text-slate-400" aria-hidden="true">
                  →
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
