import React from 'react';
import { ActivityLogClient } from '@/components/ActivityLogClient';

export default function ActivityPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Agent Activity Log
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Real-time audit trail of every Extraction, Matching, Verification, and Notification agent
          execution step, including cache hits and latencies.
        </p>
      </div>
      <ActivityLogClient />
    </div>
  );
}
