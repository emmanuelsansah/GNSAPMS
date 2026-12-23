import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ReportCardRecord, SchoolRecord } from '../types/gnsapms';
import { User } from 'lucide-react';

export const ReportCardA4: React.FC<{
  report: ReportCardRecord;
  school?: SchoolRecord;
  studentPhotoUrl?: string;
}> = ({ report, school, studentPhotoUrl }) => {
  const [qrUrl, setQrUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const verifyUrl = `${window.location.origin}?verify=${encodeURIComponent(report.refCode)}`;
    QRCode.toDataURL(verifyUrl, { width: 120, margin: 1 })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [report.refCode]);

  const rows = report.rows || [];

  return (
    <div className="report-card-a4 bg-white border border-slate-300 max-w-[820px] mx-auto shadow-sm text-slate-900">
      {/* Top Ghana national tricolor accent */}
      <div className="ghana-tricolor-bar" />

      <div className="p-6 sm:p-8 border-x border-b border-[#0b1e3d]/20">
        {/* School Header */}
        <div className="bg-[#0b1e3d] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="w-14 h-14 bg-white/10 border border-white/25 flex items-center justify-center shrink-0 overflow-hidden">
            {school?.logoUrl ? (
              <img
                src={school.logoUrl}
                alt={`${report.schoolName} logo`}
                className="w-full h-full object-contain bg-white"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="text-[10px] font-medium text-center leading-tight text-slate-200 px-1">
                School Logo
              </span>
            )}
          </div>

          <div className="text-center flex-1 min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-wide uppercase leading-tight">
              {report.schoolName || school?.name || 'Issuing School'}
            </h2>
            <p className="text-xs text-slate-200 mt-1">
              {report.schoolAddress || school?.address || ''}
            </p>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {report.schoolContact || [school?.phone, school?.email].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="w-14 h-14 shrink-0 text-right flex flex-col justify-center">
            <span className="text-[10px] text-[#fcd116] font-semibold uppercase tracking-wide">
              {report.educationalLevel || 'Basic'}
            </span>
            <span className="text-[11px] text-slate-200 font-mono">
              {school?.schoolCode || ''}
            </span>
          </div>
        </div>

        {/* Title Bar */}
        <div className="bg-[#fcd116] text-[#0b1e3d] py-1.5 px-4 text-center font-bold text-sm tracking-wide uppercase border-x border-b border-[#0b1e3d]/20">
          Pupil&apos;s Report Card
        </div>

        {/* Student Information Section */}
        <div className="mt-4 border border-slate-300 p-4 flex flex-col sm:flex-row gap-4">
          <div className="flex-1 grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
            <div>
              <span className="text-slate-500 block">Student&apos;s Full Name</span>
              <span className="font-bold text-sm text-[#0b1e3d]">{report.studentName || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Admission Number</span>
              <span className="font-semibold font-mono text-slate-900">{report.admissionNumber || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Class</span>
              <span className="font-semibold text-slate-900">{report.className || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Overall Position</span>
              <span className="font-bold font-mono text-[#0b1e3d]">
                {report.position || '—'} {report.classSize ? `of ${report.classSize}` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Academic Year &amp; Term</span>
              <span className="font-semibold text-slate-900">
                {report.academicYearLabel || '—'} · {report.termName || '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Next Term Reopening</span>
              <span className="font-semibold text-slate-900">{report.nextTermDate || 'To be announced'}</span>
            </div>
          </div>

          <div className="w-24 h-28 border border-slate-300 bg-slate-50 flex flex-col items-center justify-center shrink-0 overflow-hidden mx-auto sm:mx-0">
            {studentPhotoUrl ? (
              <img
                src={studentPhotoUrl}
                alt={report.studentName || 'Pupil passport'}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <>
                <User className="w-7 h-7 text-slate-400" />
                <span className="text-[10px] text-slate-500 mt-1 text-center px-1">Passport Photo</span>
              </>
            )}
          </div>
        </div>

        {/* Academic Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse border border-slate-300 text-xs">
            <thead>
              <tr className="bg-[#0b1e3d] text-white">
                <th className="border border-slate-300 px-3 py-2 text-left font-semibold">Subject</th>
                <th className="border border-slate-300 px-2 py-2 text-right font-semibold w-20">Class Score</th>
                <th className="border border-slate-300 px-2 py-2 text-right font-semibold w-20">Exam Score</th>
                <th className="border border-slate-300 px-2 py-2 text-right font-semibold w-20">Total</th>
                <th className="border border-slate-300 px-2 py-2 text-center font-semibold w-20">Grade</th>
                <th className="border border-slate-300 px-2 py-2 text-center font-semibold w-16">Pos.</th>
                <th className="border border-slate-300 px-3 py-2 text-left font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="border border-slate-300 px-3 py-4 text-center text-slate-500">
                    No subject assessments recorded for this term.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={row.subjectId || idx} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                    <td className="border border-slate-300 px-3 py-2 font-medium text-slate-900">
                      {row.subjectName}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums">
                      {row.competencyRating || row.incomplete ? '—' : row.classScore.toFixed(1)}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-right font-mono tabular-nums">
                      {row.competencyRating || row.incomplete ? '—' : row.examScore.toFixed(1)}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-right font-mono font-semibold tabular-nums">
                      {row.competencyRating ? row.competencyRating : row.incomplete ? 'INC' : row.totalScore.toFixed(1)}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-center font-semibold">
                      {row.competencyRating ? 'KG' : row.grade}
                    </td>
                    <td className="border border-slate-300 px-2 py-2 text-center font-mono">
                      {row.subjectPosition}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 text-slate-700">
                      {row.remark}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* General Performance & Attendance */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="border border-slate-300 bg-slate-50 p-3.5 space-y-1.5">
            <h3 className="font-bold text-[#0b1e3d] uppercase tracking-wide text-[11px] pb-1 border-b border-slate-200">
              General Performance
            </h3>
            <div className="flex justify-between">
              <span className="text-slate-600">Total Marks Obtained</span>
              <span className="font-mono font-semibold tabular-nums">
                {report.totalMarks ?? 0} / {report.maxMarks ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Average Score</span>
              <span className="font-mono font-bold text-[#0b1e3d] tabular-nums">
                {report.averageScore ?? 0}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Subjects Passed</span>
              <span className="font-mono font-semibold text-[#006b3f] tabular-nums">
                {report.subjectsPassed ?? 0}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Requiring Improvement</span>
              <span className="font-mono font-semibold text-[#ce1126] tabular-nums">
                {report.subjectsNeedingImprovement ?? 0}
              </span>
            </div>
          </div>

          <div className="border border-slate-300 bg-slate-50 p-3.5 space-y-1.5">
            <h3 className="font-bold text-[#0b1e3d] uppercase tracking-wide text-[11px] pb-1 border-b border-slate-200">
              Attendance Record
            </h3>
            <div className="flex justify-between">
              <span className="text-slate-600">Total School Days</span>
              <span className="font-mono font-semibold tabular-nums">{report.attendanceTotalDays ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Days Present</span>
              <span className="font-mono font-semibold text-[#006b3f] tabular-nums">{report.attendancePresent ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Days Absent</span>
              <span className="font-mono font-semibold text-[#ce1126] tabular-nums">{report.attendanceAbsent ?? 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Attendance Percentage</span>
              <span className="font-mono font-bold text-[#0b1e3d] tabular-nums">
                {report.attendancePercentage ?? 0}%
              </span>
            </div>
          </div>
        </div>

        {/* Remarks & Other Information */}
        <div className="mt-4 border border-slate-300 p-3.5 space-y-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="text-slate-500 font-medium">Promoted To: </span>
              <span className="text-slate-900 font-semibold">{report.promotedTo || 'Pending end-of-year review'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-medium">Talent &amp; Interests: </span>
              <span className="text-slate-900">{report.talentInterests || '—'}</span>
            </div>
          </div>
          <div>
            <span className="text-slate-500 font-medium">Conduct &amp; Behaviour: </span>
            <span className="text-slate-900">{report.conduct || '—'}</span>
          </div>
          <div className="pt-1 border-t border-slate-200">
            <span className="text-slate-500 font-medium">Class Teacher&apos;s Remarks: </span>
            <span className="text-slate-900">{report.classTeacherRemark || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 font-medium">Headteacher&apos;s Remarks: </span>
            <span className="text-slate-900">{report.headteacherRemark || '—'}</span>
          </div>
          <div>
            <span className="text-slate-500 font-medium">Overall Academic Remark: </span>
            <span className="text-slate-900 font-medium">{report.overallRemark || '—'}</span>
          </div>
        </div>

        {/* Blank Signature & Stamp Spaces */}
        <div className="mt-8 grid grid-cols-3 gap-6 items-end text-xs">
          <div className="text-center">
            <div className="h-12 border-b border-slate-500" />
            <p className="font-semibold text-slate-700 mt-1.5">Class Teacher&apos;s Signature</p>
          </div>
          <div className="text-center">
            <div className="h-12 border-b border-slate-500" />
            <p className="font-semibold text-slate-700 mt-1.5">Headteacher&apos;s Signature</p>
          </div>
          <div className="border border-dashed border-slate-400 h-20 flex items-center justify-center text-center px-2">
            <span className="text-[11px] text-slate-500">Official School Stamp</span>
          </div>
        </div>

        {/* Verification QR Footer */}
        <div className="mt-6 pt-4 border-t border-slate-200 flex items-center gap-4 text-[11px] text-slate-600">
          {qrUrl ? (
            <img src={qrUrl} alt="Report verification QR code" className="w-16 h-16 border border-slate-200 shrink-0" />
          ) : (
            <div className="w-16 h-16 border border-slate-200 bg-slate-50 shrink-0" />
          )}
          <div className="min-w-0 space-y-0.5">
            <p className="font-mono font-semibold text-[#0b1e3d]">
              Ref: {report.refCode} · Version v{report.version} · {report.status.toUpperCase()}
            </p>
            <p>Scan QR code or enter the reference number on the GNSAPMS verification page to verify issuance.</p>
            <p className="text-slate-500">
              Issued by the named school. Does not imply official Ministry of Education or GES endorsement unless formally authorized.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
