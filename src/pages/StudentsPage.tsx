import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Search, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import { exportToExcel, parseExcelFile } from '../lib/exportUtils';
import { StudentRecord } from '../types/gnsapms';

export const StudentsPage: React.FC = () => {
  const { effectiveRole } = useAuth();
  const { schools, classes, years, students, refreshData, scopedSchoolId } = useData();
  const canEdit = ['super_admin', 'headteacher'].includes(effectiveRole);

  const [activeSchoolId, setActiveSchoolId] = useState(scopedSchoolId || '');
  const currentSchool = useMemo(
    () => schools.find((s) => s.id === (activeSchoolId || scopedSchoolId)) || schools[0],
    [schools, activeSchoolId, scopedSchoolId]
  );

  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    admissionNumber: '',
    fullName: '',
    gender: 'Female' as 'Male' | 'Female',
    dateOfBirth: '',
    classId: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    emergencyContact: '',
    admissionDate: new Date().toISOString().slice(0, 10),
    photoUrl: '',
    conduct: '',
    talentInterests: '',
  });

  const schoolClasses = useMemo(
    () => classes.filter((c) => !currentSchool || c.schoolId === currentSchool.id),
    [classes, currentSchool]
  );

  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      if (currentSchool && st.schoolId !== currentSchool.id && ['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director'].includes(effectiveRole) && activeSchoolId) {
        return false;
      }
      if (classFilter && st.classId !== classFilter) return false;
      if (!q) return true;
      return st.fullName.toLowerCase().includes(q) || st.admissionNumber.toLowerCase().includes(q);
    });
  }, [students, search, classFilter, currentSchool, effectiveRole, activeSchoolId]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const curYear = years.find((y) => y.isCurrent) || years[0];
    if (!currentSchool || !curYear) {
      setToast({ msg: 'Select a school and ensure an academic year exists.', type: 'error' });
      return;
    }
    const adm = form.admissionNumber.trim().toUpperCase();
    if (students.some((s) => s.schoolId === currentSchool.id && s.admissionNumber.toUpperCase() === adm)) {
      setToast({ msg: `Duplicate admission number "${adm}" already exists in this school.`, type: 'error' });
      return;
    }
    setSaving(true);
    try {
      const id = `stu-${sanitizeId(currentSchool.id)}-${sanitizeId(adm)}`;
      const ts = new Date().toISOString();
      const rec: StudentRecord = {
        id,
        admissionNumber: adm,
        fullName: form.fullName.trim(),
        gender: form.gender,
        dateOfBirth: form.dateOfBirth,
        photoUrl: form.photoUrl.trim(),
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        schoolId: currentSchool.id,
        classId: form.classId,
        academicYearId: curYear.id,
        guardianName: form.guardianName.trim(),
        guardianPhone: form.guardianPhone.trim(),
        guardianEmail: form.guardianEmail.trim(),
        emergencyContact: form.emergencyContact.trim(),
        admissionDate: form.admissionDate,
        status: 'Active',
        conduct: form.conduct.trim(),
        talentInterests: form.talentInterests.trim(),
        isDemo: false,
        createdAt: ts,
        updatedAt: ts,
      };
      await safeSetDoc('students', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'STUDENT_REGISTERED',
        entityType: 'student',
        entityId: id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        summary: `Registered student ${rec.fullName} (${rec.admissionNumber}).`,
      });
      setShowForm(false);
      setForm({
        admissionNumber: '', fullName: '', gender: 'Female', dateOfBirth: '', classId: '',
        guardianName: '', guardianPhone: '', guardianEmail: '', emergencyContact: '',
        admissionDate: new Date().toISOString().slice(0, 10), photoUrl: '', conduct: '', talentInterests: '',
      });
      await refreshData();
      setToast({ msg: `Student "${rec.fullName}" registered successfully.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Student registration failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const curYear = years.find((y) => y.isCurrent) || years[0];
    if (!file || !currentSchool || !curYear) return;
    setSaving(true);
    try {
      const rows = await parseExcelFile(file);
      let imported = 0;
      const ts = new Date().toISOString();
      for (const row of rows) {
        const adm = String(row.AdmissionNumber || row.admissionNumber || '').trim().toUpperCase();
        const name = String(row.FullName || row.fullName || '').trim();
        const clsName = String(row.ClassName || row.className || '').trim().toLowerCase();
        if (!adm || !name) continue;
        const matchedClass = schoolClasses.find((c) => c.name.toLowerCase() === clsName) || schoolClasses[0];
        if (!matchedClass) continue;
        const id = `stu-${sanitizeId(currentSchool.id)}-${sanitizeId(adm)}`;
        const rec: StudentRecord = {
          id,
          admissionNumber: adm,
          fullName: name,
          gender: String(row.Gender || 'Female').toLowerCase() === 'male' ? 'Male' : 'Female',
          dateOfBirth: String(row.DateOfBirth || ''),
          regionId: currentSchool.regionId,
          districtId: currentSchool.districtId,
          schoolId: currentSchool.id,
          classId: matchedClass.id,
          academicYearId: curYear.id,
          guardianName: String(row.GuardianName || ''),
          guardianPhone: String(row.GuardianPhone || ''),
          status: 'Active',
          createdAt: ts,
          updatedAt: ts,
        };
        await safeSetDoc('students', id, rec as unknown as Record<string, unknown>);
        imported += 1;
      }
      await refreshData();
      setToast({ msg: `Imported ${imported} students from Excel file.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Excel import failed.', type: 'error' });
    } finally {
      setSaving(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    exportToExcel('GNSAPMS_Student_Import_Template.xlsx', 'Students', [
      {
        AdmissionNumber: 'SCH-2026-101',
        FullName: 'Kwame Mensah',
        Gender: 'Male',
        DateOfBirth: '2016-05-12',
        ClassName: schoolClasses[0]?.name || 'Primary 4A',
        GuardianName: 'Mr. Yaw Mensah',
        GuardianPhone: '+233 24 000 0000',
      },
    ]);
  };

  const handleStatusUpdate = async (stu: StudentRecord, nextStatus: StudentRecord['status']) => {
    await safeSetDoc('students', stu.id, { ...stu, status: nextStatus, updatedAt: new Date().toISOString() });
    await logAudit({
      actorRole: effectiveRole,
      action: 'STUDENT_STATUS_CHANGED',
      entityType: 'student',
      entityId: stu.id,
      schoolId: stu.schoolId,
      regionId: stu.regionId,
      districtId: stu.districtId,
      summary: `Changed status of ${stu.fullName} to ${nextStatus}.`,
    });
    await refreshData();
  };

  return (
    <div>
      <PageHeader
        title="Student Information Management"
        subtitle="Permanent student records, individual and Excel bulk registration, transfers, and status history."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {schools.length > 1 && (
              <select value={activeSchoolId} onChange={(e) => setActiveSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
                <option value="">All Accessible Schools</option>
                {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            <button onClick={handleDownloadTemplate} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
              <Download className="w-3.5 h-3.5" /> Excel Template
            </button>
            {canEdit && (
              <>
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleBulkImport} className="hidden" />
                <button onClick={() => fileRef.current?.click()} disabled={saving} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
                  <Upload className="w-3.5 h-3.5" /> Import Excel
                </button>
                <button onClick={() => setShowForm((v) => !v)} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white">
                  <Plus className="w-4 h-4" /> Register Student
                </button>
              </>
            )}
          </div>
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {showForm && (
        <form onSubmit={handleRegister} className="bg-white border border-slate-200 p-5 mb-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input required placeholder="Admission Number *" value={form.admissionNumber} onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm font-mono" />
          <input required placeholder="Full Name *" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'Male' | 'Female' })} className="border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="Female">Female</option>
            <option value="Male">Male</option>
          </select>
          <input type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <select required value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="">Select Class *</option>
            {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input placeholder="Parent / Guardian Name" value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Guardian Phone" value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Emergency Contact" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Talent & Interests" value={form.talentInterests} onChange={(e) => setForm({ ...form, talentInterests: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm" />
          <input placeholder="Conduct Note" value={form.conduct} onChange={(e) => setForm({ ...form, conduct: e.target.value })} className="border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
          <div className="sm:col-span-3 flex gap-2 pt-2">
            <button type="submit" disabled={saving} className="px-5 py-2 text-xs font-semibold bg-[#0b1e3d] text-white">Save Student</button>
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-xs border border-slate-300 bg-white">Cancel</button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 p-4 mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by pupil name or admission number..."
            className="w-full border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="border border-slate-300 px-3 py-2 text-sm bg-white">
          <option value="">All Classes</option>
          {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">Admission No.</th>
              <th className="text-left px-4 py-2.5 font-semibold">Full Name</th>
              <th className="text-left px-4 py-2.5 font-semibold">Class</th>
              <th className="text-left px-4 py-2.5 font-semibold">Gender</th>
              <th className="text-left px-4 py-2.5 font-semibold">Guardian</th>
              <th className="text-left px-4 py-2.5 font-semibold">Status</th>
              {canEdit && <th className="text-right px-4 py-2.5 font-semibold">Update</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleStudents.map((st) => (
              <tr key={st.id} className="hover:bg-slate-50">
                <td className="px-4 py-2.5 font-mono text-xs">{st.admissionNumber}</td>
                <td className="px-4 py-2.5 font-medium text-[#0b1e3d]">{st.fullName}</td>
                <td className="px-4 py-2.5 text-xs">{classes.find((c) => c.id === st.classId)?.name || st.classId}</td>
                <td className="px-4 py-2.5 text-xs">{st.gender}</td>
                <td className="px-4 py-2.5 text-xs text-slate-600">
                  {st.guardianName || '—'} {st.guardianPhone ? `· ${st.guardianPhone}` : ''}
                </td>
                <td className="px-4 py-2.5"><StatusText status={st.status} /></td>
                {canEdit && (
                  <td className="px-4 py-2.5 text-right">
                    <select
                      value={st.status}
                      onChange={(e) => handleStatusUpdate(st, e.target.value as StudentRecord['status'])}
                      className="border border-slate-300 px-2 py-1 text-xs bg-white"
                    >
                      <option value="Active">Active</option>
                      <option value="Transferred">Transferred</option>
                      <option value="Withdrawn">Withdrawn</option>
                      <option value="Graduated">Graduated</option>
                    </select>
                  </td>
                )}
              </tr>
            ))}
            {visibleStudents.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">No student records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
