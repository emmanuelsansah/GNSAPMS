import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, Lock, Save, Send, Unlock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeSetDoc } from '../lib/firestoreService';
import { computeClassStandings, computeWeightedTotal, resolveGrade } from '../lib/academicEngine';
import { exportToExcel } from '../lib/exportUtils';
import { MarkEntryRecord, MarkStatus, RankingMethod, SAMPLE_GRADING_BANDS, SAMPLE_KG_RATINGS } from '../types/gnsapms';

export const MarksEntryPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const {
    schools, years, terms, classes, subjects, students, marks, attendance, assessmentConfigs, refreshData, scopedSchoolId,
  } = useData();

  const canApprove = ['super_admin', 'headteacher'].includes(effectiveRole);
  const canEditMarks = ['super_admin', 'headteacher', 'class_teacher', 'subject_teacher'].includes(effectiveRole);

  const [schoolId, setSchoolId] = useState(scopedSchoolId || schools[0]?.id || '');
  const activeSchool = schools.find((s) => s.id === schoolId) || schools[0];
  const [yearId, setYearId] = useState(years.find((y) => y.isCurrent)?.id || years[0]?.id || '');
  const [termId, setTermId] = useState(terms.find((t) => t.isCurrent)?.id || terms[0]?.id || '');

  const schoolClasses = useMemo(() => classes.filter((c) => c.schoolId === activeSchool?.id), [classes, activeSchool]);
  const [classId, setClassId] = useState('');
  const activeClass = schoolClasses.find((c) => c.id === classId) || schoolClasses[0];

  const classSubjects = useMemo(
    () => subjects.filter((s) => s.schoolId === activeSchool?.id && s.active && (!activeClass || s.stage === activeClass.stage)),
    [subjects, activeSchool, activeClass]
  );
  const [subjectId, setSubjectId] = useState('');
  const activeSubject = classSubjects.find((s) => s.id === subjectId) || classSubjects[0];

  const [rankingMethod, setRankingMethod] = useState<RankingMethod>('competition');
  const [draftScores, setDraftScores] = useState<Record<string, { classScore: string; examScore: string; competencyRating: string; remark: string }>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const config = useMemo(
    () => assessmentConfigs.find((cfg) => cfg.schoolId === activeSchool?.id && cfg.stage === activeClass?.stage),
    [assessmentConfigs, activeSchool, activeClass]
  );
  const classMax = config?.classAssessmentWeight ?? 50;
  const examMax = config?.examWeight ?? 50;
  const bands = config?.gradingBands?.length ? config.gradingBands : SAMPLE_GRADING_BANDS;

  const classStudents = useMemo(
    () => students.filter((st) => st.classId === activeClass?.id && st.status === 'Active'),
    [students, activeClass]
  );

  const activeYearId = yearId || years[0]?.id || '';
  const activeTermId = termId || terms[0]?.id || '';

  const getExistingMark = (studentId: string): MarkEntryRecord | undefined =>
    marks.find(
      (m) =>
        m.studentId === studentId &&
        m.subjectId === activeSubject?.id &&
        m.classId === activeClass?.id &&
        m.termId === activeTermId
    );

  const getCell = (studentId: string) => {
    if (draftScores[studentId]) return draftScores[studentId];
    const ex = getExistingMark(studentId);
    return {
      classScore: ex?.classScore !== undefined ? String(ex.classScore) : '',
      examScore: ex?.examScore !== undefined ? String(ex.examScore) : '',
      competencyRating: ex?.competencyRating || '',
      remark: ex?.remark || '',
    };
  };

  const updateCell = (studentId: string, field: 'classScore' | 'examScore' | 'competencyRating' | 'remark', val: string) => {
    const prev = getCell(studentId);
    setDraftScores((all) => ({ ...all, [studentId]: { ...prev, [field]: val } }));
  };

  const persistBatchStatus = async (targetStatus: MarkStatus, label: string) => {
    if (!profile || !activeSchool || !activeClass || !activeSubject || !activeYearId || !activeTermId) {
      setToast({ msg: 'Select school, academic year, term, class, and subject first.', type: 'error' });
      return;
    }
    setSaving(true);
    try {
      const ts = new Date().toISOString();
      for (const stu of classStudents) {
        const ex = getExistingMark(stu.id);
        if (ex?.status === 'locked' && !canApprove) {
          continue;
        }
        const cell = getCell(stu.id);
        const isKG = activeSubject.assessmentMethod === 'competency';
        const cNum = cell.classScore === '' ? 0 : Number(cell.classScore);
        const eNum = cell.examScore === '' ? 0 : Number(cell.examScore);

        if (!isKG) {
          if (Number.isNaN(cNum) || cNum < 0 || cNum > classMax) {
            throw new Error(`Invalid class score for ${stu.fullName}. Must be between 0 and ${classMax}.`);
          }
          if (Number.isNaN(eNum) || eNum < 0 || eNum > examMax) {
            throw new Error(`Invalid exam score for ${stu.fullName}. Must be between 0 and ${examMax}.`);
          }
        }

        const total = isKG ? 0 : computeWeightedTotal(cNum, eNum, classMax, examMax);
        const graded = resolveGrade(total, bands);
        const id = ex?.id || `mk-${stu.id}-${activeSubject.id}-${activeTermId}`.replace(/[^a-zA-Z0-9_-]/g, '');

        const record: MarkEntryRecord = {
          id,
          schoolId: activeSchool.id,
          regionId: activeSchool.regionId,
          districtId: activeSchool.districtId,
          academicYearId: activeYearId,
          termId: activeTermId,
          classId: activeClass.id,
          subjectId: activeSubject.id,
          studentId: stu.id,
          classScore: isKG ? 0 : cNum,
          examScore: isKG ? 0 : eNum,
          totalScore: isKG ? 0 : total,
          grade: isKG ? cell.competencyRating : graded.grade,
          remark: cell.remark.trim() || (isKG ? cell.competencyRating : graded.remark),
          competencyRating: isKG ? cell.competencyRating : undefined,
          status: targetStatus,
          enteredBy: ex?.enteredBy || profile.uid,
          approvedBy: targetStatus === 'approved' || targetStatus === 'locked' ? profile.uid : ex?.approvedBy,
          isDemo: ex?.isDemo || false,
          createdAt: ex?.createdAt || ts,
          updatedAt: ts,
        };
        await safeSetDoc('marks', id, record as unknown as Record<string, unknown>);
      }

      await logAudit({
        actorRole: effectiveRole,
        action: `MARKS_${targetStatus.toUpperCase()}`,
        entityType: 'marks',
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        summary: `${label} marks for ${activeClass.name} — ${activeSubject.name} (${classStudents.length} students).`,
      });
      setDraftScores({});
      await refreshData();
      setToast({ msg: `${label} successfully for ${classStudents.length} students.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Unable to save marks.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const standings = useMemo(() => {
    if (!activeClass) return [];
    const clsMarks = marks.filter((m) => m.classId === activeClass.id && m.termId === activeTermId);
    const clsAtt = attendance.filter((a) => a.classId === activeClass.id && a.termId === activeTermId);
    return computeClassStandings({
      students: classStudents,
      subjects: classSubjects,
      marks: clsMarks,
      attendance: clsAtt,
      rankingMethod,
      gradingBands: bands,
      passMark: config?.passMark ?? 50,
    });
  }, [activeClass, activeTermId, classStudents, classSubjects, marks, attendance, rankingMethod, bands, config]);

  const handleExportMarks = () => {
    exportToExcel(
      `Marks_${activeClass?.name || 'Class'}_${activeSubject?.code || 'Subject'}.xlsx`,
      'Marks',
      classStudents.map((st) => {
        const c = getCell(st.id);
        const ex = getExistingMark(st.id);
        return {
          AdmissionNumber: st.admissionNumber,
          StudentName: st.fullName,
          ClassScore: c.classScore,
          ExamScore: c.examScore,
          Total: ex?.totalScore ?? '',
          Grade: ex?.grade ?? '',
          Status: ex?.status ?? 'draft',
        };
      })
    );
  };

  return (
    <div>
      <PageHeader
        title="Digital Marks Entry & Ranking"
        subtitle={`Validated spreadsheet entry · Weighting: Class ${classMax}% + Exam ${examMax}% = 100% (Configurable sample setting).`}
        actions={
          <button onClick={handleExportMarks} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
            <Download className="w-3.5 h-3.5" /> Export Excel
          </button>
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {/* Context Selector Bar */}
      <div className="bg-white border border-slate-200 p-4 mb-5 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <select value={activeSchool?.id || ''} onChange={(e) => setSchoolId(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs bg-white">
          {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={activeYearId} onChange={(e) => setYearId(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs bg-white">
          {years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select>
        <select value={activeTermId} onChange={(e) => setTermId(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs bg-white">
          {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={activeClass?.id || ''} onChange={(e) => setClassId(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs bg-white">
          {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={activeSubject?.id || ''} onChange={(e) => setSubjectId(e.target.value)} className="border border-slate-300 px-2.5 py-2 text-xs bg-white">
          {classSubjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {/* Spreadsheet Marks Table */}
      <div className="bg-white border border-slate-200 overflow-x-auto mb-5">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#0b1e3d] text-white text-xs">
              <th className="text-left px-3 py-2.5 font-semibold">Admission No.</th>
              <th className="text-left px-3 py-2.5 font-semibold">Student Name</th>
              {activeSubject?.assessmentMethod === 'competency' ? (
                <th className="text-left px-3 py-2.5 font-semibold">Competency Rating (KG)</th>
              ) : (
                <>
                  <th className="text-right px-3 py-2.5 font-semibold w-28">Class (/{classMax})</th>
                  <th className="text-right px-3 py-2.5 font-semibold w-28">Exam (/{examMax})</th>
                  <th className="text-right px-3 py-2.5 font-semibold w-24">Total (100)</th>
                </>
              )}
              <th className="text-center px-3 py-2.5 font-semibold w-24">Grade</th>
              <th className="text-left px-3 py-2.5 font-semibold">Teacher Remark</th>
              <th className="text-left px-3 py-2.5 font-semibold w-28">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {classStudents.map((stu) => {
              const ex = getExistingMark(stu.id);
              const cell = getCell(stu.id);
              const isLocked = ex?.status === 'locked' && !canApprove;
              const isKG = activeSubject?.assessmentMethod === 'competency';
              const cVal = Number(cell.classScore) || 0;
              const eVal = Number(cell.examScore) || 0;
              const total = computeWeightedTotal(cVal, eVal, classMax, examMax);
              const graded = resolveGrade(total, bands);

              return (
                <tr key={stu.id} className="hover:bg-slate-50">
                  <td className="px-3 py-2 font-mono text-xs">{stu.admissionNumber}</td>
                  <td className="px-3 py-2 font-medium text-[#0b1e3d]">{stu.fullName}</td>
                  {isKG ? (
                    <td className="px-3 py-2">
                      <select
                        disabled={isLocked || !canEditMarks}
                        value={cell.competencyRating}
                        onChange={(e) => updateCell(stu.id, 'competencyRating', e.target.value)}
                        className="w-full border border-slate-300 px-2 py-1 text-xs bg-white"
                      >
                        <option value="">Select rating...</option>
                        {SAMPLE_KG_RATINGS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                  ) : (
                    <>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={classMax}
                          step="0.5"
                          disabled={isLocked || !canEditMarks}
                          value={cell.classScore}
                          onChange={(e) => updateCell(stu.id, 'classScore', e.target.value)}
                          className="w-20 border border-slate-300 px-2 py-1 text-right text-xs font-mono tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <input
                          type="number"
                          min={0}
                          max={examMax}
                          step="0.5"
                          disabled={isLocked || !canEditMarks}
                          value={cell.examScore}
                          onChange={(e) => updateCell(stu.id, 'examScore', e.target.value)}
                          className="w-20 border border-slate-300 px-2 py-1 text-right text-xs font-mono tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-xs tabular-nums">
                        {cell.classScore !== '' || cell.examScore !== '' ? total.toFixed(1) : '—'}
                      </td>
                    </>
                  )}
                  <td className="px-3 py-2 text-center text-xs font-semibold">
                    {isKG ? (cell.competencyRating ? 'KG' : '—') : (cell.classScore !== '' || cell.examScore !== '' ? graded.grade : '—')}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      disabled={isLocked || !canEditMarks}
                      value={cell.remark}
                      placeholder={isKG ? 'Observation note...' : graded.remark.slice(0, 32)}
                      onChange={(e) => updateCell(stu.id, 'remark', e.target.value)}
                      className="w-full border border-slate-200 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="px-3 py-2"><StatusText status={ex?.status || 'draft'} /></td>
                </tr>
              );
            })}
            {classStudents.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">No active students enrolled in this class.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Workflow Actions */}
      {canEditMarks && classStudents.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-8">
          <button disabled={saving} onClick={() => persistBatchStatus('draft', 'Saved Draft')} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:border-[#0b1e3d]">
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button disabled={saving} onClick={() => persistBatchStatus('submitted', 'Submitted')} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#d4a000] text-[#0b1e3d] hover:bg-[#b88b00]">
            <Send className="w-3.5 h-3.5" /> Submit for Approval
          </button>
          {canApprove && (
            <>
              <button disabled={saving} onClick={() => persistBatchStatus('approved', 'Approved')} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white hover:bg-[#005230]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Marks
              </button>
              <button disabled={saving} onClick={() => persistBatchStatus('locked', 'Locked')} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#0b1e3d] text-white hover:bg-[#152e59]">
                <Lock className="w-3.5 h-3.5" /> Lock Marks
              </button>
              <button disabled={saving} onClick={() => persistBatchStatus('under_review', 'Reopened for Review')} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#ce1126] text-[#ce1126] bg-white">
                <Unlock className="w-3.5 h-3.5" /> Reopen Locked
              </button>
            </>
          )}
        </div>
      )}

      {/* Automatic Class Ranking Preview */}
      <div className="bg-white border border-slate-200">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#0b1e3d]">Automatic Class Ranking &amp; Standing ({activeClass?.name || 'Class'})</h2>
            <p className="text-xs text-slate-500">Incomplete students are excluded from final ranking until required assessments are recorded.</p>
          </div>
          <select value={rankingMethod} onChange={(e) => setRankingMethod(e.target.value as RankingMethod)} className="border border-slate-300 px-3 py-1.5 text-xs bg-white">
            <option value="competition">Competition Ranking (1st, 1st, 3rd)</option>
            <option value="dense">Dense Ranking (1st, 1st, 2nd)</option>
            <option value="sequential">Sequential Ranking (1st, 2nd, 3rd)</option>
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-center px-3 py-2.5 font-semibold w-24">Position</th>
                <th className="text-left px-3 py-2.5 font-semibold">Student</th>
                <th className="text-right px-3 py-2.5 font-semibold">Total Marks</th>
                <th className="text-right px-3 py-2.5 font-semibold">Average (%)</th>
                <th className="text-right px-3 py-2.5 font-semibold">Passed</th>
                <th className="text-right px-3 py-2.5 font-semibold">Needs Support</th>
                <th className="text-left px-3 py-2.5 font-semibold">Overall Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {standings.map((st) => (
                <tr key={st.studentId}>
                  <td className="px-3 py-2.5 text-center font-mono font-bold text-[#0b1e3d]">{st.overallPosition}</td>
                  <td className="px-3 py-2.5 font-medium text-[#0b1e3d]">{st.studentName}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">{st.totalMarks} / {st.maxMarks}</td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">{st.averageScore}%</td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#006b3f]">{st.subjectsPassed}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#ce1126]">{st.subjectsNeedingImprovement}</td>
                  <td className="px-3 py-2.5 text-slate-600">{st.overallRemark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
