export type UserRole =
  | 'super_admin'
  | 'minister'
  | 'ges_hq'
  | 'regional_director'
  | 'district_director'
  | 'headteacher'
  | 'class_teacher'
  | 'subject_teacher'
  | 'parent'
  | 'student'
  | 'pending_user';

export type EducationalStage = 'KG' | 'Primary' | 'JHS';
export type RankingMethod = 'competition' | 'dense' | 'sequential';
export type MarkStatus = 'draft' | 'submitted' | 'under_review' | 'approved' | 'locked';
export type SchoolStatus = 'Pending' | 'Under Review' | 'Approved' | 'Rejected' | 'Suspended';
export type SchoolOwnership = 'Public' | 'Private' | 'Mission' | 'Other';
export type SchoolLevel =
  | 'KG Only'
  | 'Primary Only'
  | 'JHS Only'
  | 'KG & Primary'
  | 'Primary & JHS'
  | 'KG, Primary & JHS';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type ReportStatus = 'draft' | 'approved' | 'published';
export type PromotionDecision = 'pending' | 'promote' | 'repeat' | 'graduate';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'active' | 'suspended' | 'pending';
  regionId?: string;
  districtId?: string;
  schoolId?: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegionRecord {
  id: string;
  code: string;
  name: string;
  capital: string;
  directorName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DistrictRecord {
  id: string;
  regionId: string;
  code: string;
  name: string;
  type: 'Metropolitan' | 'Municipal' | 'District';
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface SchoolRecord {
  id: string;
  schoolCode: string;
  name: string;
  ownership: SchoolOwnership;
  level: SchoolLevel;
  regionId: string;
  districtId: string;
  town: string;
  address?: string;
  gpsLocation?: string;
  email?: string;
  phone?: string;
  headteacherName?: string;
  logoUrl?: string;
  registrationInfo?: string;
  status: SchoolStatus;
  isDemo?: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicYearRecord {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TermRecord {
  id: string;
  academicYearId: string;
  name: string;
  number: number;
  startDate?: string;
  endDate?: string;
  reopeningDate?: string;
  isCurrent: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface SchoolClassRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  name: string;
  level: string;
  stream?: string;
  stage: EducationalStage;
  academicYearId: string;
  classTeacherId?: string;
  capacity?: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface SubjectRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  code: string;
  name: string;
  stage: EducationalStage;
  assessmentMethod: 'numeric' | 'competency' | 'practical' | 'oral';
  active: boolean;
  isCore?: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TeacherRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  staffId: string;
  fullName: string;
  email?: string;
  phone?: string;
  gender: 'Male' | 'Female';
  roleType: 'class_teacher' | 'subject_teacher' | 'headteacher';
  qualification?: string;
  userId?: string;
  status: 'Active' | 'On Leave' | 'Transferred' | 'Inactive';
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TeacherAssignmentRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  teacherId: string;
  classId: string;
  subjectId?: string;
  academicYearId: string;
  isClassTeacher: boolean;
  isDemo?: boolean;
  createdAt: string;
}

export interface StudentRecord {
  id: string;
  admissionNumber: string;
  fullName: string;
  gender: 'Male' | 'Female';
  dateOfBirth?: string;
  photoUrl?: string;
  regionId: string;
  districtId: string;
  schoolId: string;
  classId: string;
  academicYearId: string;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  emergencyContact?: string;
  admissionDate?: string;
  status: 'Active' | 'Transferred' | 'Withdrawn' | 'Graduated';
  linkedParentUid?: string;
  studentUid?: string;
  conduct?: string;
  talentInterests?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GradingBand {
  grade: string;
  minScore: number;
  maxScore: number;
  remark: string;
  pass: boolean;
}

export interface AssessmentConfigRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  stage: EducationalStage;
  classAssessmentWeight: number;
  examWeight: number;
  passMark: number;
  rankingMethod: RankingMethod;
  gradingBands: GradingBand[];
  kgRatings: string[];
  remarksTemplates?: {
    excellent: string;
    veryGood: string;
    good: string;
    average: string;
    needsImprovement: string;
  };
  isSample?: boolean;
  updatedAt: string;
}

export interface MarkEntryRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  academicYearId: string;
  termId: string;
  classId: string;
  subjectId: string;
  studentId: string;
  classScore?: number;
  examScore?: number;
  totalScore?: number;
  grade?: string;
  remark?: string;
  competencyRating?: string;
  observationNote?: string;
  status: MarkStatus;
  enteredBy: string;
  approvedBy?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  academicYearId: string;
  termId: string;
  classId: string;
  studentId: string;
  date: string;
  status: AttendanceStatus;
  note?: string;
  recordedBy: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ReportCardRow {
  subjectId: string;
  subjectName: string;
  classScore: number;
  examScore: number;
  totalScore: number;
  grade: string;
  subjectPosition: string;
  remark: string;
  competencyRating?: string;
  incomplete?: boolean;
}

export interface ReportCardRecord {
  id: string;
  refCode: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  academicYearId: string;
  termId: string;
  classId: string;
  studentId: string;
  studentName?: string;
  admissionNumber?: string;
  className?: string;
  schoolName?: string;
  schoolAddress?: string;
  schoolContact?: string;
  academicYearLabel?: string;
  termName?: string;
  educationalLevel?: string;
  nextTermDate?: string;
  position?: string;
  classSize?: number;
  rankingMethod?: RankingMethod;
  totalMarks?: number;
  maxMarks?: number;
  averageScore?: number;
  subjectsPassed?: number;
  subjectsNeedingImprovement?: number;
  attendanceTotalDays?: number;
  attendancePresent?: number;
  attendanceAbsent?: number;
  attendancePercentage?: number;
  promotedTo?: string;
  talentInterests?: string;
  conduct?: string;
  classTeacherRemark?: string;
  headteacherRemark?: string;
  overallRemark?: string;
  rows?: ReportCardRow[];
  status: ReportStatus;
  version: number;
  linkedParentUid?: string;
  studentUid?: string;
  issuedBy?: string;
  approvedBy?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportVerificationRecord {
  refCode: string;
  schoolId: string;
  schoolName: string;
  maskedInitials: string;
  academicYearLabel: string;
  termName: string;
  status: 'draft' | 'approved' | 'published' | 'revoked';
  checksum?: string;
  issuedAt: string;
}

export interface PromotionRecord {
  id: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  academicYearId: string;
  studentId: string;
  studentName?: string;
  fromClassId: string;
  fromClassName?: string;
  toClassId?: string;
  toClassName?: string;
  averageScore?: number;
  attendancePercentage?: number;
  decision: PromotionDecision;
  notes?: string;
  reviewedBy?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  targetUserId?: string;
  targetRole?: string;
  schoolId?: string;
  regionId?: string;
  districtId?: string;
  title: string;
  message: string;
  category: 'school' | 'marks' | 'report' | 'term' | 'announcement' | 'security';
  read: boolean;
  createdBy: string;
  createdAt: string;
}

export interface AnnouncementRecord {
  id: string;
  schoolId?: string;
  regionId?: string;
  districtId?: string;
  scope: 'national' | 'region' | 'district' | 'school';
  title: string;
  body: string;
  publishedBy: string;
  publishedByName?: string;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail?: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  schoolId?: string;
  regionId?: string;
  districtId?: string;
  summary: string;
  createdAt: string;
}

export interface ParentLinkRecord {
  id: string;
  parentUid: string;
  parentEmail: string;
  parentName: string;
  schoolId: string;
  regionId: string;
  districtId: string;
  studentId?: string;
  admissionNumber: string;
  relationship: string;
  status: 'pending' | 'approved' | 'rejected';
  verifiedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SystemSettingsRecord {
  id: string;
  systemName: string;
  shortName: string;
  demoLabelEnabled: boolean;
  footerText: string;
  coatOfArmsUrl?: string;
  ministryLogoUrl?: string;
  gesLogoUrl?: string;
  naccaLogoUrl?: string;
  showCoatOfArms?: boolean;
  showMinistryLogo?: boolean;
  showGesLogo?: boolean;
  showNaccaLogo?: boolean;
  smsProvider?: string;
  smsConfigured?: boolean;
  whatsappProvider?: string;
  whatsappConfigured?: boolean;
  updatedBy?: string;
  updatedAt: string;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Administrator',
  minister: 'Minister of Education',
  ges_hq: 'GES Headquarters Admin',
  regional_director: 'Regional Director',
  district_director: 'District Director',
  headteacher: 'School Headteacher',
  class_teacher: 'Class Teacher',
  subject_teacher: 'Subject Teacher',
  parent: 'Parent / Guardian',
  student: 'Student',
  pending_user: 'Pending Verification',
};

export const GHANA_REGIONS: Array<{ id: string; code: string; name: string; capital: string }> = [
  { id: 'ahafo', code: 'AH', name: 'Ahafo', capital: 'Goaso' },
  { id: 'ashanti', code: 'AS', name: 'Ashanti', capital: 'Kumasi' },
  { id: 'bono', code: 'BO', name: 'Bono', capital: 'Sunyani' },
  { id: 'bono-east', code: 'BE', name: 'Bono East', capital: 'Techiman' },
  { id: 'central', code: 'CE', name: 'Central', capital: 'Cape Coast' },
  { id: 'eastern', code: 'EA', name: 'Eastern', capital: 'Koforidua' },
  { id: 'greater-accra', code: 'GA', name: 'Greater Accra', capital: 'Accra' },
  { id: 'north-east', code: 'NE', name: 'North East', capital: 'Nalerigu' },
  { id: 'northern', code: 'NO', name: 'Northern', capital: 'Tamale' },
  { id: 'oti', code: 'OT', name: 'Oti', capital: 'Dambai' },
  { id: 'savannah', code: 'SA', name: 'Savannah', capital: 'Damongo' },
  { id: 'upper-east', code: 'UE', name: 'Upper East', capital: 'Bolgatanga' },
  { id: 'upper-west', code: 'UW', name: 'Upper West', capital: 'Wa' },
  { id: 'volta', code: 'VO', name: 'Volta', capital: 'Ho' },
  { id: 'western', code: 'WE', name: 'Western', capital: 'Sekondi-Takoradi' },
  { id: 'western-north', code: 'WN', name: 'Western North', capital: 'Sefwi Wiawso' },
];

export const DEFAULT_CLASS_LEVELS: Array<{ level: string; stage: EducationalStage }> = [
  { level: 'KG1', stage: 'KG' },
  { level: 'KG2', stage: 'KG' },
  { level: 'Primary 1', stage: 'Primary' },
  { level: 'Primary 2', stage: 'Primary' },
  { level: 'Primary 3', stage: 'Primary' },
  { level: 'Primary 4', stage: 'Primary' },
  { level: 'Primary 5', stage: 'Primary' },
  { level: 'Primary 6', stage: 'Primary' },
  { level: 'JHS 1', stage: 'JHS' },
  { level: 'JHS 2', stage: 'JHS' },
  { level: 'JHS 3', stage: 'JHS' },
];

export const SAMPLE_GRADING_BANDS: GradingBand[] = [
  { grade: '1 (A)', minScore: 80, maxScore: 100, remark: 'Excellent performance. Keep up the good work.', pass: true },
  { grade: '2 (B+)', minScore: 70, maxScore: 79.99, remark: 'Very good performance. Continue working hard.', pass: true },
  { grade: '3 (B)', minScore: 60, maxScore: 69.99, remark: 'Good performance. Aim higher next term.', pass: true },
  { grade: '4 (C+)', minScore: 55, maxScore: 59.99, remark: 'Credit level. Steady progress shown.', pass: true },
  { grade: '5 (C)', minScore: 50, maxScore: 54.99, remark: 'Fair performance. More effort is needed.', pass: true },
  { grade: '6 (D)', minScore: 40, maxScore: 49.99, remark: 'Developing understanding. Practice regularly.', pass: false },
  { grade: '7 (E)', minScore: 0, maxScore: 39.99, remark: 'Your performance requires improvement. Practice regularly and seek assistance.', pass: false },
];

export const SAMPLE_KG_RATINGS = [
  'Consistently Demonstrates',
  'Progressing Well',
  'Developing',
  'Needs Support',
];

export const DEFAULT_SUBJECT_TEMPLATES: Record<EducationalStage, Array<{ code: string; name: string; method: 'numeric' | 'competency' | 'practical' | 'oral'; isCore: boolean }>> = {
  KG: [
    { code: 'KG-LL', name: 'Language & Literacy', method: 'competency', isCore: true },
    { code: 'KG-NUM', name: 'Numeracy', method: 'competency', isCore: true },
    { code: 'KG-OWOP', name: 'Our World & Our People', method: 'competency', isCore: true },
    { code: 'KG-CA', name: 'Creative Arts', method: 'practical', isCore: true },
    { code: 'KG-PE', name: 'Physical Development', method: 'practical', isCore: true },
  ],
  Primary: [
    { code: 'ENG', name: 'English Language', method: 'numeric', isCore: true },
    { code: 'MATH', name: 'Mathematics', method: 'numeric', isCore: true },
    { code: 'SCI', name: 'Science', method: 'numeric', isCore: true },
    { code: 'OWOP', name: 'Our World & Our People', method: 'numeric', isCore: true },
    { code: 'GHL', name: 'Ghanaian Language', method: 'numeric', isCore: true },
    { code: 'HIST', name: 'History', method: 'numeric', isCore: true },
    { code: 'RME', name: 'Religious & Moral Education', method: 'numeric', isCore: true },
    { code: 'CA', name: 'Creative Arts', method: 'practical', isCore: false },
    { code: 'COMP', name: 'Computing', method: 'practical', isCore: false },
    { code: 'FRN', name: 'French', method: 'oral', isCore: false },
  ],
  JHS: [
    { code: 'ENG', name: 'English Language', method: 'numeric', isCore: true },
    { code: 'MATH', name: 'Mathematics', method: 'numeric', isCore: true },
    { code: 'SCI', name: 'Integrated Science', method: 'numeric', isCore: true },
    { code: 'SOC', name: 'Social Studies', method: 'numeric', isCore: true },
    { code: 'COMP', name: 'Computing', method: 'numeric', isCore: true },
    { code: 'CTECH', name: 'Career Technology', method: 'practical', isCore: true },
    { code: 'CAD', name: 'Creative Arts & Design', method: 'practical', isCore: true },
    { code: 'RME', name: 'Religious & Moral Education', method: 'numeric', isCore: true },
    { code: 'GHL', name: 'Ghanaian Language', method: 'numeric', isCore: false },
    { code: 'FRN', name: 'French', method: 'numeric', isCore: false },
  ],
};

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsRecord = {
  id: 'global',
  systemName: 'Ghana National School Academic Performance Management System',
  shortName: 'GNSAPMS',
  demoLabelEnabled: true,
  footerText: 'GNSAPMS Demonstration Platform — Not officially endorsed, owned, or operated by the Ministry of Education or Ghana Education Service. Built with Data Protection Act, 2012 (Act 843) safeguards.',
  showCoatOfArms: false,
  showMinistryLogo: false,
  showGesLogo: false,
  showNaccaLogo: false,
  smsProvider: 'Not Configured',
  smsConfigured: false,
  whatsappProvider: 'Not Configured',
  whatsappConfigured: false,
  updatedAt: new Date().toISOString(),
};
