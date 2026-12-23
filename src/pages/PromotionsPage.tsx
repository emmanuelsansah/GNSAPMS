import React, { useMemo, useState } from 'react';
import { ArrowRightCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { computeAttendanceSummary, computeClassStandings } from '../lib/academicEngine';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { PromotionDecision, PromotionRecord, SAMPLE_GRADING_BANDS } from '../types/gnsapms';

export const PromotionsPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const { schools, years, classes, subjects, students, marks, attendance, promotions, refreshData, scopedSchoolId } = useData();
  const canApprove = ['super_admin', 'headteacher'].includes(effectiveRole);

  const [schoolId, setSchoolId] = useState(scopedSchoolId || schools[0]?.id || '');
  const activeSchool = schools.find((s) => s.id === schoolId) || schools[0];
  const schoolClasses = useMemo(() => classes.filter((c) => c.schoolId === activeSchool?.id), [classes, activeSchool]);
  const [fromClassId, setFromClassId] = useState('');
  const activeClass = schoolClasses.find((c) => c.id === fromClassId) || schoolClasses[0];
  const [toClassId, setToClassId] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const activeYear = years.find((y) => y.isCurrent) || years[0];

  const candidates = useMemo(() => {
    if (!activeClass || !activeSchool) return [];
    const clsStudents = students.filter((s) => s.classId === activeClass.id && s.status === 'Active');
    const clsSubjects = subjects.filter((s) => s.schoolId === activeSchool.id && s.stage === activeClass.stage && s.active);
    const standings = computeClassStandings({
      students: clsStudents,
      subjects: clsSubjects,
      marks: marks.filter((m) => m.classId === activeClass.id),
      attendance: attendance.filter((a) => a.classId === activeClass.id),
      gradingBands: SAMPLE_GRADING_BANDS,
    });
    return clsStudents.map((stu) => {
      const s = standings.find((x) => x.studentId === stu.id);
      const att = computeAttendanceSummary(attendance.filter((a) => a.studentId === stu.id));
      const existing = promotions.find((p) => p.studentId === stu.id && p.academicYearId === activeYear?.id);
      return {
        student: stu,
        averageScore: s?.averageScore ?? 0,
        attendanceRate: att.percentage,
        existingDecision: existing?.decision || 'pending',
        existingId: existing?.id,
      };
    });
  }, [activeClass, activeSchool, students, subjects, marks, attendance, promotions, activeYear]);

  const handleDecision = async (studentId: string, decision: PromotionDecision) => {
    if (!profile || !activeSchool || !activeClass || !activeYear) return;
    const stu = students.find((s) => s.id === studentId);
    if (!stu) return;
    const targetClass = schoolClasses.find((c) => c.id === toClassId);
    if (decision === 'promote' && !targetClass) {
      setToast({ msg: 'Select the destination class before approving a promotion.', type: 'error' });
      return;
    }

    setSaving(true);
    try {
      const ts = new Date().toISOString();
      const cand = candidates.find((c) => c.student.id === studentId);
      const id = cand?.existingId || `prm-${stu.id}-${activeYear.id}`.replace(/[^a-zA-Z0-9_-]/g, '');
      const rec: PromotionRecord = {
        id,
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        academicYearId: activeYear.id,
        studentId: stu.id,
        studentName: stu.fullName,
        fromClassId: activeClass.id,
        fromClassName: activeClass.name,
        toClassId: decision === 'promote' ? targetClass?.id : activeClass.id,
        toClassName: decision === 'promote' ? targetClass?.name : activeClass.name,
        averageScore: cand?.averageScore ?? 0,
        attendancePercentage: cand?.attendanceRate ?? 0,
        decision,
        reviewedBy: profile.uid,
        approvedBy: profile.uid,
        createdAt: ts,
        updatedAt: ts,
      };
      await safeSetDoc('promotions', id, rec as unknown as Record<string, unknown>);

      // Only move active class upon explicit authorized Promote or Graduate decision
      if (decision === 'promote' && targetClass) {
        await safeSetDoc('students', stu.id, { ...stu, classId: targetClass.id, updatedAt: ts });
      } else if (decision === 'graduate') {
        await safeSetDoc('students', stu.id, { ...stu, status: 'Graduated', updatedAt: ts });
      }

      await logAudit({
        actorRole: effectiveRole,
        action: `PROMOTION_${decision.toUpperCase()}`,
        entityType: 'promotion',
        entityId: id,
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        summary: `Promotion decision "${decision}" approved for ${stu.fullName} (${activeClass.name}).`,
      });
      await refreshData();
      setToast({ msg: `Recorded "${decision}" decision for ${stu.fullName}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Decision failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Student Promotion Management"
        subtitle="Authorized end-of-year review. No pupil is automatically promoted or repeated without explicit Headteacher approval."
      />
      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="bg-white border border-slate-200 p-4 mb-5 flex flex-wrap items-center gap-3">
        <select value={activeSchool?.id || ''} onChange={(e) => setSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
          {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={activeClass?.id || ''} onChange={(e) => setFromClassId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
          {schoolClasses.map((c) => <option key={c.id} value={c.id}>From: {c.name}</option>)}
        </select>
        <ArrowRightCircle className="w-4 h-4 text-slate-400" />
        <select value={toClassId} onChange={(e) => setToClassId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
          <option value="">Select Next Class (for Promote)...</option>
          {schoolClasses.map((c) => <option key={c.id} value={c.id}>To: {c.name}</option>)}
        </select>
      </div>

      <div className="bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">Admission No.</th>
              <th className="text-left px-4 py-2.5 font-semibold">Student</th>
              <th className="text-right px-4 py-2.5 font-semibold">Avg Score (%)</th>
              <th className="text-right px-4 py-2.5 font-semibold">Attendance (%)</th>
              <th className="text-left px-4 py-2.5 font-semibold">Current Decision</th>
              {canApprove && <th className="text-right px-4 py-2.5 font-semibold">Authorized Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {candidates.map((c) => (
              <tr key={c.student.id}>
                <td className="px-4 py-3 font-mono text-xs">{c.student.admissionNumber}</td>
                <td className="px-4 py-3 font-medium text-[#0b1e3d]">{c.student.fullName}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{c.averageScore}%</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">{c.attendanceRate}%</td>
                <td className="px-4 py-3"><StatusText status={c.existingDecision} /></td>
                {canApprove && (
                  <td className="px-4 py-3 text-right space-x-2">
                    <button disabled={saving} onClick={() => handleDecision(c.student.id, 'promote')} className="text-xs font-semibold text-[#006b3f] hover:underline">Promote</button>
                    <button disabled={saving} onClick={() => handleDecision(c.student.id, 'repeat')} className="text-xs font-semibold text-[#9a6b00] hover:underline">Repeat</button>
                    <button disabled={saving} onClick={() => handleDecision(c.student.id, 'graduate')} className="text-xs font-semibold text-[#0b1e3d] hover:underline">Graduate</button>
                  </td>
                )}
              </tr>
            ))}
            {candidates.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">No students available for promotion review in this class.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
