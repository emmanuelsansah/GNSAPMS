import {
  AttendanceRecord,
  GradingBand,
  MarkEntryRecord,
  RankingMethod,
  ReportCardRow,
  SAMPLE_GRADING_BANDS,
  StudentRecord,
  SubjectRecord,
} from '../types/gnsapms';

export function formatOrdinal(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '—';
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function validateWeightings(classWeight: number, examWeight: number): { valid: boolean; message?: string } {
  if (classWeight < 0 || examWeight < 0) {
    return { valid: false, message: 'Weightings cannot be negative.' };
  }
  const sum = Math.round((classWeight + examWeight) * 100) / 100;
  if (sum !== 100) {
    return { valid: false, message: `Assessment weightings must sum to 100% (currently ${sum}%).` };
  }
  return { valid: true };
}

export function resolveGrade(
  totalScore: number,
  bands: GradingBand[] = SAMPLE_GRADING_BANDS
): { grade: string; remark: string; pass: boolean } {
  const safeScore = Math.max(0, Math.min(100, Math.round(totalScore * 100) / 100));
  const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
  const matched = sorted.find((b) => safeScore >= b.minScore && safeScore <= b.maxScore);
  if (matched) {
    return { grade: matched.grade, remark: matched.remark, pass: matched.pass };
  }
  const fallback = sorted[sorted.length - 1];
  return fallback
    ? { grade: fallback.grade, remark: fallback.remark, pass: fallback.pass }
    : { grade: 'N/A', remark: 'Review configured grading scale.', pass: false };
}

export function computeWeightedTotal(
  classScore: number,
  examScore: number,
  classWeightMax = 50,
  examWeightMax = 50
): number {
  const clampedClass = Math.max(0, Math.min(classWeightMax, Number(classScore) || 0));
  const clampedExam = Math.max(0, Math.min(examWeightMax, Number(examScore) || 0));
  return Math.round((clampedClass + clampedExam) * 10) / 10;
}

/**
 * Ranks items by descending numeric score using competition (1,1,3),
 * dense (1,1,2), or sequential (1,2,3) ranking.
 */
export function calculateRanks<T extends { id: string; score: number | null }>(
  items: T[],
  method: RankingMethod = 'competition'
): Map<string, number> {
  const rankMap = new Map<string, number>();
  const complete = items.filter((item) => item.score !== null && Number.isFinite(item.score));
  complete.sort((a, b) => (b.score as number) - (a.score as number));

  let prevScore: number | null = null;
  let currentRank = 0;

  complete.forEach((item, index) => {
    const score = Math.round((item.score as number) * 100) / 100;
    if (method === 'sequential') {
      currentRank = index + 1;
    } else if (method === 'dense') {
      if (prevScore === null || score !== prevScore) {
        currentRank += 1;
      }
    } else {
      // competition ranking (default): 1st, 1st, 3rd
      if (prevScore === null || score !== prevScore) {
        currentRank = index + 1;
      }
    }
    rankMap.set(item.id, currentRank);
    prevScore = score;
  });

  return rankMap;
}

export interface ComputedStudentStanding {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  rows: ReportCardRow[];
  totalMarks: number;
  maxMarks: number;
  averageScore: number;
  subjectsPassed: number;
  subjectsNeedingImprovement: number;
  incomplete: boolean;
  overallPosition: string;
  numericPosition: number | null;
  overallRemark: string;
  attendanceTotalDays: number;
  attendancePresent: number;
  attendanceAbsent: number;
  attendanceLate: number;
  attendanceExcused: number;
  attendancePercentage: number;
}

export function computeAttendanceSummary(records: AttendanceRecord[]): {
  totalDays: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  percentage: number;
} {
  const totalDays = records.length;
  if (totalDays === 0) {
    return { totalDays: 0, present: 0, absent: 0, late: 0, excused: 0, percentage: 0 };
  }
  const present = records.filter((r) => r.status === 'present').length;
  const late = records.filter((r) => r.status === 'late').length;
  const excused = records.filter((r) => r.status === 'excused').length;
  const absent = records.filter((r) => r.status === 'absent').length;
  const attended = present + late;
  const percentage = Math.round((attended / totalDays) * 1000) / 10;
  return { totalDays, present: attended, absent, late, excused, percentage };
}

export function computeClassStandings(params: {
  students: StudentRecord[];
  subjects: SubjectRecord[];
  marks: MarkEntryRecord[];
  attendance: AttendanceRecord[];
  rankingMethod?: RankingMethod;
  gradingBands?: GradingBand[];
  passMark?: number;
  requireAllSubjectsForRank?: boolean;
}): ComputedStudentStanding[] {
  const {
    students,
    subjects,
    marks,
    attendance,
    rankingMethod = 'competition',
    gradingBands = SAMPLE_GRADING_BANDS,
    passMark = 50,
    requireAllSubjectsForRank = true,
  } = params;

  const activeSubjects = subjects.filter((s) => s.active);

  // Build subject position maps
  const subjectRankMaps = new Map<string, Map<string, number>>();
  activeSubjects.forEach((subject) => {
    const subjectItems = students.map((student) => {
      const m = marks.find((mk) => mk.studentId === student.id && mk.subjectId === subject.id);
      const hasNumeric = m && typeof m.totalScore === 'number';
      return { id: student.id, score: hasNumeric ? (m.totalScore as number) : null };
    });
    subjectRankMaps.set(subject.id, calculateRanks(subjectItems, rankingMethod));
  });

  // Compute each student's aggregate
  const preliminary = students.map((student) => {
    let totalMarks = 0;
    let subjectsWithScores = 0;
    let subjectsPassed = 0;
    let subjectsNeedingImprovement = 0;

    const rows: ReportCardRow[] = activeSubjects.map((subject) => {
      const m = marks.find((mk) => mk.studentId === student.id && mk.subjectId === subject.id);
      if (!m || (typeof m.totalScore !== 'number' && !m.competencyRating)) {
        return {
          subjectId: subject.id,
          subjectName: subject.name,
          classScore: 0,
          examScore: 0,
          totalScore: 0,
          grade: 'INC',
          subjectPosition: '—',
          remark: 'Assessment incomplete.',
          incomplete: true,
        };
      }

      if (subject.assessmentMethod === 'competency' && m.competencyRating) {
        return {
          subjectId: subject.id,
          subjectName: subject.name,
          classScore: m.classScore ?? 0,
          examScore: m.examScore ?? 0,
          totalScore: m.totalScore ?? 0,
          grade: m.competencyRating,
          subjectPosition: '—',
          remark: m.remark || m.observationNote || 'Competency observation recorded.',
          competencyRating: m.competencyRating,
          incomplete: false,
        };
      }

      const total = typeof m.totalScore === 'number' ? m.totalScore : 0;
      const g = resolveGrade(total, gradingBands);
      totalMarks += total;
      subjectsWithScores += 1;
      if (total >= passMark) {
        subjectsPassed += 1;
      } else {
        subjectsNeedingImprovement += 1;
      }
      const rank = subjectRankMaps.get(subject.id)?.get(student.id);
      return {
        subjectId: subject.id,
        subjectName: subject.name,
        classScore: m.classScore ?? 0,
        examScore: m.examScore ?? 0,
        totalScore: Math.round(total * 10) / 10,
        grade: m.grade || g.grade,
        subjectPosition: rank ? formatOrdinal(rank) : '—',
        remark: m.remark || g.remark,
        incomplete: false,
      };
    });

    const numericSubjectCount = activeSubjects.filter((s) => s.assessmentMethod !== 'competency').length;
    const incomplete =
      numericSubjectCount > 0 &&
      (requireAllSubjectsForRank ? subjectsWithScores < numericSubjectCount : subjectsWithScores === 0);
    const maxMarks = numericSubjectCount * 100;
    const averageScore =
      subjectsWithScores > 0 ? Math.round((totalMarks / subjectsWithScores) * 10) / 10 : 0;

    const studentAtt = computeAttendanceSummary(
      attendance.filter((a) => a.studentId === student.id)
    );

    const overallRemark = incomplete
      ? 'Incomplete assessment records pending submission or approval.'
      : resolveGrade(averageScore, gradingBands).remark;

    return {
      studentId: student.id,
      studentName: student.fullName,
      admissionNumber: student.admissionNumber,
      rows,
      totalMarks: Math.round(totalMarks * 10) / 10,
      maxMarks,
      averageScore,
      subjectsPassed,
      subjectsNeedingImprovement,
      incomplete,
      overallRemark,
      attendanceTotalDays: studentAtt.totalDays,
      attendancePresent: studentAtt.present,
      attendanceAbsent: studentAtt.absent,
      attendanceLate: studentAtt.late,
      attendanceExcused: studentAtt.excused,
      attendancePercentage: studentAtt.percentage,
    };
  });

  // Overall ranking excluding incomplete students
  const overallRankMap = calculateRanks(
    preliminary.map((p) => ({
      id: p.studentId,
      score: p.incomplete ? null : p.averageScore,
    })),
    rankingMethod
  );

  return preliminary
    .map((p) => {
      const rank = overallRankMap.get(p.studentId) ?? null;
      return {
        ...p,
        numericPosition: rank,
        overallPosition: rank ? formatOrdinal(rank) : p.incomplete ? 'Incomplete' : '—',
      };
    })
    .sort((a, b) => {
      if (a.numericPosition === null && b.numericPosition === null) return a.studentName.localeCompare(b.studentName);
      if (a.numericPosition === null) return 1;
      if (b.numericPosition === null) return -1;
      return a.numericPosition - b.numericPosition;
    });
}

export function generateReportRefCode(schoolCode: string, studentId: string, termNumber: number): string {
  const cleanSchool = schoolCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'SCH';
  const cleanStudent = studentId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4) || '0000';
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `GNS-${cleanSchool}-T${termNumber}-${cleanStudent}-${stamp}`;
}

export function maskStudentInitials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .map((part) => (part ? `${part[0].toUpperCase()}.` : ''))
    .join('');
}

export function computeSimpleChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `CHK-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned.slice(0, 60) || `id-${Date.now()}`;
}
