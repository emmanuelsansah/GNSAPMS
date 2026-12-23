import React, { useMemo, useState } from 'react';
import { Plus, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import { TeacherAssignmentRecord, TeacherRecord } from '../types/gnsapms';

export const TeachersPage: React.FC = () => {
  const { effectiveRole } = useAuth();
  const { schools, classes, subjects, years, teachers, assignments, refreshData, scopedSchoolId } = useData();
  const canEdit = ['super_admin', 'headteacher'].includes(effectiveRole);

  const [activeSchoolId, setActiveSchoolId] = useState(scopedSchoolId || '');
  const currentSchool = useMemo(
    () => schools.find((s) => s.id === (activeSchoolId || scopedSchoolId)) || schools[0],
    [schools, activeSchoolId, scopedSchoolId]
  );

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    staffId: '',
    fullName: '',
    email: '',
    phone: '',
    gender: 'Female' as 'Male' | 'Female',
    roleType: 'class_teacher' as TeacherRecord['roleType'],
    qualification: '',
  });

  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignClassId, setAssignClassId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [isClassTeacher, setIsClassTeacher] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const schoolTeachers = useMemo(() => teachers.filter((t) => !currentSchool || t.schoolId === currentSchool.id), [teachers, currentSchool]);
  const schoolClasses = useMemo(() => classes.filter((c) => c.schoolId === currentSchool?.id), [classes, currentSchool]);
  const schoolSubjects = useMemo(() => subjects.filter((s) => s.schoolId === currentSchool?.id), [subjects, currentSchool]);
  const schoolAssignments = useMemo(() => assignments.filter((a) => a.schoolId === currentSchool?.id), [assignments, currentSchool]);

  const handleRegisterTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSchool) return;
    setSaving(true);
    try {
      const id = `tch-${sanitizeId(currentSchool.id)}-${sanitizeId(form.staffId)}`;
      const rec: TeacherRecord = {
        id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        staffId: form.staffId.trim().toUpperCase(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        gender: form.gender,
        roleType: form.roleType,
        qualification: form.qualification.trim(),
        status: 'Active',
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('teachers', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'TEACHER_REGISTERED',
        entityType: 'teacher',
        entityId: id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        summary: `Registered teacher ${rec.fullName} (${rec.staffId}) at ${currentSchool.name}.`,
      });
      setShowForm(false);
      setForm({ staffId: '', fullName: '', email: '', phone: '', gender: 'Female', roleType: 'class_teacher', qualification: '' });
      await refreshData();
      setToast({ msg: `Teacher "${rec.fullName}" registered.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Registration failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const curYear = years.find((y) => y.isCurrent) || years[0];
    if (!currentSchool || !curYear || !assignTeacherId || !assignClassId) return;
    setSaving(true);
    try {
      const id = `asg-${sanitizeId(assignTeacherId)}-${sanitizeId(assignClassId)}-${sanitizeId(assignSubjectId || 'cls')}`;
      const rec: TeacherAssignmentRecord = {
        id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        teacherId: assignTeacherId,
        classId: assignClassId,
        subjectId: assignSubjectId || undefined,
        academicYearId: curYear.id,
        isClassTeacher,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('teacherAssignments', id, rec as unknown as Record<string, unknown>);
      await refreshData();
      setToast({ msg: 'Teacher assignment saved.', type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Assignment failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Teachers & Assignments"
        subtitle="Manage teacher records and assign class teachers and subject teachers."
        actions={
          <div className="flex items-center gap-2">
            {schools.length > 1 && (
              <select value={currentSchool?.id || ''} onChange={(e) => setActiveSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {canEdit && (
              <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white">
                <Plus className="w-4 h-4" /> Register Teacher
              </button>
            )}
          </div>
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {showForm && (
        <form onSubmit={handleRegisterTeacher} className="bg-white border border-slate-200 p-5 mb-6 grid sm:grid-cols-3 gap-3">
          <input required placeholder="Staff ID (e.g. STF-101)" value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm font-mono" />
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' })} className="border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
          <select value={form.roleType} onChange={(e) => setForm({ ...form, roleType: e.target.value as TeacherRecord['roleType'] })} className="border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="class_teacher">Class Teacher</option>
            <option value="subject_teacher">Subject Teacher</option>
            <option value="headteacher">Headteacher</option>
          </select>
          <input placeholder="Qualification (e.g. B.Ed Basic)" value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
            {saving ? 'Saving...' : 'Save Teacher'}
          </button>
        </form>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <th className="text-left px-4 py-2.5 font-semibold">Staff ID</th>
                <th className="text-left px-4 py-2.5 font-semibold">Full Name</th>
                <th className="text-left px-4 py-2.5 font-semibold">Role</th>
                <th className="text-left px-4 py-2.5 font-semibold">Qualification</th>
                <th className="text-left px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schoolTeachers.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-xs">{t.staffId}</td>
                  <td className="px-4 py-2.5 font-medium text-[#0b1e3d]">
                    <div>{t.fullName}</div>
                    <div className="text-xs text-slate-500">{t.email || t.phone || ''}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs capitalize">{t.roleType.replace('_', ' ')}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{t.qualification || '—'}</td>
                  <td className="px-4 py-2.5"><StatusText status={t.status} /></td>
                </tr>
              ))}
              {schoolTeachers.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">No teachers registered yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-4 space-y-4">
          {canEdit && (
            <form onSubmit={handleAssign} className="bg-white border border-slate-200 p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <UserCheck className="w-4 h-4" /> Assign Class / Subject
              </h3>
              <select required value={assignTeacherId} onChange={(e) => setAssignTeacherId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="">Select Teacher...</option>
                {schoolTeachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </select>
              <select required value={assignClassId} onChange={(e) => setAssignClassId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="">Select Class...</option>
                {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={assignSubjectId} onChange={(e) => setAssignSubjectId(e.target.value)} className="w-full border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="">All Subjects / Homeroom</option>
                {schoolSubjects.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.stage})</option>)}
              </select>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={isClassTeacher} onChange={(e) => setIsClassTeacher(e.target.checked)} />
                Designate as Class Teacher
              </label>
              <button type="submit" disabled={saving} className="w-full py-2 text-xs font-semibold bg-[#0b1e3d] text-white">
                Save Assignment
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Active Assignments ({schoolAssignments.length})
            </div>
            {schoolAssignments.map((a) => (
              <div key={a.id} className="px-4 py-2.5 text-xs">
                <p className="font-semibold text-[#0b1e3d]">
                  {teachers.find((t) => t.id === a.teacherId)?.fullName || a.teacherId}
                </p>
                <p className="text-slate-600">
                  {classes.find((c) => c.id === a.classId)?.name || a.classId}
                  {a.subjectId ? ` · ${subjects.find((s) => s.id === a.subjectId)?.name || a.subjectId}` : ''}
                  {a.isClassTeacher ? ' · Class Teacher' : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
