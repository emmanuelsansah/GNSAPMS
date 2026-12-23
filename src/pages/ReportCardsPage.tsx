import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileText, Printer, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { ReportCardA4 } from '../components/ReportCardA4';
import {
  computeClassStandings,
  computeSimpleChecksum,
  generateReportRefCode,
  maskStudentInitials,
} from '../lib/academicEngine';
import { downloadCombinedClassPDF, downloadReportCardPDF } from '../lib/exportUtils';
import { createNotification, logAudit, safeSetDoc } from '../lib/firestoreService';
import { ReportCardRecord, ReportVerificationRecord, SAMPLE_GRADING_BANDS } from '../types/gnsapms';

export const ReportCardsPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const {
    schools, years, terms, classes, subjects, students, marks, attendance, reportCards, assessmentConfigs, refreshData, scopedSchoolId,
  } = useData();

  const canGenerate = ['super_admin', 'headteacher', 'class_teacher'].includes(effectiveRole);
  const canPublish = ['super_admin', 'headteacher'].includes(effectiveRole);

  const [schoolId, setSchoolId] = useState(scopedSchoolId || schools[0]?.id || '');
  const activeSchool = schools.find((s) => s.id === schoolId) || schools[0];
  const schoolClasses = useMemo(() => classes.filter((c) => c.schoolId === activeSchool?.id), [classes, activeSchool]);
  const [classId, setClassId] = useState('');
  const activeClass = schoolClasses.find((c) => c.id === classId) || schoolClasses[0];
  const [termId, setTermId] = useState(terms.find((t) => t.isCurrent)?.id || terms[0]?.id || '');
  const activeTerm = terms.find((t) => t.id === termId) || terms[0];
  const activeYear = years.find((y) => y.id === activeTerm?.academicYearId) || years.find((y) => y.isCurrent) || years[0];

  const [selectedReportId, setSelectedReportId] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const classReports = useMemo(
    () =>
      reportCards.filter(
        (r) =>
          (!activeClass || r.classId === activeClass.id) &&
          (!activeTerm || r.termId === activeTerm.id)
      ),
    [reportCards, activeClass, activeTerm]
  );

  const selectedReport = classReports.find((r) => r.id === selectedReportId) || classReports[0];

  const handleGenerateClassReports = async () => {
    if (!profile || !activeSchool || !activeClass || !activeTerm || !activeYear) {
      setToast({ msg: 'Select school, class, and term before generating report cards.', type: 'error' });
      return;
    }
    const clsStudents = students.filter((s) => s.classId === activeClass.id && s.status === 'Active');
    const clsSubjects = subjects.filter((s) => s.schoolId === activeSchool.id && s.stage === activeClass.stage && s.active);
    const clsMarks = marks.filter((m) => m.classId === activeClass.id && m.termId === activeTerm.id);
    const clsAtt = attendance.filter((a) => a.classId === activeClass.id && a.termId === activeTerm.id);
    const config = assessmentConfigs.find((c) => c.schoolId === activeSchool.id && c.stage === activeClass.stage);

    const standings = computeClassStandings({
      students: clsStudents,
      subjects: clsSubjects,
      marks: clsMarks,
      attendance: clsAtt,
      rankingMethod: config?.rankingMethod || 'competition',
      gradingBands: config?.gradingBands?.length ? config.gradingBands : SAMPLE_GRADING_BANDS,
      passMark: config?.passMark ?? 50,
    });

    setBusy(true);
    try {
      const ts = new Date().toISOString();
      for (const stnd of standings) {
        const stu = clsStudents.find((s) => s.id === stnd.studentId)!;
        const existing = reportCards.find((r) => r.studentId === stu.id && r.termId === activeTerm.id);
        const refCode = existing?.refCode || generateReportRefCode(activeSchool.schoolCode, stu.id, activeTerm.number);
        const id = existing?.id || `rc-${stu.id}-${activeTerm.id}`.replace(/[^a-zA-Z0-9_-]/g, '');

        const record: ReportCardRecord = {
          id,
          refCode,
          schoolId: activeSchool.id,
          regionId: activeSchool.regionId,
          districtId: activeSchool.districtId,
          academicYearId: activeYear.id,
          termId: activeTerm.id,
          classId: activeClass.id,
          studentId: stu.id,
          studentName: stu.fullName,
          admissionNumber: stu.admissionNumber,
          className: activeClass.name,
          schoolName: activeSchool.name,
          schoolAddress: activeSchool.address || activeSchool.town,
          schoolContact: [activeSchool.phone, activeSchool.email].filter(Boolean).join(' · '),
          academicYearLabel: activeYear.label,
          termName: activeTerm.name,
          educationalLevel: activeClass.stage,
          nextTermDate: activeTerm.reopeningDate || 'To be announced',
          position: stnd.overallPosition,
          classSize: standings.length,
          rankingMethod: config?.rankingMethod || 'competition',
          totalMarks: stnd.totalMarks,
          maxMarks: stnd.maxMarks,
          averageScore: stnd.averageScore,
          subjectsPassed: stnd.subjectsPassed,
          subjectsNeedingImprovement: stnd.subjectsNeedingImprovement,
          attendanceTotalDays: stnd.attendanceTotalDays,
          attendancePresent: stnd.attendancePresent,
          attendanceAbsent: stnd.attendanceAbsent,
          attendancePercentage: stnd.attendancePercentage,
          promotedTo: existing?.promotedTo || 'Pending Term 3 review',
          talentInterests: stu.talentInterests || '',
          conduct: stu.conduct || '',
          classTeacherRemark: stnd.overallRemark,
          headteacherRemark: existing?.headteacherRemark || 'Keep striving for steady improvement.',
          overallRemark: stnd.overallRemark,
          rows: stnd.rows,
          status: existing?.status === 'published' && canPublish ? 'published' : 'draft',
          version: (existing?.version || 0) + 1,
          linkedParentUid: stu.linkedParentUid || '',
          studentUid: stu.studentUid || '',
          issuedBy: profile.uid,
          approvedBy: existing?.approvedBy,
          createdAt: existing?.createdAt || ts,
          updatedAt: ts,
        };
        await safeSetDoc('reportCards', id, record as unknown as Record<string, unknown>);
      }
      await logAudit({
        actorRole: effectiveRole,
        action: 'REPORT_CARDS_GENERATED',
        entityType: 'reportCard',
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        summary: `Generated ${standings.length} report cards for ${activeClass.name} (${activeTerm.name}).`,
      });
      await refreshData();
      setToast({ msg: `Generated ${standings.length} draft report cards for ${activeClass.name}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Report generation failed.', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishClass = async () => {
    if (!profile || !activeSchool || classReports.length === 0) return;
    setBusy(true);
    try {
      const ts = new Date().toISOString();
      for (const rc of classReports) {
        const updated: ReportCardRecord = { ...rc, status: 'published', approvedBy: profile.uid, updatedAt: ts };
        await safeSetDoc('reportCards', rc.id, updated as unknown as Record<string, unknown>);

        const ver: ReportVerificationRecord = {
          refCode: rc.refCode,
          schoolId: rc.schoolId,
          schoolName: rc.schoolName || activeSchool.name,
          maskedInitials: maskStudentInitials(rc.studentName || 'Student'),
          academicYearLabel: rc.academicYearLabel || '',
          termName: rc.termName || '',
          status: 'published',
          checksum: computeSimpleChecksum(`${rc.refCode}:${rc.totalMarks}:${rc.averageScore}`),
          issuedAt: ts,
        };
        await safeSetDoc('reportVerifications', rc.refCode, ver as unknown as Record<string, unknown>);
      }
      await logAudit({
        actorRole: effectiveRole,
        action: 'REPORT_CARDS_PUBLISHED',
        entityType: 'reportCard',
        schoolId: activeSchool.id,
        regionId: activeSchool.regionId,
        districtId: activeSchool.districtId,
        summary: `Approved and published ${classReports.length} report cards with public verification QR codes.`,
      });
      await createNotification({
        schoolId: activeSchool.id,
        title: 'Report Cards Published',
        message: `${classReports.length} report cards for ${activeClass?.name || 'class'} are now approved and verifiable.`,
        category: 'report',
      });
      await refreshData();
      setToast({ msg: `Published ${classReports.length} report cards and updated verification codes.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Publishing failed.', type: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Automated A4 Report Card Generator"
          subtitle="Generate, preview, approve, print, and download individual or combined class PDF report cards with QR verification."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {canGenerate && (
                <button disabled={busy} onClick={handleGenerateClassReports} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0b1e3d] text-white disabled:opacity-60">
                  <RefreshCw className="w-3.5 h-3.5" /> Generate Class Reports
                </button>
              )}
              {canPublish && classReports.length > 0 && (
                <button disabled={busy} onClick={handlePublishClass} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#006b3f] text-white disabled:opacity-60">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Publish All
                </button>
              )}
              {classReports.length > 0 && (
                <button onClick={() => downloadCombinedClassPDF(classReports, activeClass?.name || 'Class')} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
                  <Download className="w-3.5 h-3.5" /> Combined Class PDF
                </button>
              )}
            </div>
          }
        />

        {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

        <div className="bg-white border border-slate-200 p-4 mb-6 flex flex-wrap items-center gap-3">
          <select value={activeSchool?.id || ''} onChange={(e) => setSchoolId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <select value={activeClass?.id || ''} onChange={(e) => { setClassId(e.target.value); setSelectedReportId(''); }} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            {schoolClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={activeTerm?.id || ''} onChange={(e) => setTermId(e.target.value)} className="border border-slate-300 px-3 py-2 text-xs bg-white">
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Sidebar list of pupils */}
        <div className="lg:col-span-4 no-print">
          <div className="bg-white border border-slate-200 divide-y divide-slate-100">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
              Class Reports ({classReports.length})
            </div>
            {classReports.map((rc) => {
              const active = selectedReport?.id === rc.id;
              return (
                <button
                  key={rc.id}
                  onClick={() => setSelectedReportId(rc.id)}
                  className={`w-full text-left px-4 py-3 transition-colors ${active ? 'bg-[#0b1e3d] text-white' : 'hover:bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{rc.studentName}</span>
                    <span className={`font-mono text-xs shrink-0 ${active ? 'text-[#fcd116]' : 'text-[#0b1e3d]'}`}>{rc.position}</span>
                  </div>
                  <div className={`text-xs mt-0.5 flex items-center justify-between ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    <span>Avg: {rc.averageScore}% · v{rc.version}</span>
                    {!active && <StatusText status={rc.status} />}
                    {active && <span className="uppercase text-[10px]">{rc.status}</span>}
                  </div>
                </button>
              );
            })}
            {classReports.length === 0 && (
              <div className="px-4 py-10 text-center text-sm text-slate-500">
                <FileText className="w-5 h-5 mx-auto mb-2 text-slate-400" />
                No report cards generated yet for this class/term. Click &quot;Generate Class Reports&quot; above.
              </div>
            )}
          </div>
        </div>

        {/* Live A4 Preview */}
        <div className="lg:col-span-8">
          {selectedReport ? (
            <div>
              <div className="no-print flex flex-wrap items-center justify-end gap-2 mb-3">
                <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white">
                  <Printer className="w-3.5 h-3.5" /> Print A4
                </button>
                <button onClick={() => downloadReportCardPDF(selectedReport)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0b1e3d] text-white">
                  <Download className="w-3.5 h-3.5" /> Download PDF
                </button>
              </div>
              <ReportCardA4
                report={selectedReport}
                school={activeSchool}
                studentPhotoUrl={students.find((s) => s.id === selectedReport.studentId)?.photoUrl}
              />
            </div>
          ) : (
            <div className="bg-white border border-slate-200 p-12 text-center text-sm text-slate-500 no-print">
              Select a pupil report card on the left to preview the printable A4 layout.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
