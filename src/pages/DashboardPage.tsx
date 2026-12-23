import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Database, Download, Filter, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { EmptyState, PageHeader, StatCard, StatusText, ToastBanner } from '../components/ui/Primitives';
import { seedDemonstrationData } from '../lib/firestoreService';
import { exportSummaryPDF, exportToExcel } from '../lib/exportUtils';
import { ROLE_LABELS } from '../types/gnsapms';

export const DashboardPage: React.FC<{ onNavigate: (page: string) => void }> = ({ onNavigate }) => {
  const { effectiveRole, isSuperAdmin, profile } = useAuth();
  const {
    regions,
    districts,
    schools,
    students,
    teachers,
    marks,
    attendance,
    reportCards,
    years,
    terms,
    loading,
    refreshData,
    scopedRegionId,
    scopedDistrictId,
  } = useData();

  const [selectedRegion, setSelectedRegion] = useState<string>('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('');
  const [selectedOwnership, setSelectedOwnership] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' | 'info' } | null>(null);

  const isNational = ['super_admin', 'minister', 'ges_hq'].includes(effectiveRole);
  const isRegional = effectiveRole === 'regional_director';
  const isDistrict = effectiveRole === 'district_director';

  const activeRegionFilter = isRegional ? scopedRegionId : selectedRegion;
  const activeDistrictFilter = isDistrict ? scopedDistrictId : selectedDistrict;

  const filteredSchools = useMemo(() => {
    return schools.filter((s) => {
      if (activeRegionFilter && s.regionId !== activeRegionFilter) return false;
      if (activeDistrictFilter && s.districtId !== activeDistrictFilter) return false;
      if (selectedOwnership && s.ownership !== selectedOwnership) return false;
      return true;
    });
  }, [schools, activeRegionFilter, activeDistrictFilter, selectedOwnership]);

  const schoolIds = useMemo(() => new Set(filteredSchools.map((s) => s.id)), [filteredSchools]);

  const filteredStudents = useMemo(
    () =>
      students.filter((st) => {
        if (schoolIds.size > 0 && !schoolIds.has(st.schoolId)) return false;
        if (selectedYear && st.academicYearId !== selectedYear) return false;
        return true;
      }),
    [students, schoolIds, selectedYear]
  );

  const filteredTeachers = useMemo(
    () => teachers.filter((t) => (schoolIds.size > 0 ? schoolIds.has(t.schoolId) : true)),
    [teachers, schoolIds]
  );

  const filteredMarks = useMemo(
    () =>
      marks.filter((m) => {
        if (schoolIds.size > 0 && !schoolIds.has(m.schoolId)) return false;
        if (selectedYear && m.academicYearId !== selectedYear) return false;
        return true;
      }),
    [marks, schoolIds, selectedYear]
  );

  const approvedMarks = useMemo(
    () => filteredMarks.filter((m) => (m.status === 'approved' || m.status === 'locked') && typeof m.totalScore === 'number'),
    [filteredMarks]
  );

  const avgPerformance = useMemo(() => {
    if (approvedMarks.length === 0) return 0;
    const sum = approvedMarks.reduce((acc, m) => acc + (m.totalScore || 0), 0);
    return Math.round((sum / approvedMarks.length) * 10) / 10;
  }, [approvedMarks]);

  const attendanceRate = useMemo(() => {
    const scoped = attendance.filter((a) => (schoolIds.size > 0 ? schoolIds.has(a.schoolId) : true));
    if (scoped.length === 0) return 0;
    const present = scoped.filter((a) => a.status === 'present' || a.status === 'late').length;
    return Math.round((present / scoped.length) * 1000) / 10;
  }, [attendance, schoolIds]);

  const schoolMetrics = useMemo(() => {
    return filteredSchools.map((s) => {
      const sMarks = approvedMarks.filter((m) => m.schoolId === s.id);
      const avg = sMarks.length > 0 ? Math.round((sMarks.reduce((a, m) => a + (m.totalScore || 0), 0) / sMarks.length) * 10) / 10 : 0;
      const stuCount = students.filter((st) => st.schoolId === s.id).length;
      const tchCount = teachers.filter((t) => t.schoolId === s.id).length;
      const regName = regions.find((r) => r.id === s.regionId)?.name || s.regionId;
      return { school: s, avg, hasData: sMarks.length > 0, stuCount, tchCount, regName };
    });
  }, [filteredSchools, approvedMarks, students, teachers, regions]);

  const schoolsNeedingIntervention = useMemo(
    () => schoolMetrics.filter((x) => x.hasData && x.avg < 60).length,
    [schoolMetrics]
  );

  const regionalChartData = useMemo(() => {
    return regions
      .map((r) => {
        const rSchools = schools.filter((s) => s.regionId === r.id);
        const rMarks = approvedMarks.filter((m) => m.regionId === r.id);
        const avg = rMarks.length > 0 ? Math.round((rMarks.reduce((a, m) => a + (m.totalScore || 0), 0) / rMarks.length) * 10) / 10 : 0;
        const enrol = students.filter((st) => st.regionId === r.id).length;
        return { name: r.name, code: r.code, average: avg, schools: rSchools.length, enrolment: enrol, regionId: r.id };
      })
      .filter((x) => x.schools > 0 || x.enrolment > 0 || isNational)
      .slice(0, 16);
  }, [regions, schools, approvedMarks, students, isNational]);

  const ownershipData = useMemo(() => {
    const groups = ['Public', 'Private', 'Mission', 'Other'];
    return groups
      .map((g) => {
        const ids = new Set(filteredSchools.filter((s) => s.ownership === g).map((s) => s.id));
        const gMarks = approvedMarks.filter((m) => ids.has(m.schoolId));
        const avg = gMarks.length > 0 ? Math.round((gMarks.reduce((a, m) => a + (m.totalScore || 0), 0) / gMarks.length) * 10) / 10 : 0;
        return { ownership: g, schools: ids.size, average: avg };
      })
      .filter((x) => x.schools > 0);
  }, [filteredSchools, approvedMarks]);

  const markStatusSummary = useMemo(() => {
    const draft = filteredMarks.filter((m) => m.status === 'draft').length;
    const submitted = filteredMarks.filter((m) => m.status === 'submitted' || m.status === 'under_review').length;
    const approved = filteredMarks.filter((m) => m.status === 'approved').length;
    const locked = filteredMarks.filter((m) => m.status === 'locked').length;
    return { draft, submitted, approved, locked };
  }, [filteredMarks]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    setToast(null);
    try {
      await seedDemonstrationData(profile?.role || 'super_admin');
      await refreshData();
      setToast({
        msg: 'Demonstration dataset loaded: 16 Ghanaian regions, sample districts, schools, Primary 4A students, marks, attendance, and report cards.',
        type: 'success',
      });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Failed to load demonstration data.', type: 'error' });
    } finally {
      setSeeding(false);
    }
  };

  const handleExportPDF = () => {
    exportSummaryPDF(
      'GNSAPMS Performance Overview Report',
      `Role: ${ROLE_LABELS[effectiveRole]}  |  Schools: ${filteredSchools.length}  |  Approved Avg: ${avgPerformance}%`,
      ['School Code', 'School Name', 'Region', 'Ownership', 'Status', 'Students', 'Teachers', 'Approved Avg (%)'],
      schoolMetrics.map((m) => [
        m.school.schoolCode,
        m.school.name,
        m.regName,
        m.school.ownership,
        m.school.status,
        m.stuCount,
        m.tchCount,
        m.hasData ? m.avg : 'No approved marks',
      ]),
      'GNSAPMS_Performance_Summary.pdf'
    );
  };

  const handleExportExcel = () => {
    exportToExcel(
      'GNSAPMS_Performance_Summary.xlsx',
      'Performance Summary',
      schoolMetrics.map((m) => ({
        SchoolCode: m.school.schoolCode,
        SchoolName: m.school.name,
        Region: m.regName,
        Ownership: m.school.ownership,
        Status: m.school.status,
        Students: m.stuCount,
        Teachers: m.tchCount,
        ApprovedAveragePercent: m.hasData ? m.avg : 'Incomplete',
      }))
    );
  };

  const dashboardTitle = isNational
    ? effectiveRole === 'minister'
      ? 'National Education Dashboard'
      : effectiveRole === 'ges_hq'
        ? 'GES Headquarters Overview'
        : 'National Administration Dashboard'
    : isRegional
      ? `Regional Education Dashboard — ${regions.find((r) => r.id === scopedRegionId)?.name || 'Assigned Region'}`
      : isDistrict
        ? `District Education Dashboard — ${districts.find((d) => d.id === scopedDistrictId)?.name || 'Assigned District'}`
        : effectiveRole === 'headteacher'
          ? 'School Administration Dashboard'
          : effectiveRole === 'class_teacher' || effectiveRole === 'subject_teacher'
            ? 'Teacher Workspace'
            : `${ROLE_LABELS[effectiveRole]} Dashboard`;

  const availableDistricts = useMemo(
    () => districts.filter((d) => (!activeRegionFilter ? true : d.regionId === activeRegionFilter)),
    [districts, activeRegionFilter]
  );

  const isEmpty = regions.length === 0 && schools.length === 0 && !loading;

  return (
    <div>
      <PageHeader
        title={dashboardTitle}
        subtitle={`Real-time aggregates from Firestore · Approved records only in performance averages · ${terms.find((t) => t.isCurrent)?.name || 'Active Term'} (${years.find((y) => y.isCurrent)?.label || 'Academic Year'})`}
        actions={
          <>
            <button
              onClick={refreshData}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:border-[#0b1e3d]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              onClick={handleExportExcel}
              disabled={schoolMetrics.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:border-[#0b1e3d] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Excel
            </button>
            <button
              onClick={handleExportPDF}
              disabled={schoolMetrics.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0b1e3d] text-white hover:bg-[#152e59] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              PDF Report
            </button>
          </>
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {isEmpty ? (
        <EmptyState
          icon={Database}
          title="Database Ready — No Records Loaded Yet"
          description="Your Cloud Firestore database is provisioned and secured. Load the clearly labeled demonstration dataset (16 Ghanaian regions, sample districts, Ashanti/Accra/Central/Northern schools, Primary 4A students, marks, and report cards) or register schools manually."
          action={
            isSuperAdmin ? (
              <div className="flex flex-wrap gap-3 justify-center">
                <button
                  onClick={handleSeedDemo}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#006b3f] hover:bg-[#005230] disabled:opacity-60"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'Loading Demonstration Data...' : 'Load Demonstration Dataset'}
                </button>
                <button
                  onClick={() => onNavigate('schools')}
                  className="px-5 py-2.5 text-sm font-semibold text-[#0b1e3d] border border-slate-300 bg-white hover:border-[#0b1e3d]"
                >
                  Register First School
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Ask your Super Administrator to initialize the regional directory.</p>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Drill-down Filter Bar */}
          {(isNational || isRegional) && (
            <div className="bg-white border border-slate-200 p-4 flex flex-wrap items-center gap-3">
              <Filter className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="text-xs font-semibold text-slate-600 mr-1">Drill-down Filters:</span>
              {isNational && (
                <select
                  value={selectedRegion}
                  onChange={(e) => {
                    setSelectedRegion(e.target.value);
                    setSelectedDistrict('');
                  }}
                  className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                >
                  <option value="">All 16 Regions</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}</option>
                  ))}
                </select>
              )}
              <select
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-800"
              >
                <option value="">All Districts</option>
                {availableDistricts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <select
                value={selectedOwnership}
                onChange={(e) => setSelectedOwnership(e.target.value)}
                className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-800"
              >
                <option value="">All Ownership Types</option>
                <option value="Public">Public</option>
                <option value="Private">Private</option>
                <option value="Mission">Mission</option>
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-800"
              >
                <option value="">All Academic Years</option>
                {years.map((y) => (
                  <option key={y.id} value={y.id}>{y.label}</option>
                ))}
              </select>
              {(selectedRegion || selectedDistrict || selectedOwnership || selectedYear) && (
                <button
                  onClick={() => {
                    setSelectedRegion('');
                    setSelectedDistrict('');
                    setSelectedOwnership('');
                    setSelectedYear('');
                  }}
                  className="text-xs text-[#ce1126] font-medium hover:underline ml-auto"
                >
                  Clear Filters
                </button>
              )}
            </div>
          )}

          {/* Primary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard
              label="Registered Schools"
              value={filteredSchools.length}
              sublabel={`${filteredSchools.filter((s) => s.status === 'Approved').length} approved · ${filteredSchools.filter((s) => s.status === 'Pending').length} pending`}
              onClick={() => onNavigate('schools')}
            />
            <StatCard
              label={isNational ? 'Regions / Districts' : 'Districts'}
              value={isNational ? `${regions.length} / ${districts.length}` : availableDistricts.length}
              sublabel="Active directory records"
              onClick={() => onNavigate('geography')}
            />
            <StatCard
              label="Registered Students"
              value={filteredStudents.length}
              sublabel={`${filteredTeachers.length} teachers recorded`}
              onClick={() => onNavigate('students')}
            />
            <StatCard
              label="Approved Avg Score"
              value={approvedMarks.length > 0 ? `${avgPerformance}%` : '—'}
              sublabel={`${approvedMarks.length} approved mark entries`}
              tone="green"
            />
            <StatCard
              label="Attendance / Alerts"
              value={attendance.length > 0 ? `${attendanceRate}%` : '—'}
              sublabel={`${schoolsNeedingIntervention} schools below 60%`}
              tone={schoolsNeedingIntervention > 0 ? 'red' : 'default'}
            />
          </div>

          {/* Data Integrity Distinction Strip */}
          <div className="bg-white border border-slate-200 px-5 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
            <span className="font-semibold text-[#0b1e3d]">Assessment Data Status:</span>
            <span>Approved: <strong className="font-mono text-[#006b3f]">{markStatusSummary.approved}</strong></span>
            <span>Locked: <strong className="font-mono text-[#0b1e3d]">{markStatusSummary.locked}</strong></span>
            <span>Submitted / Review: <strong className="font-mono text-[#9a6b00]">{markStatusSummary.submitted}</strong></span>
            <span>Draft (Excluded from Avg): <strong className="font-mono text-slate-700">{markStatusSummary.draft}</strong></span>
            <span>Published Reports: <strong className="font-mono text-[#006b3f]">{reportCards.filter((r) => r.status === 'published').length}</strong></span>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#0b1e3d]">
                    {isNational ? 'Regional Approved Average Performance' : 'School Performance Comparison'}
                  </h2>
                  <p className="text-xs text-slate-500">Computed from approved/locked Firestore mark entries only</p>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={
                      isNational
                        ? regionalChartData.filter((d) => d.average > 0 || d.schools > 0)
                        : schoolMetrics.map((m) => ({ name: m.school.name.slice(0, 18), average: m.avg, schools: 1 }))
                    }
                    margin={{ top: 8, right: 16, left: -12, bottom: 24 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} angle={-18} textAnchor="end" interval={0} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <Bar dataKey="average" name="Avg Score (%)" radius={[2, 2, 0, 0]}>
                      {(isNational ? regionalChartData : schoolMetrics).map((entry, idx) => {
                        const val = 'average' in entry ? entry.average : entry.avg;
                        return (
                          <Cell
                            key={idx}
                            fill={val >= 75 ? '#006b3f' : val >= 55 ? '#0b1e3d' : val > 0 ? '#ce1126' : '#cbd5e1'}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white border border-slate-200 p-5">
              <h2 className="text-sm font-bold text-[#0b1e3d]">Public vs Private Comparison</h2>
              <p className="text-xs text-slate-500 mb-4">By school ownership category</p>
              <div className="h-72">
                {ownershipData.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    No approved ownership comparison data yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ownershipData} margin={{ top: 8, right: 12, left: -16, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="ownership" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                      <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #cbd5e1', fontSize: '12px' }} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar dataKey="average" name="Avg Score (%)" fill="#0b1e3d" />
                      <Bar dataKey="schools" name="Schools" fill="#d4a000" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </div>

          {/* Drill-down Schools Directory Table */}
          <div className="bg-white border border-slate-200">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0b1e3d]">Registered Schools Summary</h2>
              <button
                onClick={() => onNavigate('schools')}
                className="text-xs font-semibold text-[#006b3f] hover:underline"
              >
                Open Full Directory
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="text-left px-4 py-2.5 font-semibold">Code</th>
                    <th className="text-left px-4 py-2.5 font-semibold">School Name</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Region</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Ownership</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Students</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Teachers</th>
                    <th className="text-right px-4 py-2.5 font-semibold">Approved Avg</th>
                    <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schoolMetrics.map((m) => (
                    <tr key={m.school.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{m.school.schoolCode}</td>
                      <td className="px-4 py-2.5 font-medium text-[#0b1e3d]">{m.school.name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{m.regName}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{m.school.ownership}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{m.stuCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs">{m.tchCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-xs font-semibold">
                        {m.hasData ? `${m.avg}%` : '—'}
                      </td>
                      <td className="px-4 py-2.5"><StatusText status={m.school.status} /></td>
                    </tr>
                  ))}
                  {schoolMetrics.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">
                        No schools match the current filter selection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
