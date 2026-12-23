import React, { useState } from 'react';
import { Download, Link2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { ReportCardA4 } from '../components/ReportCardA4';
import { downloadReportCardPDF } from '../lib/exportUtils';
import { safeSetDoc } from '../lib/firestoreService';
import { ParentLinkRecord } from '../types/gnsapms';

export const ParentStudentPortalPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const { schools, students, reportCards, announcements, parentLinks, refreshData } = useData();

  const [schoolId, setSchoolId] = useState(schools[0]?.id || '');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [relationship, setRelationship] = useState('Guardian');
  const [selectedReportId, setSelectedReportId] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const selectedReport = reportCards.find((r) => r.id === selectedReportId) || reportCards[0];

  const handleRequestLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const school = schools.find((s) => s.id === schoolId);
    if (!profile || !school || !admissionNumber.trim()) return;
    setSaving(true);
    try {
      const id = `pl-${profile.uid.slice(0, 8)}-${Date.now().toString(36)}`;
      const ts = new Date().toISOString();
      const rec: ParentLinkRecord = {
        id,
        parentUid: profile.uid,
        parentEmail: profile.email,
        parentName: profile.fullName,
        schoolId: school.id,
        regionId: school.regionId,
        districtId: school.districtId,
        admissionNumber: admissionNumber.trim().toUpperCase(),
        relationship,
        status: 'pending',
        createdAt: ts,
        updatedAt: ts,
      };
      await safeSetDoc('parentLinks', id, rec as unknown as Record<string, unknown>);
      setAdmissionNumber('');
      await refreshData();
      setToast({ msg: 'Child link request submitted. The Headteacher will verify and approve it.', type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Request failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={effectiveRole === 'student' ? 'Student Academic Portal' : 'Parent / Guardian Portal'}
        subtitle="Only verified linked children and published report cards are displayed."
      />
      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          {effectiveRole !== 'student' && (
            <form onSubmit={handleRequestLink} className="bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <Link2 className="w-4 h-4" /> Link Child Account
              </h2>
              <p className="text-xs text-slate-500">
                Submit your child&apos;s school and admission number for Headteacher verification.
              </p>
              <select required value={schoolId} onChange={(e) => setSchoolId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="">Select Approved School...</option>
                {schools.filter((s) => s.status === 'Approved').map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input required placeholder="Admission Number (e.g. OTM-2026-001)" value={admissionNumber} onChange={(e) => setAdmissionNumber(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs font-mono" />
              <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="Mother">Mother</option>
                <option value="Father">Father</option>
                <option value="Guardian">Guardian</option>
              </select>
              <button type="submit" disabled={saving} className="w-full py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                Submit Verification Request
              </button>
            </form>
          )}

          {parentLinks.length > 0 && (
            <div className="bg-white border border-slate-200 divide-y divide-slate-100">
              <div className="px-4 py-2.5 bg-slate-50 text-xs font-bold text-[#0b1e3d]">Link Requests</div>
              {parentLinks.map((pl) => (
                <div key={pl.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono">{pl.admissionNumber}</span>
                  <StatusText status={pl.status} />
                </div>
              ))}
            </div>
          )}

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-2.5 bg-slate-50 text-xs font-bold text-[#0b1e3d]">
              Linked Students ({students.length})
            </div>
            {students.map((st) => (
              <div key={st.id} className="px-4 py-3 text-xs">
                <p className="font-semibold text-[#0b1e3d]">{st.fullName}</p>
                <p className="text-slate-500 font-mono">{st.admissionNumber}</p>
              </div>
            ))}
            {students.length === 0 && (
              <p className="px-4 py-6 text-xs text-slate-500 text-center">No linked student records yet.</p>
            )}
          </div>

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-2.5 bg-slate-50 text-xs font-bold text-[#0b1e3d]">School Announcements</div>
            {announcements.slice(0, 5).map((a) => (
              <div key={a.id} className="px-4 py-3 text-xs">
                <p className="font-semibold text-[#0b1e3d]">{a.title}</p>
                <p className="text-slate-600 mt-1">{a.body}</p>
              </div>
            ))}
            {announcements.length === 0 && (
              <p className="px-4 py-6 text-xs text-slate-500 text-center">No announcements posted.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 p-4">
            <select value={selectedReport?.id || ''} onChange={(e) => setSelectedReportId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
              <option value="">Select Published Report Card...</option>
              {reportCards.map((rc) => (
                <option key={rc.id} value={rc.id}>
                  {rc.studentName} — {rc.termName} ({rc.academicYearLabel})
                </option>
              ))}
            </select>
            {selectedReport && (
              <button onClick={() => downloadReportCardPDF(selectedReport)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
            )}
          </div>

          {selectedReport ? (
            <ReportCardA4 report={selectedReport} />
          ) : (
            <div className="bg-white border border-slate-200 p-12 text-center text-sm text-slate-500">
              No published report cards are currently linked to your account.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
