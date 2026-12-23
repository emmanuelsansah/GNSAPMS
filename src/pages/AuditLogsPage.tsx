import React, { useEffect, useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { PageHeader } from '../components/ui/Primitives';
import { safeGetDocs } from '../lib/firestoreService';
import { exportToCSV } from '../lib/exportUtils';
import { AuditLogRecord } from '../types/gnsapms';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    safeGetDocs<AuditLogRecord>('auditLogs', [], 200)
      .then((res) => setLogs(res.sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        (l.actorEmail || '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  return (
    <div>
      <PageHeader
        title="Immutable Audit Logs"
        subtitle="Append-only record of logins, school approvals, mark modifications, report publications, promotions, and permission changes."
        actions={
          <button
            onClick={() =>
              exportToCSV(
                'GNSAPMS_Audit_Logs.csv',
                filtered.map((l) => ({
                  Timestamp: l.createdAt,
                  Actor: l.actorEmail || l.actorUid,
                  Role: l.actorRole,
                  Action: l.action,
                  Entity: l.entityType,
                  Summary: l.summary,
                }))
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        }
      />

      <div className="bg-white border border-slate-200 p-4 mb-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by action, user email, or summary..."
            className="w-full border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">Timestamp (UTC)</th>
              <th className="text-left px-4 py-2.5 font-semibold">Actor</th>
              <th className="text-left px-4 py-2.5 font-semibold">Role</th>
              <th className="text-left px-4 py-2.5 font-semibold">Action</th>
              <th className="text-left px-4 py-2.5 font-semibold">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((l) => (
              <tr key={l.id}>
                <td className="px-4 py-2.5 font-mono whitespace-nowrap text-slate-600">
                  {l.createdAt.replace('T', ' ').slice(0, 19)}
                </td>
                <td className="px-4 py-2.5 text-[#0b1e3d]">{l.actorEmail || l.actorUid.slice(0, 10)}</td>
                <td className="px-4 py-2.5 capitalize">{l.actorRole.replace('_', ' ')}</td>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#0b1e3d]">{l.action}</td>
                <td className="px-4 py-2.5 text-slate-700">{l.summary}</td>
              </tr>
            ))}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No audit entries recorded yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
