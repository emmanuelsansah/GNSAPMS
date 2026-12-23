import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
  QueryConstraint,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  AcademicYearRecord,
  AnnouncementRecord,
  AssessmentConfigRecord,
  AttendanceRecord,
  AuditLogRecord,
  DistrictRecord,
  GHANA_REGIONS,
  MarkEntryRecord,
  NotificationRecord,
  ParentLinkRecord,
  PromotionRecord,
  RegionRecord,
  ReportCardRecord,
  ReportVerificationRecord,
  SAMPLE_GRADING_BANDS,
  SAMPLE_KG_RATINGS,
  SchoolClassRecord,
  SchoolRecord,
  StudentRecord,
  SubjectRecord,
  SystemSettingsRecord,
  TeacherAssignmentRecord,
  TeacherRecord,
  TermRecord,
  UserProfile,
  DEFAULT_SYSTEM_SETTINGS,
} from '../types/gnsapms';
import { computeClassStandings, computeSimpleChecksum, maskStudentInitials, resolveGrade } from './academicEngine';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function nowIso(): string {
  return new Date().toISOString();
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) clean[k] = v;
  });
  return clean;
}

export async function safeGetDocs<T>(
  collectionName: string,
  constraints: QueryConstraint[] = [],
  maxDocs = 200
): Promise<T[]> {
  try {
    const q = query(collection(db, collectionName), ...constraints, limit(maxDocs));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), id: d.id } as T));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function safeGetDoc<T>(collectionName: string, docId: string): Promise<T | null> {
  try {
    const snap = await getDoc(doc(db, collectionName, docId));
    return snap.exists() ? ({ ...snap.data(), id: snap.id } as T) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${collectionName}/${docId}`);
  }
}

export async function safeSetDoc(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>
): Promise<void> {
  try {
    await setDoc(doc(db, collectionName, docId), stripUndefined(data));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${docId}`);
  }
}

export async function safeDeleteDoc(collectionName: string, docId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

export async function logAudit(params: {
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  schoolId?: string;
  regionId?: string;
  districtId?: string;
  summary: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('aud');
  const record: AuditLogRecord = {
    id,
    actorUid: user.uid,
    actorEmail: user.email || '',
    actorRole: params.actorRole,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    schoolId: params.schoolId,
    regionId: params.regionId,
    districtId: params.districtId,
    summary: params.summary.slice(0, 390),
    createdAt: nowIso(),
  };
  await safeSetDoc('auditLogs', id, record as unknown as Record<string, unknown>);
}

export async function createNotification(params: {
  targetUserId?: string;
  targetRole?: string;
  schoolId?: string;
  regionId?: string;
  districtId?: string;
  title: string;
  message: string;
  category: NotificationRecord['category'];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const id = makeId('ntf');
  const record: NotificationRecord = {
    id,
    ...params,
    read: false,
    createdBy: user.uid,
    createdAt: nowIso(),
  };
  await safeSetDoc('notifications', id, record as unknown as Record<string, unknown>);
}

export async function loadScopedData(profile: UserProfile, effectiveRole: string) {
  const regionConstraints: QueryConstraint[] = [];
  const districtConstraints: QueryConstraint[] = [];
  const schoolConstraints: QueryConstraint[] = [];
  const studentConstraints: QueryConstraint[] = [];
  const staffSchoolConstraints: QueryConstraint[] = [];

  if (effectiveRole === 'regional_director' && profile.regionId) {
    schoolConstraints.push(where('regionId', '==', profile.regionId));
    studentConstraints.push(where('regionId', '==', profile.regionId));
    staffSchoolConstraints.push(where('regionId', '==', profile.regionId));
  } else if (effectiveRole === 'district_director' && profile.districtId) {
    schoolConstraints.push(where('districtId', '==', profile.districtId));
    studentConstraints.push(where('districtId', '==', profile.districtId));
    staffSchoolConstraints.push(where('districtId', '==', profile.districtId));
  } else if (['headteacher', 'class_teacher', 'subject_teacher'].includes(effectiveRole) && profile.schoolId) {
    schoolConstraints.push(where('id', '==', profile.schoolId));
    studentConstraints.push(where('schoolId', '==', profile.schoolId));
    staffSchoolConstraints.push(where('schoolId', '==', profile.schoolId));
  } else if (effectiveRole === 'parent') {
    schoolConstraints.push(where('status', '==', 'Approved'));
    studentConstraints.push(where('linkedParentUid', '==', profile.uid));
  } else if (effectiveRole === 'student') {
    schoolConstraints.push(where('status', '==', 'Approved'));
    studentConstraints.push(where('studentUid', '==', profile.uid));
  }

  const isSchoolOrAbove = !['parent', 'student', 'pending_user'].includes(effectiveRole);

  const [regions, districts, years, terms, schools, students] = await Promise.all([
    safeGetDocs<RegionRecord>('regions', regionConstraints, 30),
    safeGetDocs<DistrictRecord>('districts', districtConstraints, 150),
    safeGetDocs<AcademicYearRecord>('academicYears', [], 30),
    safeGetDocs<TermRecord>('terms', [], 60),
    safeGetDocs<SchoolRecord>('schools', schoolConstraints, 200),
    effectiveRole === 'pending_user'
      ? Promise.resolve([] as StudentRecord[])
      : safeGetDocs<StudentRecord>('students', studentConstraints, 300),
  ]);

  const [classes, subjects, teachers, assignments, marks, attendance, reportCards, promotions, announcements, notifications, assessmentConfigs] =
    isSchoolOrAbove
      ? await Promise.all([
          safeGetDocs<SchoolClassRecord>('classes', staffSchoolConstraints, 200),
          safeGetDocs<SubjectRecord>('subjects', staffSchoolConstraints, 200),
          safeGetDocs<TeacherRecord>('teachers', staffSchoolConstraints, 200),
          safeGetDocs<TeacherAssignmentRecord>('teacherAssignments', staffSchoolConstraints, 250),
          safeGetDocs<MarkEntryRecord>('marks', staffSchoolConstraints, 400),
          safeGetDocs<AttendanceRecord>('attendance', staffSchoolConstraints, 400),
          safeGetDocs<ReportCardRecord>('reportCards', staffSchoolConstraints, 250),
          safeGetDocs<PromotionRecord>('promotions', staffSchoolConstraints, 200),
          safeGetDocs<AnnouncementRecord>('announcements', [], 50),
          safeGetDocs<NotificationRecord>('notifications', [], 60),
          safeGetDocs<AssessmentConfigRecord>('assessmentConfigs', staffSchoolConstraints, 60),
        ])
      : await Promise.all([
          Promise.resolve([] as SchoolClassRecord[]),
          Promise.resolve([] as SubjectRecord[]),
          Promise.resolve([] as TeacherRecord[]),
          Promise.resolve([] as TeacherAssignmentRecord[]),
          Promise.resolve([] as MarkEntryRecord[]),
          Promise.resolve([] as AttendanceRecord[]),
          effectiveRole === 'parent'
            ? safeGetDocs<ReportCardRecord>('reportCards', [where('linkedParentUid', '==', profile.uid), where('status', '==', 'published')], 50)
            : effectiveRole === 'student'
              ? safeGetDocs<ReportCardRecord>('reportCards', [where('studentUid', '==', profile.uid), where('status', '==', 'published')], 50)
              : Promise.resolve([] as ReportCardRecord[]),
          Promise.resolve([] as PromotionRecord[]),
          safeGetDocs<AnnouncementRecord>('announcements', [where('scope', '==', 'national')], 30),
          safeGetDocs<NotificationRecord>('notifications', [where('targetUserId', '==', profile.uid)], 30),
          Promise.resolve([] as AssessmentConfigRecord[]),
        ]);

  return {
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
  };
}

export async function loadParentLinksForRole(profile: UserProfile, effectiveRole: string): Promise<ParentLinkRecord[]> {
  if (['super_admin', 'minister', 'ges_hq'].includes(effectiveRole)) {
    return safeGetDocs<ParentLinkRecord>('parentLinks', [], 100);
  }
  if (effectiveRole === 'headteacher' && profile.schoolId) {
    return safeGetDocs<ParentLinkRecord>('parentLinks', [where('schoolId', '==', profile.schoolId)], 100);
  }
  if (effectiveRole === 'parent') {
    return safeGetDocs<ParentLinkRecord>('parentLinks', [where('parentUid', '==', profile.uid)], 50);
  }
  return [];
}

export async function loadSystemSettings(): Promise<SystemSettingsRecord> {
  try {
    const existing = await safeGetDoc<SystemSettingsRecord>('systemSettings', 'global');
    return existing || DEFAULT_SYSTEM_SETTINGS;
  } catch {
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

export async function loadPublicVerification(refCode: string): Promise<ReportVerificationRecord | null> {
  const clean = refCode.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'reportVerifications', clean));
    return snap.exists() ? (snap.data() as ReportVerificationRecord) : null;
  } catch {
    return null;
  }
}

/**
 * Explicit one-time demonstration dataset initialization triggered ONLY by the Super Admin.
 * Populates the 16 official Ghanaian regions plus clearly labeled demonstration districts,
 * schools, academic calendar, classes, subjects, teachers, students, marks, attendance,
 * report cards, public verification records, and audit log entries.
 */
export async function seedDemonstrationData(actorRole: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Must be signed in as Super Administrator to load demonstration data.');
  const ts = nowIso();

  const batch1 = writeBatch(db);

  // 1. System settings
  const sysSettings: SystemSettingsRecord = {
    ...DEFAULT_SYSTEM_SETTINGS,
    updatedBy: user.uid,
    updatedAt: ts,
  };
  batch1.set(doc(db, 'systemSettings', 'global'), stripUndefined(sysSettings as unknown as Record<string, unknown>));

  // 2. All 16 official Ghanaian regions
  GHANA_REGIONS.forEach((r) => {
    const rec: RegionRecord = {
      id: r.id,
      code: r.code,
      name: r.name,
      capital: r.capital,
      directorName: '',
      createdAt: ts,
    };
    batch1.set(doc(db, 'regions', r.id), stripUndefined(rec as unknown as Record<string, unknown>));
  });

  // 3. Demonstration districts (clearly flagged isDemo: true)
  const demoDistricts: DistrictRecord[] = [
    { id: 'dist-as-kumasi-demo', regionId: 'ashanti', code: 'AS-KMA', name: 'Kumasi Metro (Demo District)', type: 'Metropolitan', isDemo: true, createdAt: ts },
    { id: 'dist-as-ejisu-demo', regionId: 'ashanti', code: 'AS-EJS', name: 'Ejisu Municipal (Demo District)', type: 'Municipal', isDemo: true, createdAt: ts },
    { id: 'dist-ga-accra-demo', regionId: 'greater-accra', code: 'GA-AMA', name: 'Accra Metro (Demo District)', type: 'Metropolitan', isDemo: true, createdAt: ts },
    { id: 'dist-ce-cc-demo', regionId: 'central', code: 'CE-CCM', name: 'Cape Coast Metro (Demo District)', type: 'Metropolitan', isDemo: true, createdAt: ts },
    { id: 'dist-no-tamale-demo', regionId: 'northern', code: 'NO-TAM', name: 'Tamale Metro (Demo District)', type: 'Metropolitan', isDemo: true, createdAt: ts },
  ];
  demoDistricts.forEach((d) => batch1.set(doc(db, 'districts', d.id), stripUndefined(d as unknown as Record<string, unknown>)));

  // 4. Academic Years & Terms
  const years: AcademicYearRecord[] = [
    { id: 'ay-2025-2026', label: '2025/2026', startDate: '2025-09-09', endDate: '2026-07-24', isCurrent: false, createdAt: ts },
    { id: 'ay-2026-2027', label: '2026/2027', startDate: '2026-09-08', endDate: '2027-07-23', isCurrent: true, createdAt: ts },
  ];
  years.forEach((y) => batch1.set(doc(db, 'academicYears', y.id), stripUndefined(y as unknown as Record<string, unknown>)));

  const terms: TermRecord[] = [
    { id: 'term-2627-1', academicYearId: 'ay-2026-2027', name: 'Term 1', number: 1, startDate: '2026-09-08', endDate: '2026-12-18', reopeningDate: '2027-01-12', isCurrent: true, createdAt: ts },
    { id: 'term-2627-2', academicYearId: 'ay-2026-2027', name: 'Term 2', number: 2, startDate: '2027-01-12', endDate: '2027-04-16', reopeningDate: '2027-05-04', isCurrent: false, createdAt: ts },
    { id: 'term-2627-3', academicYearId: 'ay-2026-2027', name: 'Term 3', number: 3, startDate: '2027-05-04', endDate: '2027-07-23', reopeningDate: '2027-09-07', isCurrent: false, createdAt: ts },
  ];
  terms.forEach((t) => batch1.set(doc(db, 'terms', t.id), stripUndefined(t as unknown as Record<string, unknown>)));

  // 5. Demonstration Schools
  const schools: SchoolRecord[] = [
    {
      id: 'sch-as-001',
      schoolCode: 'GH-AS-001',
      name: 'Osei Tutu Model Basic School (Demo)',
      ownership: 'Public',
      level: 'KG, Primary & JHS',
      regionId: 'ashanti',
      districtId: 'dist-as-kumasi-demo',
      town: 'Kumasi',
      address: 'P.O. Box KS 1420, Kumasi, Ashanti Region',
      gpsLocation: 'AK-039-5028',
      email: 'demo.ashanti@example.edu.gh',
      phone: '+233 32 200 0101',
      headteacherName: 'Mrs. Abena Boateng (Demo)',
      registrationInfo: 'Demonstration Record — Not Official GES Accreditation',
      status: 'Approved',
      isDemo: true,
      createdBy: user.uid,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'sch-ga-001',
      schoolCode: 'GH-GA-001',
      name: 'Osu Unity Preparatory School (Demo)',
      ownership: 'Private',
      level: 'Primary & JHS',
      regionId: 'greater-accra',
      districtId: 'dist-ga-accra-demo',
      town: 'Accra',
      address: 'Oxford Street Corridor, Osu, Accra',
      gpsLocation: 'GA-102-8841',
      email: 'demo.accra@example.edu.gh',
      phone: '+233 30 200 0202',
      headteacherName: 'Mr. Kwesi Mensah (Demo)',
      registrationInfo: 'Demonstration Record — Not Official GES Accreditation',
      status: 'Approved',
      isDemo: true,
      createdBy: user.uid,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'sch-ce-001',
      schoolCode: 'GH-CE-001',
      name: 'Cape Coast Heritage Mission School (Demo)',
      ownership: 'Mission',
      level: 'KG, Primary & JHS',
      regionId: 'central',
      districtId: 'dist-ce-cc-demo',
      town: 'Cape Coast',
      address: 'Victoria Road, Cape Coast',
      gpsLocation: 'CC-014-3310',
      email: 'demo.central@example.edu.gh',
      phone: '+233 33 200 0303',
      headteacherName: 'Rev. Daniel Arthur (Demo)',
      registrationInfo: 'Demonstration Record — Not Official GES Accreditation',
      status: 'Approved',
      isDemo: true,
      createdBy: user.uid,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'sch-no-001',
      schoolCode: 'GH-NO-001',
      name: 'Savannah Ridge Basic School (Demo)',
      ownership: 'Public',
      level: 'Primary & JHS',
      regionId: 'northern',
      districtId: 'dist-no-tamale-demo',
      town: 'Tamale',
      address: 'Central Market Road, Tamale',
      gpsLocation: 'NT-021-4402',
      email: 'demo.northern@example.edu.gh',
      phone: '+233 37 200 0404',
      headteacherName: 'Hajia Mariama Fuseini (Demo)',
      registrationInfo: 'Pending Verification (Demonstration)',
      status: 'Pending',
      isDemo: true,
      createdBy: user.uid,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
  schools.forEach((s) => batch1.set(doc(db, 'schools', s.id), stripUndefined(s as unknown as Record<string, unknown>)));

  await batch1.commit();

  // Batch 2: Classes, Subjects, Teachers, Assessment Configs, Students
  const batch2 = writeBatch(db);

  const classes: SchoolClassRecord[] = [
    { id: 'cls-as-kg1', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', name: 'KG1 A', level: 'KG1', stream: 'A', stage: 'KG', academicYearId: 'ay-2026-2027', classTeacherId: 'tch-as-01', capacity: 35, isDemo: true, createdAt: ts },
    { id: 'cls-as-p4a', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', name: 'Primary 4A', level: 'Primary 4', stream: 'A', stage: 'Primary', academicYearId: 'ay-2026-2027', classTeacherId: 'tch-as-02', capacity: 40, isDemo: true, createdAt: ts },
    { id: 'cls-as-jhs2a', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', name: 'JHS 2A', level: 'JHS 2', stream: 'A', stage: 'JHS', academicYearId: 'ay-2026-2027', classTeacherId: 'tch-as-03', capacity: 42, isDemo: true, createdAt: ts },
    { id: 'cls-ga-p4a', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo', name: 'Primary 4A', level: 'Primary 4', stream: 'A', stage: 'Primary', academicYearId: 'ay-2026-2027', capacity: 35, isDemo: true, createdAt: ts },
    { id: 'cls-ce-jhs2a', schoolId: 'sch-ce-001', regionId: 'central', districtId: 'dist-ce-cc-demo', name: 'JHS 2A', level: 'JHS 2', stream: 'A', stage: 'JHS', academicYearId: 'ay-2026-2027', capacity: 38, isDemo: true, createdAt: ts },
  ];
  classes.forEach((c) => batch2.set(doc(db, 'classes', c.id), stripUndefined(c as unknown as Record<string, unknown>)));

  const subjects: SubjectRecord[] = [
    { id: 'sub-as-eng', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'ENG', name: 'English Language', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-as-math', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'MATH', name: 'Mathematics', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-as-sci', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'SCI', name: 'Science', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-as-owop', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'OWOP', name: 'Our World & Our People', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-as-rme', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'RME', name: 'Religious & Moral Education', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-as-comp', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'COMP', name: 'Computing', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: false, isDemo: true, createdAt: ts },
    { id: 'sub-as-kg-ll', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', code: 'KG-LL', name: 'Language & Literacy', stage: 'KG', assessmentMethod: 'competency', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-ga-math', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo', code: 'MATH', name: 'Mathematics', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
    { id: 'sub-ga-eng', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo', code: 'ENG', name: 'English Language', stage: 'Primary', assessmentMethod: 'numeric', active: true, isCore: true, isDemo: true, createdAt: ts },
  ];
  subjects.forEach((s) => batch2.set(doc(db, 'subjects', s.id), stripUndefined(s as unknown as Record<string, unknown>)));

  const teachers: TeacherRecord[] = [
    { id: 'tch-as-01', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', staffId: 'STF-AS-101', fullName: 'Ms. Efua Osei (Demo)', email: 'efua.osei@example.edu.gh', phone: '+233 24 000 1001', gender: 'Female', roleType: 'class_teacher', qualification: 'B.Ed Early Childhood', status: 'Active', isDemo: true, createdAt: ts },
    { id: 'tch-as-02', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', staffId: 'STF-AS-102', fullName: 'Mr. Yaw Owusu (Demo)', email: 'yaw.owusu@example.edu.gh', phone: '+233 24 000 1002', gender: 'Male', roleType: 'class_teacher', qualification: 'B.Ed Basic Education', status: 'Active', isDemo: true, createdAt: ts },
    { id: 'tch-as-03', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', staffId: 'STF-AS-103', fullName: 'Mrs. Akosua Darko (Demo)', email: 'akosua.darko@example.edu.gh', phone: '+233 24 000 1003', gender: 'Female', roleType: 'subject_teacher', qualification: 'B.Sc Mathematics Education', status: 'Active', isDemo: true, createdAt: ts },
    { id: 'tch-ga-01', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo', staffId: 'STF-GA-201', fullName: 'Mr. Tetteh Quarshie (Demo)', email: 'tetteh.q@example.edu.gh', phone: '+233 24 000 2001', gender: 'Male', roleType: 'class_teacher', qualification: 'B.Ed Primary Education', status: 'Active', isDemo: true, createdAt: ts },
    { id: 'tch-ce-01', schoolId: 'sch-ce-001', regionId: 'central', districtId: 'dist-ce-cc-demo', staffId: 'STF-CE-301', fullName: 'Ms. Araba Paintsil (Demo)', email: 'araba.p@example.edu.gh', phone: '+233 24 000 3001', gender: 'Female', roleType: 'class_teacher', qualification: 'B.Ed JHS Science', status: 'Active', isDemo: true, createdAt: ts },
  ];
  teachers.forEach((t) => batch2.set(doc(db, 'teachers', t.id), stripUndefined(t as unknown as Record<string, unknown>)));

  const configs: AssessmentConfigRecord[] = [
    {
      id: 'cfg-as-primary',
      schoolId: 'sch-as-001',
      regionId: 'ashanti',
      districtId: 'dist-as-kumasi-demo',
      stage: 'Primary',
      classAssessmentWeight: 50,
      examWeight: 50,
      passMark: 50,
      rankingMethod: 'competition',
      gradingBands: SAMPLE_GRADING_BANDS,
      kgRatings: SAMPLE_KG_RATINGS,
      isSample: true,
      updatedAt: ts,
    },
    {
      id: 'cfg-as-jhs',
      schoolId: 'sch-as-001',
      regionId: 'ashanti',
      districtId: 'dist-as-kumasi-demo',
      stage: 'JHS',
      classAssessmentWeight: 50,
      examWeight: 50,
      passMark: 50,
      rankingMethod: 'competition',
      gradingBands: SAMPLE_GRADING_BANDS,
      kgRatings: SAMPLE_KG_RATINGS,
      isSample: true,
      updatedAt: ts,
    },
  ];
  configs.forEach((c) => batch2.set(doc(db, 'assessmentConfigs', c.id), stripUndefined(c as unknown as Record<string, unknown>)));

  // 7 Demo Students in Primary 4A (Ashanti) + 3 in Accra/Central for multi-region comparison
  const students: StudentRecord[] = [
    { id: 'stu-as-001', admissionNumber: 'OTM-2026-001', fullName: 'Ama Serwaa Mensah', gender: 'Female', dateOfBirth: '2016-04-12', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', schoolId: 'sch-as-001', classId: 'cls-as-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mr. Kofi Mensah', guardianPhone: '+233 24 111 0001', admissionDate: '2022-09-12', status: 'Active', conduct: 'Respectful, attentive, and collaborates well with peers.', talentInterests: 'Debating, Reading, Athletics', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-as-002', admissionNumber: 'OTM-2026-002', fullName: 'Kwadwo Boateng Asante', gender: 'Male', dateOfBirth: '2016-07-03', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', schoolId: 'sch-as-001', classId: 'cls-as-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mrs. Yaa Asante', guardianPhone: '+233 24 111 0002', admissionDate: '2022-09-12', status: 'Active', conduct: 'Polite and consistent in completing class exercises.', talentInterests: 'Football, Mathematics Club', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-as-003', admissionNumber: 'OTM-2026-003', fullName: 'Akua Frema Ofori', gender: 'Female', dateOfBirth: '2016-02-19', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', schoolId: 'sch-as-001', classId: 'cls-as-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mr. Samuel Ofori', guardianPhone: '+233 24 111 0003', admissionDate: '2022-09-12', status: 'Active', conduct: 'Helpful and displays strong leadership in group tasks.', talentInterests: 'Choir, Creative Arts', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-as-004', admissionNumber: 'OTM-2026-004', fullName: 'Yaw Adu Gyamfi', gender: 'Male', dateOfBirth: '2015-11-28', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', schoolId: 'sch-as-001', classId: 'cls-as-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mrs. Comfort Gyamfi', guardianPhone: '+233 24 111 0004', admissionDate: '2022-09-12', status: 'Active', conduct: 'Courteous and punctual; encouraged to ask more questions.', talentInterests: 'Drumming, Science Projects', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-as-005', admissionNumber: 'OTM-2026-005', fullName: 'Abena Pokuaa Agyei', gender: 'Female', dateOfBirth: '2016-08-05', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', schoolId: 'sch-as-001', classId: 'cls-as-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mr. Emmanuel Agyei', guardianPhone: '+233 24 111 0005', admissionDate: '2022-09-12', status: 'Active', conduct: 'Calm and orderly in class activities.', talentInterests: 'Drawing, Story Writing', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-ga-001', admissionNumber: 'OUP-2026-001', fullName: 'Nii Armah Lartey', gender: 'Male', dateOfBirth: '2016-03-14', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo', schoolId: 'sch-ga-001', classId: 'cls-ga-p4a', academicYearId: 'ay-2026-2027', guardianName: 'Mrs. Naomi Lartey', guardianPhone: '+233 24 222 0001', admissionDate: '2023-01-10', status: 'Active', conduct: 'Diligent and respectful.', talentInterests: 'Robotics, Chess', isDemo: true, createdAt: ts, updatedAt: ts },
    { id: 'stu-ce-001', admissionNumber: 'CHM-2026-001', fullName: 'Esi Mensimah Quaye', gender: 'Female', dateOfBirth: '2013-06-21', regionId: 'central', districtId: 'dist-ce-cc-demo', schoolId: 'sch-ce-001', classId: 'cls-ce-jhs2a', academicYearId: 'ay-2026-2027', guardianName: 'Mr. Joseph Quaye', guardianPhone: '+233 24 333 0001', admissionDate: '2021-09-14', status: 'Active', conduct: 'Exemplary discipline and peer mentoring.', talentInterests: 'Science Quiz, Literature', isDemo: true, createdAt: ts, updatedAt: ts },
  ];
  students.forEach((st) => batch2.set(doc(db, 'students', st.id), stripUndefined(st as unknown as Record<string, unknown>)));

  // Assignment
  const assignments: TeacherAssignmentRecord[] = [
    { id: 'asg-as-01', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', teacherId: 'tch-as-02', classId: 'cls-as-p4a', subjectId: 'sub-as-math', academicYearId: 'ay-2026-2027', isClassTeacher: true, isDemo: true, createdAt: ts },
    { id: 'asg-as-02', schoolId: 'sch-as-001', regionId: 'ashanti', districtId: 'dist-as-kumasi-demo', teacherId: 'tch-as-03', classId: 'cls-as-jhs2a', subjectId: 'sub-as-math', academicYearId: 'ay-2026-2027', isClassTeacher: false, isDemo: true, createdAt: ts },
  ];
  assignments.forEach((a) => batch2.set(doc(db, 'teacherAssignments', a.id), stripUndefined(a as unknown as Record<string, unknown>)));

  await batch2.commit();

  // Batch 3: Marks for Primary 4A (notice tie between stu-as-001 & stu-as-003 demoing competition ranking 1st, 1st, 3rd!)
  const batch3 = writeBatch(db);
  const p4Subjects = subjects.filter((s) => s.schoolId === 'sch-as-001' && s.stage === 'Primary');
  const p4Students = students.filter((s) => s.classId === 'cls-as-p4a');

  const scoreMatrix: Record<string, Array<[number, number]>> = {
    'stu-as-001': [[44, 44], [43, 42], [41, 40], [42, 41], [45, 43], [40, 40]], // avg 83.5 (tied 1st!)
    'stu-as-002': [[38, 36], [42, 39], [39, 37], [37, 35], [40, 38], [39, 37]], // avg 76.2 (3rd)
    'stu-as-003': [[44, 44], [43, 42], [41, 40], [42, 41], [45, 43], [40, 40]], // avg 83.5 (tied 1st!)
    'stu-as-004': [[31, 29], [28, 25], [30, 28], [33, 30], [34, 32], [29, 27]], // avg 59.3 (4th)
    'stu-as-005': [[22, 18], [24, 19], [25, 20], [28, 22], [30, 24], [21, 19]], // avg 45.3 (5th - Needs Support)
  };

  const generatedMarks: MarkEntryRecord[] = [];
  p4Students.forEach((st) => {
    const scores = scoreMatrix[st.id] || [];
    p4Subjects.forEach((sub, idx) => {
      const [clsScore, exmScore] = scores[idx] || [30, 30];
      const total = clsScore + exmScore;
      const graded = resolveGrade(total, SAMPLE_GRADING_BANDS);
      const id = `mk-${st.id}-${sub.id}-t1`;
      const mk: MarkEntryRecord = {
        id,
        schoolId: 'sch-as-001',
        regionId: 'ashanti',
        districtId: 'dist-as-kumasi-demo',
        academicYearId: 'ay-2026-2027',
        termId: 'term-2627-1',
        classId: 'cls-as-p4a',
        subjectId: sub.id,
        studentId: st.id,
        classScore: clsScore,
        examScore: exmScore,
        totalScore: total,
        grade: graded.grade,
        remark: graded.remark,
        status: 'approved',
        enteredBy: user.uid,
        approvedBy: user.uid,
        isDemo: true,
        createdAt: ts,
        updatedAt: ts,
      };
      generatedMarks.push(mk);
      batch3.set(doc(db, 'marks', id), stripUndefined(mk as unknown as Record<string, unknown>));
    });
  });

  // Accra demo marks for regional comparison chart
  const accraMk1: MarkEntryRecord = {
    id: 'mk-ga-001-math-t1', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo',
    academicYearId: 'ay-2026-2027', termId: 'term-2627-1', classId: 'cls-ga-p4a', subjectId: 'sub-ga-math',
    studentId: 'stu-ga-001', classScore: 41, examScore: 40, totalScore: 81, grade: '1 (A)', remark: 'Excellent performance. Keep up the good work.',
    status: 'approved', enteredBy: user.uid, approvedBy: user.uid, isDemo: true, createdAt: ts, updatedAt: ts,
  };
  const accraMk2: MarkEntryRecord = {
    id: 'mk-ga-001-eng-t1', schoolId: 'sch-ga-001', regionId: 'greater-accra', districtId: 'dist-ga-accra-demo',
    academicYearId: 'ay-2026-2027', termId: 'term-2627-1', classId: 'cls-ga-p4a', subjectId: 'sub-ga-eng',
    studentId: 'stu-ga-001', classScore: 39, examScore: 38, totalScore: 77, grade: '2 (B+)', remark: 'Very good performance. Continue working hard.',
    status: 'approved', enteredBy: user.uid, approvedBy: user.uid, isDemo: true, createdAt: ts, updatedAt: ts,
  };
  batch3.set(doc(db, 'marks', accraMk1.id), stripUndefined(accraMk1 as unknown as Record<string, unknown>));
  batch3.set(doc(db, 'marks', accraMk2.id), stripUndefined(accraMk2 as unknown as Record<string, unknown>));

  // Attendance records (5 school days sample)
  const attDates = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'];
  const generatedAtt: AttendanceRecord[] = [];
  p4Students.forEach((st, sIdx) => {
    attDates.forEach((date, dIdx) => {
      const status = (sIdx === 4 && dIdx === 2) || (sIdx === 3 && dIdx === 4) ? 'absent' : (sIdx === 1 && dIdx === 1) ? 'late' : 'present';
      const id = `att-${st.id}-${date}`;
      const rec: AttendanceRecord = {
        id,
        schoolId: 'sch-as-001',
        regionId: 'ashanti',
        districtId: 'dist-as-kumasi-demo',
        academicYearId: 'ay-2026-2027',
        termId: 'term-2627-1',
        classId: 'cls-as-p4a',
        studentId: st.id,
        date,
        status,
        recordedBy: user.uid,
        isDemo: true,
        createdAt: ts,
      };
      generatedAtt.push(rec);
      batch3.set(doc(db, 'attendance', id), stripUndefined(rec as unknown as Record<string, unknown>));
    });
  });

  await batch3.commit();

  // Batch 4: Pre-generate published report cards + public verification records + announcement + audit log
  const batch4 = writeBatch(db);
  const standings = computeClassStandings({
    students: p4Students,
    subjects: p4Subjects,
    marks: generatedMarks,
    attendance: generatedAtt,
    rankingMethod: 'competition',
    gradingBands: SAMPLE_GRADING_BANDS,
    passMark: 50,
  });

  standings.forEach((stnd, idx) => {
    const stu = p4Students.find((x) => x.id === stnd.studentId)!;
    const refCode = `GNS-AS001-T1-DEMO0${idx + 1}`;
    const rcId = `rc-${stu.id}-t1`;
    const rc: ReportCardRecord = {
      id: rcId,
      refCode,
      schoolId: 'sch-as-001',
      regionId: 'ashanti',
      districtId: 'dist-as-kumasi-demo',
      academicYearId: 'ay-2026-2027',
      termId: 'term-2627-1',
      classId: 'cls-as-p4a',
      studentId: stu.id,
      studentName: stu.fullName,
      admissionNumber: stu.admissionNumber,
      className: 'Primary 4A',
      schoolName: 'Osei Tutu Model Basic School (Demo)',
      schoolAddress: 'P.O. Box KS 1420, Kumasi, Ashanti Region',
      schoolContact: '+233 32 200 0101  |  demo.ashanti@example.edu.gh',
      academicYearLabel: '2026/2027',
      termName: 'Term 1',
      educationalLevel: 'Primary',
      nextTermDate: '2027-01-12',
      position: stnd.overallPosition,
      classSize: standings.length,
      rankingMethod: 'competition',
      totalMarks: stnd.totalMarks,
      maxMarks: stnd.maxMarks,
      averageScore: stnd.averageScore,
      subjectsPassed: stnd.subjectsPassed,
      subjectsNeedingImprovement: stnd.subjectsNeedingImprovement,
      attendanceTotalDays: stnd.attendanceTotalDays,
      attendancePresent: stnd.attendancePresent,
      attendanceAbsent: stnd.attendanceAbsent,
      attendancePercentage: stnd.attendancePercentage,
      promotedTo: 'Pending Term 3 review',
      talentInterests: stu.talentInterests || '',
      conduct: stu.conduct || '',
      classTeacherRemark: stnd.overallRemark,
      headteacherRemark: 'Keep striving for steady academic progress.',
      overallRemark: stnd.overallRemark,
      rows: stnd.rows,
      status: 'published',
      version: 1,
      issuedBy: user.uid,
      approvedBy: user.uid,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts,
    };
    batch4.set(doc(db, 'reportCards', rcId), stripUndefined(rc as unknown as Record<string, unknown>));

    const ver: ReportVerificationRecord = {
      refCode,
      schoolId: 'sch-as-001',
      schoolName: 'Osei Tutu Model Basic School (Demo)',
      maskedInitials: maskStudentInitials(stu.fullName),
      academicYearLabel: '2026/2027',
      termName: 'Term 1',
      status: 'published',
      checksum: computeSimpleChecksum(`${refCode}:${stnd.totalMarks}:${stnd.averageScore}`),
      issuedAt: ts,
    };
    batch4.set(doc(db, 'reportVerifications', refCode), stripUndefined(ver as unknown as Record<string, unknown>));
  });

  const ann: AnnouncementRecord = {
    id: 'ann-demo-welcome',
    scope: 'national',
    title: 'Demonstration Dataset Initialized — Term 1 (2026/2027)',
    body: 'Sample schools, districts, classes, students, approved marks, and verified report cards have been loaded strictly for demonstration and workflow testing. These records do not represent official Ministry of Education or GES data.',
    publishedBy: user.uid,
    publishedByName: user.displayName || 'Super Administrator',
    createdAt: ts,
  };
  batch4.set(doc(db, 'announcements', ann.id), stripUndefined(ann as unknown as Record<string, unknown>));

  const audit: AuditLogRecord = {
    id: makeId('aud'),
    actorUid: user.uid,
    actorEmail: user.email || '',
    actorRole,
    action: 'DEMO_DATA_SEEDED',
    entityType: 'system',
    summary: 'Initialized 16 Ghanaian regions and clearly labeled demonstration schools, Primary 4A marks, and report cards.',
    createdAt: ts,
  };
  batch4.set(doc(db, 'auditLogs', audit.id), stripUndefined(audit as unknown as Record<string, unknown>));

  await batch4.commit();
}
