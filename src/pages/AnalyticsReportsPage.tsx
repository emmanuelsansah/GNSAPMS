import React, { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download } from 'lucide-react';
import { useData } from '../context/DataContext';
import { PageHeader } from '../components/ui/Primitives';
import { exportSummaryPDF, exportToCSV, exportToExcel } from '../lib/exportUtils';

export const AnalyticsReportsPage: React.FC = () => {
  const { regions, schools, subjects, students, teachers, marks, attendance } = useData();

  const subjectPerformance = useMemo(() => {
    const approved = marks.filter((m) => (m.status === 'approved' || m.status === 'locked') && typeof m.totalScore === 'number');
    const byName = new Map<string, { sum: number; count: number }>();
    approved.forEach((m) => {
      const sName = subjects.find((s) => s.id === m.subjectId)?.name || m.subjectId;
      const cur = byName.get(sName) || { sum: 0, count: 0 };
      cur.sum += m.totalScore || 0;
      cur.count += 1;
      byName.set(sName, cur);
    });
    return Array.from(byName.entries()).map(([subject, val]) => ({
      subject,
      average: Math.round((val.sum / val.count) * 10) / 10,
      entries: val.count,
    }));
  }, [marks, subjects]);

  const enrolmentByRegion = useMemo(() => {
    return regions
      .map((r) => ({
        region: r.name,
        students: students.filter((s) => s.regionId === r.id).length,
        teachers: teachers.filter((t) => t.regionId === r.id).length,
        schools: schools.filter((sc) => sc.regionId === r.id).length,
      }))
      .filter((x) => x.schools > 0 || x.students > 0);
  }, [regions, students, teachers, schools]);

  const exportRows = enrolmentByRegion.map((r) => ({
    Region: r.region,
    Schools: r.schools,
    Students: r.students,
    Teachers: r.teachers,
  }));

  return (
    <div>
      <PageHeader
        title="Analytics & Export Centre"
        subtitle="Cross-level academic performance, enrolment breakdowns, and downloadable PDF, Excel, and CSV reports."
        actions={
          <div className="flex flex-wrap gap-2">
            <button onClick={() => exportToCSV('GNSAPMS_Enrolment_Report.csv', exportRows)} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button onClick={() => exportToExcel('GNSAPMS_Enrolment_Report.xlsx', 'Enrolment', exportRows)} className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white">
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
            <button
              onClick={() =>
                exportSummaryPDF(
                  'GNSAPMS Subject Performance Report',
                  `Approved Marks Entries: ${marks.filter((m) => m.status === 'approved' || m.status === 'locked').length}  |  Attendance Records: ${attendance.length}`,
                  ['Subject', 'Approved Average (%)', 'Graded Entries'],
                  subjectPerformance.map((s) => [s.subject, s.average, s.entries]),
                  'GNSAPMS_Subject_Performance.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0b1e3d] text-white"
            >
              <Download className="w-3.5 h-3.5" /> PDF Report
            </button>
          </div>
        }
      />

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-[#0b1e3d] mb-1">Subject Performance Comparison</h2>
          <p className="text-xs text-slate-500 mb-4">Mean score across approved and locked assessments</p>
          <div className="h-72">
            {subjectPerformance.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">No approved subject marks available yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={subjectPerformance} margin={{ top: 8, right: 12, left: -16, bottom: 28 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 10, fill: '#475569' }} angle={-18} textAnchor="end" interval={0} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                  <Bar dataKey="average" name="Average (%)" fill="#0b1e3d" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-[#0b1e3d] mb-1">Regional Enrolment &amp; Staffing</h2>
          <p className="text-xs text-slate-500 mb-4">Registered students and teachers by region</p>
          <div className="h-72">
            {enrolmentByRegion.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">No regional enrolment records yet.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={enrolmentByRegion} margin={{ top: 8, right: 12, left: -16, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="region" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                  <Bar dataKey="students" name="Students" fill="#006b3f" />
                  <Bar dataKey="teachers" name="Teachers" fill="#d4a000" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
