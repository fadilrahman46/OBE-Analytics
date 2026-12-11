export type NavTab = 'overview' | 'cpl' | 'cpmk' | 'mapping' | 'students';

export type CplSourceMode = 'matrix' | 'pdf_raw';

export type AttainmentStatus = 'achieved' | 'warning' | 'unachieved';

export interface SubAssessmentColumn {
  id: string;
  label: string;
  cpmkCode: string;
}

export interface CpmkDefinition {
  code: string; // e.g. "CPMK 1"
  number: number; // e.g. 1
  weight: number; // percentage e.g. 15
  subAssessments: SubAssessmentColumn[];
}

export interface DetectedCplInfo {
  code: string; // e.g. "CPL 9", "CPL 3"
  rawHeader: string;
  isClipped: boolean;
}

export interface StudentRecord {
  id: string;
  no: number;
  nim: string;
  name: string;
  subScores: Record<string, number | null>;
  cpmkScores: Record<string, number>; // e.g. { "CPMK 1": 85, ... }
  finalScore: number;
  letterGrade: string;
  pdfCplScores: Record<string, number | null>; // raw CPL values extracted from PDF if unclipped
}

export interface CourseDataset {
  id: string;
  fileName: string;
  institution: string;
  courseCode: string;
  courseName: string;
  lecturer: string;
  className: string;
  sks: number;
  plannedMeetings: number;
  pageCount: number;
  cpmks: CpmkDefinition[];
  detectedCpls: DetectedCplInfo[];
  hasClippedCpl: boolean;
  inferredMappingFromPdf: boolean;
  students: StudentRecord[];
  uploadedAt: number;
}

/**
 * Editable mapping configuration for a single course/class dataset.
 * weights[cpmkCode][cplCode] = contribution weight (percentage 0..100).
 * For a given CPL, a student's CPL score from this course is:
 *   sum(cpmkScore[c] * weight[c][cpl]) / sum(weight[c][cpl])
 */
export interface CourseMappingConfig {
  courseId: string;
  cplCodes: string[];
  weights: Record<string, Record<string, number>>; // cpmkCode -> cplCode -> weight
  sourceMode: CplSourceMode;
}

export interface MappingStore {
  allCplCodes: string[]; // global catalog of CPL codes (sorted naturally)
  byCourse: Record<string, CourseMappingConfig>;
}

export interface CourseAnalytics {
  course: CourseDataset;
  studentCount: number;
  activeStudentCount: number; // students with finalScore > 0
  avgFinalScore: number;
  avgCpmkScore: number;
  passRate: number; // % students with finalScore >= threshold
  gradeDistribution: Record<string, number>;
  cpmkStats: CpmkStat[];
  subAssessmentStats: SubAssessmentStat[];
  cplStats: Record<
    string,
    {
      cplCode: string;
      average: number;
      min: number;
      max: number;
      achievedCount: number;
      totalCount: number;
      achievementRate: number;
    }
  >;
}

export interface CpmkStat {
  courseId: string;
  courseCode: string;
  courseName: string;
  className: string;
  cpmkCode: string;
  weight: number;
  average: number;
  min: number;
  max: number;
  stdDev: number;
  achievedCount: number;
  totalCount: number;
  achievementRate: number;
  status: AttainmentStatus;
  mappedCpls: { cplCode: string; weight: number }[];
}

export interface SubAssessmentStat {
  courseId: string;
  courseName: string;
  className: string;
  cpmkCode: string;
  id: string;
  label: string;
  average: number;
  min: number;
  max: number;
  achievementRate: number;
}

export interface CplAggregate {
  cplCode: string;
  average: number;
  min: number;
  max: number;
  stdDev: number;
  totalEvaluations: number;
  achievedCount: number;
  achievementRate: number;
  status: AttainmentStatus;
  contributingCourses: {
    courseId: string;
    courseCode: string;
    courseName: string;
    className: string;
    sks: number;
    studentCount: number;
    average: number;
    achievementRate: number;
    sourceUsed: CplSourceMode;
  }[];
  scoreBuckets: {
    range: string;
    count: number;
  }[];
}

export interface ComputedStudentRow {
  rowKey: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  className: string;
  sks: number;
  no: number;
  nim: string;
  name: string;
  cpmkScores: Record<string, number>;
  subScores: Record<string, number | null>;
  finalScore: number;
  letterGrade: string;
  computedCplScores: Record<string, number>;
  pdfCplScores: Record<string, number | null>;
  avgCplScore: number;
  status: AttainmentStatus;
}

export interface StudentCrossCourseProfile {
  nim: string;
  name: string;
  courses: ComputedStudentRow[];
  overallAvgScore: number;
  cplAverages: Record<string, number>;
}

export interface AnalyticsSummary {
  totalCourses: number;
  uniqueCourseTitles: number;
  totalStudentEntries: number;
  uniqueStudentCount: number;
  overallCplAverage: number;
  overallCpmkAverage: number;
  overallFinalAverage: number;
  overallCplAchievementRate: number;
  overallCpmkAchievementRate: number;
  cplAggregates: CplAggregate[];
  courseAnalytics: CourseAnalytics[];
  allCpmkStats: CpmkStat[];
  gradeDistribution: { grade: string; count: number; percentage: number }[];
  scoreDistribution: { range: string; count: number }[];
  studentRows: ComputedStudentRow[];
  lowestCpmks: CpmkStat[];
}

export interface ParseFileProgress {
  id: string;
  fileName: string;
  status: 'parsing' | 'success' | 'error';
  message?: string;
  courseLabel?: string;
  studentCount?: number;
}

export interface ReportExportOptions {
  institution: string;
  faculty: string;
  studyProgram: string;
  semester: string;
  academicYear: string;
  reviewerName: string;
  includeExecutiveSummary: boolean;
  includeCharts: boolean;
  includeMappingMatrix: boolean;
  includeCplCpmkTables: boolean;
  includeStudentTable: boolean;
}
