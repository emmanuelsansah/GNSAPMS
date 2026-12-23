import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AcademicYearRecord,
  AnnouncementRecord,
  AssessmentConfigRecord,
  AttendanceRecord,
  DEFAULT_SYSTEM_SETTINGS,
  DistrictRecord,
  MarkEntryRecord,
  NotificationRecord,
  ParentLinkRecord,
  PromotionRecord,
  RegionRecord,
  ReportCardRecord,
  SchoolClassRecord,
  SchoolRecord,
  StudentRecord,
  SubjectRecord,
  SystemSettingsRecord,
  TeacherAssignmentRecord,
  TeacherRecord,
  TermRecord,
} from '../types/gnsapms';
import { useAuth } from './AuthContext';
import {
  loadParentLinksForRole,
  loadScopedData,
  loadSystemSettings,
} from '../lib/firestoreService';

export interface DataContextValue {
  loading: boolean;
  error: string | null;
  regions: RegionRecord[];
  districts: DistrictRecord[];
  years: AcademicYearRecord[];
  terms: TermRecord[];
  schools: SchoolRecord[];
  classes: SchoolClassRecord[];
  subjects: SubjectRecord[];
  teachers: TeacherRecord[];
  assignments: TeacherAssignmentRecord[];
  students: StudentRecord[];
  marks: MarkEntryRecord[];
  attendance: AttendanceRecord[];
  reportCards: ReportCardRecord[];
  promotions: PromotionRecord[];
  announcements: AnnouncementRecord[];
  notifications: NotificationRecord[];
  assessmentConfigs: AssessmentConfigRecord[];
  parentLinks: ParentLinkRecord[];
  settings: SystemSettingsRecord;
  refreshData: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  scopedSchoolId: string;
  scopedRegionId: string;
  scopedDistrictId: string;
}

const DataContext = createContext<DataContextValue | null>(null);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authReady, profile, effectiveRole, previewScope } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SystemSettingsRecord>(DEFAULT_SYSTEM_SETTINGS);

  const [regions, setRegions] = useState<RegionRecord[]>([]);
  const [districts, setDistricts] = useState<DistrictRecord[]>([]);
  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [terms, setTerms] = useState<TermRecord[]>([]);
  const [schools, setSchools] = useState<SchoolRecord[]>([]);
  const [classes, setClasses] = useState<SchoolClassRecord[]>([]);
  const [subjects, setSubjects] = useState<SubjectRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherRecord[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignmentRecord[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [marks, setMarks] = useState<MarkEntryRecord[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [reportCards, setReportCards] = useState<ReportCardRecord[]>([]);
  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [assessmentConfigs, setAssessmentConfigs] = useState<AssessmentConfigRecord[]>([]);
  const [parentLinks, setParentLinks] = useState<ParentLinkRecord[]>([]);

  const scopedRegionId = previewScope?.regionId || profile?.regionId || '';
  const scopedDistrictId = previewScope?.districtId || profile?.districtId || '';
  const scopedSchoolId = previewScope?.schoolId || profile?.schoolId || '';

  const refreshSettings = useCallback(async () => {
    const s = await loadSystemSettings();
    setSettings(s);
  }, []);

  const refreshData = useCallback(async () => {
    if (!authReady || !profile) return;
    setLoading(true);
    setError(null);
    try {
      const effectiveProfile = previewScope
        ? {
            ...profile,
            regionId: previewScope.regionId || profile.regionId,
            districtId: previewScope.districtId || profile.districtId,
            schoolId: previewScope.schoolId || profile.schoolId,
          }
        : profile;

      const [data, links, sys] = await Promise.all([
        loadScopedData(effectiveProfile, effectiveRole),
        loadParentLinksForRole(effectiveProfile, effectiveRole),
        loadSystemSettings(),
      ]);

      setRegions(data.regions.sort((a, b) => a.name.localeCompare(b.name)));
      setDistricts(data.districts.sort((a, b) => a.name.localeCompare(b.name)));
      setYears(data.years.sort((a, b) => b.label.localeCompare(a.label)));
      setTerms(data.terms.sort((a, b) => a.number - b.number));
      setSchools(data.schools.sort((a, b) => a.name.localeCompare(b.name)));
      setClasses(data.classes.sort((a, b) => a.name.localeCompare(b.name)));
      setSubjects(data.subjects.sort((a, b) => a.name.localeCompare(b.name)));
      setTeachers(data.teachers.sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setAssignments(data.assignments);
      setStudents(data.students.sort((a, b) => a.fullName.localeCompare(b.fullName)));
      setMarks(data.marks);
      setAttendance(data.attendance);
      setReportCards(data.reportCards);
      setPromotions(data.promotions);
      setAnnouncements(data.announcements.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setNotifications(data.notifications.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      setAssessmentConfigs(data.assessmentConfigs);
      setParentLinks(links);
      setSettings(sys);
    } catch (err) {
      let msg = 'Unable to load records from Firestore.';
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          msg = parsed.error || msg;
        } catch {
          msg = err.message;
        }
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [authReady, profile, effectiveRole, previewScope]);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  useEffect(() => {
    if (authReady && profile) {
      refreshData();
    }
  }, [authReady, profile, effectiveRole, previewScope, refreshData]);

  return (
    <DataContext.Provider
      value={{
        loading,
        error,
        regions,
        districts,
        years,
        terms,
        schools,
        classes,
        subjects,
        teachers,
        assignments,
        students,
        marks,
        attendance,
        reportCards,
        promotions,
        announcements,
        notifications,
        assessmentConfigs,
        parentLinks,
        settings,
        refreshData,
        refreshSettings,
        scopedSchoolId,
        scopedRegionId,
        scopedDistrictId,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export function useData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
