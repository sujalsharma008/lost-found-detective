'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';
import type { AgentLogEntry, AgentName } from '@/lib/types/domain';

const AGENT_FILTERS: Array<'all' | AgentName> = [
  'all',
  'Extraction Agent',
  'Matching Agent',
  'Verification Agent',
  'Notification Agent',
];

const STATUS_BADGES: Record<AgentLogEntry['status'], string> = {
  success: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  cached: 'bg-blue-100 text-blue-900 border-blue-300',
  fallback: 'bg-amber-100 text-amber-950 border-amber-300',
  skipped: 'bg-slate-100 text-slate-700 border-slate-300',
  error: 'bg-rose-100 text-rose-900 border-rose-300',
};

export function ActivityLogClient() {
  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [agentFilter, setAgentFilter] = useState<'all' | AgentName>('all');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/activity', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { logs: AgentLogEntry[] };
      setLogs(data.logs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const visibleLogs =
    agentFilter === 'all' ? logs : logs.filter((entry) => entry.agent === agentFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div role="group" aria-label="Filter by agent" className="flex flex-wrap gap-1.5">
          {AGENT_FILTERS.map((agent) => (
            <button
              key={agent}
              type="button"
              aria-pressed={agentFilter === agent}
              onClick={() => setAgentFilter(agent)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                agentFilter === agent
                  ? 'bg-blue-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {agent === 'all' ? 'All Agents' : agent}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh Log
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Loading agent execution trace...
        </div>
      ) : visibleLogs.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-700">
          No agent activity recorded for this filter yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-700">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Timestamp
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Agent &amp; Action
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Outcome
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Model / Latency
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Step Summary
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-bold text-slate-900">
                        <Activity className="h-3.5 w-3.5 text-blue-800" aria-hidden="true" />
                        <span>{log.agent}</span>
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-600">
                        {log.action}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold uppercase ${STATUS_BADGES[log.status]}`}
                      >
                        {log.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
                      <div className="font-mono font-semibold">{log.model}</div>
                      <div className="text-slate-500">{log.latencyMs} ms</div>
                    </td>
                    <td className="px-4 py-3 text-xs leading-relaxed text-slate-800">
                      {log.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
