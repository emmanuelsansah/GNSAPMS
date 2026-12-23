import React, { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import { AcademicYearRecord, TermRecord } from '../types/gnsapms';

export const AcademicCalendarPage: React.FC = () => {
  const { effectiveRole } = useAuth();
  const { years, terms, refreshData } = useData();
  const canEdit = ['super_admin', 'ges_hq'].includes(effectiveRole);

  const [yearLabel, setYearLabel] = useState('');
  const [yStart, setYStart] = useState('');
  const [yEnd, setYEnd] = useState('');

  const [termYearId, setTermYearId] = useState('');
  const [termName, setTermName] = useState('Term 1');
  const [termNumber, setTermNumber] = useState(1);
  const [reopeningDate, setReopeningDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const id = `ay-${sanitizeId(yearLabel)}`;
      const rec: AcademicYearRecord = {
        id,
        label: yearLabel.trim(),
        startDate: yStart,
        endDate: yEnd,
        isCurrent: years.length === 0,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('academicYears', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'ACADEMIC_YEAR_CREATED',
        entityType: 'academicYear',
        entityId: id,
        summary: `Created academic year ${rec.label}.`,
      });
      setYearLabel('');
      setYStart('');
      setYEnd('');
      await refreshData();
      setToast({ msg: `Academic year ${rec.label} created.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to create year.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!termYearId) return;
    setSaving(true);
    try {
      const id = `term-${sanitizeId(termYearId)}-${termNumber}`;
      const rec: TermRecord = {
        id,
        academicYearId: termYearId,
        name: termName.trim(),
        number: termNumber,
        reopeningDate,
        isCurrent: terms.length === 0,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('terms', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'TERM_CREATED',
        entityType: 'term',
        entityId: id,
        summary: `Created ${rec.name} for academic year ${termYearId}.`,
      });
      setReopeningDate('');
      await refreshData();
      setToast({ msg: `${rec.name} added successfully.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to create term.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const setCurrentYear = async (target: AcademicYearRecord) => {
    await Promise.all(
      years.map((y) =>
        safeSetDoc('academicYears', y.id, { ...y, isCurrent: y.id === target.id, updatedAt: new Date().toISOString() })
      )
    );
    await refreshData();
    setToast({ msg: `${target.label} set as current academic year.`, type: 'success' });
  };

  const setCurrentTerm = async (target: TermRecord) => {
    await Promise.all(
      terms.map((t) =>
        safeSetDoc('terms', t.id, { ...t, isCurrent: t.id === target.id, updatedAt: new Date().toISOString() })
      )
    );
    await refreshData();
    setToast({ msg: `${target.name} set as active term.`, type: 'success' });
  };

  return (
    <div>
      <PageHeader
        title="Academic Years & Terms"
        subtitle="Configure national academic calendars and next-term reopening dates printed on report cards."
      />
      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Academic Years */}
        <div className="space-y-4">
          {canEdit && (
            <form onSubmit={handleCreateYear} className="bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <Plus className="w-4 h-4" /> New Academic Year
              </h2>
              <div className="grid grid-cols-3 gap-3">
                <input required placeholder="2027/2028" value={yearLabel} onChange={(e) => setYearLabel(e.target.value)} className="border border-slate-300 px-3 py-2 text-sm font-mono" />
                <input required type="date" value={yStart} onChange={(e) => setYStart(e.target.value)} className="border border-slate-300 px-2 py-2 text-xs" />
                <input required type="date" value={yEnd} onChange={(e) => setYEnd(e.target.value)} className="border border-slate-300 px-2 py-2 text-xs" />
              </div>
              <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                Add Academic Year
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Academic Years ({years.length})
            </div>
            {years.map((y) => (
              <div key={y.id} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-mono font-semibold text-sm text-[#0b1e3d]">
                    {y.label} {y.isCurrent && <span className="text-[#006b3f] text-xs font-sans ml-2">Current</span>}
                  </p>
                  <p className="text-xs text-slate-500">{y.startDate} to {y.endDate}</p>
                </div>
                {canEdit && !y.isCurrent && (
                  <button onClick={() => setCurrentYear(y)} className="text-xs font-semibold text-[#006b3f] hover:underline">
                    Set Current
                  </button>
                )}
              </div>
            ))}
            {years.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-slate-500">
                <CalendarDays className="w-4 h-4 mx-auto mb-1 text-slate-400" />
                No academic years configured yet.
              </div>
            )}
          </div>
        </div>

        {/* Terms */}
        <div className="space-y-4">
          {canEdit && (
            <form onSubmit={handleCreateTerm} className="bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <Plus className="w-4 h-4" /> New Academic Term
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <select required value={termYearId} onChange={(e) => setTermYearId(e.target.value)} className="border border-slate-300 px-3 py-2 text-sm bg-white">
                  <option value="">Select Year...</option>
                  {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
                </select>
                <input required placeholder="Term Name (e.g. Term 1)" value={termName} onChange={(e) => setTermName(e.target.value)} className="border border-slate-300 px-3 py-2 text-sm" />
                <input type="number" min={1} max={4} value={termNumber} onChange={(e) => setTermNumber(Number(e.target.value))} className="border border-slate-300 px-3 py-2 text-sm font-mono" />
                <div>
                  <input type="date" value={reopeningDate} onChange={(e) => setReopeningDate(e.target.value)} className="w-full border border-slate-300 px-2 py-2 text-xs" title="Next Term Reopening Date" />
                </div>
              </div>
              <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                Add Term
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Academic Terms ({terms.length})
            </div>
            {terms.map((t) => (
              <div key={t.id} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm text-[#0b1e3d]">
                    {t.name} · {years.find((y) => y.id === t.academicYearId)?.label || t.academicYearId}
                    {t.isCurrent && <span className="text-[#006b3f] text-xs ml-2">Active</span>}
                  </p>
                  <p className="text-xs text-slate-500">
                    Next term reopening: {t.reopeningDate || 'Not set'}
                  </p>
                </div>
                {canEdit && !t.isCurrent && (
                  <button onClick={() => setCurrentTerm(t)} className="text-xs font-semibold text-[#006b3f] hover:underline">
                    Set Active
                  </button>
                )}
              </div>
            ))}
            {terms.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-slate-500">No terms configured yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
