import React, { useMemo, useState } from 'react';
import { BookOpen, Layers, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import {
  DEFAULT_CLASS_LEVELS,
  DEFAULT_SUBJECT_TEMPLATES,
  EducationalStage,
  SchoolClassRecord,
  SubjectRecord,
} from '../types/gnsapms';

export const ClassesSubjectsPage: React.FC = () => {
  const { effectiveRole } = useAuth();
  const { schools, years, classes, subjects, refreshData, scopedSchoolId } = useData();
  const canEdit = ['super_admin', 'headteacher'].includes(effectiveRole);

  const [activeSchoolId, setActiveSchoolId] = useState(scopedSchoolId || '');
  const currentSchool = useMemo(
    () => schools.find((s) => s.id === (activeSchoolId || scopedSchoolId)) || schools[0],
    [schools, activeSchoolId, scopedSchoolId]
  );

  const [level, setLevel] = useState('Primary 4');
  const [stream, setStream] = useState('A');
  const [capacity, setCapacity] = useState(40);

  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subStage, setSubStage] = useState<EducationalStage>('Primary');
  const [subMethod, setSubMethod] = useState<SubjectRecord['assessmentMethod']>('numeric');

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const schoolClasses = useMemo(
    () => classes.filter((c) => c.schoolId === currentSchool?.id),
    [classes, currentSchool]
  );

  const schoolSubjects = useMemo(
    () => subjects.filter((s) => s.schoolId === currentSchool?.id),
    [subjects, currentSchool]
  );

  const currentYear = years.find((y) => y.isCurrent) || years[0];

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSchool || !currentYear) {
      setToast({ msg: 'Select a school and ensure an academic year exists.', type: 'error' });
      return;
    }
    const levelObj = DEFAULT_CLASS_LEVELS.find((l) => l.level === level) || { level, stage: 'Primary' as EducationalStage };
    const fullName = stream.trim() ? `${level}${stream.trim().toUpperCase()}` : level;
    const id = `cls-${sanitizeId(currentSchool.id)}-${sanitizeId(fullName)}`;
    setSaving(true);
    try {
      const rec: SchoolClassRecord = {
        id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        name: fullName,
        level: levelObj.level,
        stream: stream.trim().toUpperCase(),
        stage: levelObj.stage,
        academicYearId: currentYear.id,
        capacity,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('classes', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'CLASS_CREATED',
        entityType: 'class',
        entityId: id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        summary: `Created class ${fullName} (${levelObj.stage}) in ${currentSchool.name}.`,
      });
      await refreshData();
      setToast({ msg: `Class "${fullName}" created.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to create class.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSchool || !subCode.trim() || !subName.trim()) return;
    setSaving(true);
    try {
      const code = subCode.trim().toUpperCase();
      const id = `sub-${sanitizeId(currentSchool.id)}-${sanitizeId(subStage)}-${sanitizeId(code)}`;
      const rec: SubjectRecord = {
        id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        code,
        name: subName.trim(),
        stage: subStage,
        assessmentMethod: subMethod,
        active: true,
        isCore: true,
        createdAt: new Date().toISOString(),
      };
      await safeSetDoc('subjects', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'SUBJECT_CREATED',
        entityType: 'subject',
        entityId: id,
        schoolId: currentSchool.id,
        regionId: currentSchool.regionId,
        districtId: currentSchool.districtId,
        summary: `Added subject ${rec.name} (${rec.code}) for ${rec.stage}.`,
      });
      setSubCode('');
      setSubName('');
      await refreshData();
      setToast({ msg: `Subject "${rec.name}" added.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to add subject.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleLoadTemplateSubjects = async (stage: EducationalStage) => {
    if (!currentSchool) return;
    setSaving(true);
    try {
      const templates = DEFAULT_SUBJECT_TEMPLATES[stage];
      const ts = new Date().toISOString();
      await Promise.all(
        templates.map((tpl) => {
          const id = `sub-${sanitizeId(currentSchool.id)}-${sanitizeId(stage)}-${sanitizeId(tpl.code)}`;
          const rec: SubjectRecord = {
            id,
            schoolId: currentSchool.id,
            regionId: currentSchool.regionId,
            districtId: currentSchool.districtId,
            code: tpl.code,
            name: tpl.name,
            stage,
            assessmentMethod: tpl.method,
            active: true,
            isCore: tpl.isCore,
            createdAt: ts,
          };
          return safeSetDoc('subjects', id, rec as unknown as Record<string, unknown>);
        })
      );
      await refreshData();
      setToast({ msg: `Loaded editable ${stage} sample subject list (${templates.length} subjects).`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Template load failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggleSubjectActive = async (sub: SubjectRecord) => {
    await safeSetDoc('subjects', sub.id, { ...sub, active: !sub.active, updatedAt: new Date().toISOString() });
    await refreshData();
  };

  return (
    <div>
      <PageHeader
        title="Classes & Curriculum Subjects"
        subtitle="Manage KG1–JHS 3 class streams and editable school subjects aligned with NaCCA/GES curriculum guidelines."
        actions={
          schools.length > 1 ? (
            <select
              value={currentSchool?.id || ''}
              onChange={(e) => setActiveSchoolId(e.target.value)}
              className="border border-slate-300 px-3 py-2 text-xs bg-white font-medium"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          ) : undefined
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Classes */}
        <div className="space-y-4">
          {canEdit && (
            <form onSubmit={handleCreateClass} className="bg-white border border-slate-200 p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                <Layers className="w-4 h-4" /> Create Class / Stream
              </h2>
              <div className="grid grid-cols-3 gap-3">
                <select value={level} onChange={(e) => setLevel(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-sm bg-white">
                  {DEFAULT_CLASS_LEVELS.map((l) => (
                    <option key={l.level} value={l.level}>{l.level} ({l.stage})</option>
                  ))}
                </select>
                <input value={stream} onChange={(e) => setStream(e.target.value)} placeholder="Stream (A/B)" className="border border-slate-300 px-3 py-2 text-sm" />
                <input type="number" min={1} max={200} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} placeholder="Cap." className="border border-slate-300 px-3 py-2 text-sm font-mono" />
              </div>
              <button type="submit" disabled={saving || !currentSchool} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white disabled:opacity-50">
                <Plus className="w-3.5 h-3.5" /> Add Class
              </button>
            </form>
          )}

          <div className="bg-white border border-slate-200">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Classes in {currentSchool?.name || 'School'} ({schoolClasses.length})
            </div>
            <div className="divide-y divide-slate-100">
              {schoolClasses.map((c) => (
                <div key={c.id} className="px-4 py-3 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold text-[#0b1e3d]">{c.name}</p>
                    <p className="text-xs text-slate-500">{c.stage} · {c.level} {c.stream ? `· Stream ${c.stream}` : ''}</p>
                  </div>
                  <span className="text-xs font-mono text-slate-600 tabular-nums">Cap. {c.capacity || 40}</span>
                </div>
              ))}
              {schoolClasses.length === 0 && (
                <p className="px-4 py-8 text-center text-sm text-slate-500">No classes created yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Subjects */}
        <div className="space-y-4">
          {canEdit && (
            <div className="bg-white border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0b1e3d] flex items-center gap-2">
                  <BookOpen className="w-4 h-4" /> Add Configurable Subject
                </h2>
                <div className="flex gap-1.5">
                  {(['KG', 'Primary', 'JHS'] as EducationalStage[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={saving || !currentSchool}
                      onClick={() => handleLoadTemplateSubjects(st)}
                      className="text-[11px] font-medium px-2 py-1 border border-slate-300 hover:border-[#006b3f] text-slate-700"
                    >
                      + {st} Sample
                    </button>
                  ))}
                </div>
              </div>
              <form onSubmit={handleAddSubject} className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input required placeholder="Code" value={subCode} onChange={(e) => setSubCode(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs font-mono" />
                <input required placeholder="Subject Name" value={subName} onChange={(e) => setSubName(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs sm:col-span-2" />
                <select value={subStage} onChange={(e) => setSubStage(e.target.value as EducationalStage)} className="border border-slate-300 px-2 py-2 text-xs bg-white">
                  <option value="KG">KG</option>
                  <option value="Primary">Primary</option>
                  <option value="JHS">JHS</option>
                </select>
                <select value={subMethod} onChange={(e) => setSubMethod(e.target.value as SubjectRecord['assessmentMethod'])} className="border border-slate-300 px-2 py-2 text-xs bg-white sm:col-span-2">
                  <option value="numeric">Numeric (CA + Exam)</option>
                  <option value="competency">Competency / Observation (KG)</option>
                  <option value="practical">Practical Assessment</option>
                  <option value="oral">Oral Assessment</option>
                </select>
                <button type="submit" disabled={saving || !currentSchool} className="sm:col-span-2 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white disabled:opacity-50">
                  Add Subject
                </button>
              </form>
            </div>
          )}

          <div className="bg-white border border-slate-200 overflow-x-auto">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Configured Subjects ({schoolSubjects.length})
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="text-left px-3 py-2">Code</th>
                  <th className="text-left px-3 py-2">Subject</th>
                  <th className="text-left px-3 py-2">Stage</th>
                  <th className="text-left px-3 py-2">Method</th>
                  {canEdit && <th className="text-right px-3 py-2">State</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schoolSubjects.map((sub) => (
                  <tr key={sub.id} className={sub.active ? '' : 'opacity-50'}>
                    <td className="px-3 py-2 font-mono">{sub.code}</td>
                    <td className="px-3 py-2 font-medium text-[#0b1e3d]">{sub.name}</td>
                    <td className="px-3 py-2">{sub.stage}</td>
                    <td className="px-3 py-2 capitalize">{sub.assessmentMethod}</td>
                    {canEdit && (
                      <td className="px-3 py-2 text-right">
                        <button
                          onClick={() => toggleSubjectActive(sub)}
                          className={`font-semibold hover:underline ${sub.active ? 'text-[#006b3f]' : 'text-slate-500'}`}
                        >
                          {sub.active ? 'Active' : 'Inactive'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {schoolSubjects.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No subjects configured yet. Use sample buttons or add manually.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
