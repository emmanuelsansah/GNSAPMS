import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { computeAttendanceSummary } from '../lib/academicEngine';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { AttendanceRecord, AttendanceStatus } from '../types/gnsapms';

export const AttendancePage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const { schools, years, terms, classes, students, attendance, refreshData, scopedSchoolId } = useData();
  const canRecord = ['super_admin', 'headteacher', 'class_teacher', 'subject_teacher'].includes(effectiveRole);

  const [schoolId, setSchoolId] = useState(scopedSchoolId || schools[0]?.id || '');
  const activeSchool = schools.find((s) => s.id === schoolId) || schools[0];
  const schoolClasses = useMemo(() => classes.filter((c) => c.schoolId === activeSchool?.id), [classes, activeSchool]);
  const [classId, setClassId] = useState('');
  const activeClass = schoolClasses.find((c) => c.id === classId) || schoolClasses[0];
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const activeYear = years.find((y) => y.isCurrent) || years[0];
  const activeTerm = terms.find((t) => t.isCurrent) || terms[0];

  const classStudents = useMemo(
    () => students.filter((st) => st.classId === activeClass?.id && st.status === 'Active'),
    [students, activeClass]
  );

  const classAttendance = useMemo(
    () => attendance.filter((a) => a.classId === activeClass?.id),
    [attendance, activeClass]
  );

  const getStatusForDate = (studentId: string): AttendanceStatus => {
    if (draftStatuses[studentId]) return draftStatuses[studentId];
    const rec = classAttendance.find((a) => a.studentId === studentId && a.date === date);
    return rec?.status || 'present';
  };

  const handleSave = async () => {
    if (!profile || !activeSchool || !activeClass || !activeYear || !activeTerm) return;
    setSaving(true);
    try {
      const ts = new Date().toISOString();
      for (const stu of classStudents) {
        const status = getStatusForDate(stu.id);
        const id = `att-${stu.id}-${date}`.replace(/[^a-zA-Z0-9_-]/g, '');
        const rec: AttendanceRecord = {
          id,
          schoolId: activeSchool.id,
          regionId: activeSchool.regionId,
          districtId: activeSchool.districtId,
          academicYearId: activeYear.id,
          termId: activeTerm.id,
          classId: activeClass.id,
          studentId: stu.id,
          date,
          status,
          recordedBy: profile.uid,
          createdAt: ts,
        };
        await safeSetDoc('attendance', id, rec as unknown as Record<string, unknown>);
      }
      await logAudit({
        actorRole: effectiveRole,
        action: 'ATTENDANCE_RECORDED',
        entityType: 'attendance',
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        summary: `Recorded attendance for ${activeClass.name} on ${date} (${classStudents.length} pupils).`,
      });
      setDraftStatuses({});
      await refreshData();
      setToast({ msg: `Attendance saved for ${activeClass.name} (${date}).`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Unable to save attendance.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const studentSummaries = useMemo(
    () =>
      classStudents.map((stu) => {
        const summary = computeAttendanceSummary(classAttendance.filter((a) => a.studentId === stu.id));
        return { student: stu, ...summary };
      }),
    [classStudents, classAttendance]
  );

  return (
    <div>
      <PageHeader
        title="Daily Attendance Management"
        subtitle="Track Present, Absent, Late, and Excused attendance. Summaries sync automatically to report cards."
        actions={
          canRecord && classStudents.length > 0 ? (
            <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white disabled:opacity-60">
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Roll Call'}
            </button>
          ) : undefined
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="bg-white border border-slate-200 p-4 mb-5 flex flex-wrap items-center gap-3">
        <select value={activeSchool?.id || ''} onChange={(e) => setSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
          {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={activeClass?.id || ''} onChange={(e) => setClassId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
          {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setDraftStatuses({}); }} className="border border-slate-300 px-3 py-2 text-xs font-mono" />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#0b1e3d] text-white text-xs">
                <th className="text-left px-4 py-2.5 font-semibold">Student</th>
                <th className="text-center px-3 py-2.5 font-semibold">Roll Call ({date})</th>
                <th className="text-right px-3 py-2.5 font-semibold">Days Present</th>
                <th className="text-right px-3 py-2.5 font-semibold">Rate (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {studentSummaries.map((row) => (
                <tr key={row.student.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-[#0b1e3d]">{row.student.fullName}</p>
                    <p className="text-xs font-mono text-slate-500">{row.student.admissionNumber}</p>
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <div className="inline-flex border border-slate-200">
                      {(['present', 'absent', 'late', 'excused'] as AttendanceStatus[]).map((st) => {
                        const active = getStatusForDate(row.student.id) === st;
                        const activeCls =
                          st === 'present'
                            ? 'bg-[#006b3f] text-white'
                            : st === 'absent'
                              ? 'bg-[#ce1126] text-white'
                              : st === 'late'
                                ? 'bg-[#d4a000] text-[#0b1e3d]'
                                : 'bg-[#0b1e3d] text-white';
                        return (
                          <button
                            key={st}
                            type="button"
                            disabled={!canRecord}
                            onClick={() => setDraftStatuses((prev) => ({ ...prev, [row.student.id]: st }))}
                            className={`px-2 py-1 text-[11px] font-medium capitalize transition-colors ${active ? activeCls : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">
                    {row.present} / {row.totalDays}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-xs">
                    {row.percentage}%
                  </td>
                </tr>
              ))}
              {studentSummaries.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500">No students enrolled in this class.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-[#0b1e3d] mb-1">Attendance Rate by Pupil</h2>
          <p className="text-xs text-slate-500 mb-4">Cumulative percentage across logged school days</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={studentSummaries.map((s) => ({ name: s.student.fullName.split(' ')[0], rate: s.percentage }))} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                <Bar dataKey="rate" name="Attendance (%)" fill="#006b3f" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
