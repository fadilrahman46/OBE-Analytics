import type {
  AnalyticsSummary,
  AttainmentStatus,
  ComputedStudentRow,
  CourseAnalytics,
  CourseDataset,
  CourseMappingConfig,
  CplAggregate,
  CpmkStat,
  MappingStore,
  StudentCrossCourseProfile,
  StudentRecord,
  SubAssessmentStat,
} from '../types/obe';

const GRADE_ORDER = ['A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'E'];

export function sortCplCodes(codes: string[]): string[] {
  return [...new Set(codes)].sort((a, b) => {
    const na = parseInt(a.replace(/\D/g, ''), 10);
    const nb = parseInt(b.replace(/\D/g, ''), 10);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a.localeCompare(b, 'id');
  });
}

export function getAttainmentStatus(score: number, threshold: number): AttainmentStatus {
  if (score >= threshold) return 'achieved';
  if (score >= Math.max(0, threshold - 10)) return 'warning';
  return 'unachieved';
}

export function getStatusLabel(status: AttainmentStatus): string {
  switch (status) {
    case 'achieved':
      return 'Tercapai';
    case 'warning':
      return 'Perhatian';
    case 'unachieved':
      return 'Belum Tercapai';
  }
}

export function computeStdDev(values: number[], mean: number): number {
  if (values.length <= 1) return 0;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Computes a single student's CPL score for a given course and CPL code
 * using either the editable CPMK->CPL mapping matrix or the raw unclipped PDF CPL column.
 */
export function computeStudentCplScore(
  student: StudentRecord,
  course: CourseDataset,
  mapping: CourseMappingConfig,
  cplCode: string
): number | null {
  if (mapping.sourceMode === 'pdf_raw') {
    const raw = student.pdfCplScores[cplCode];
    if (raw !== null && raw !== undefined) {
      return raw;
    }
    // If student had grade E and blank CPL cell in PDF, treat as 0 if finalScore is 0
    if (student.finalScore === 0 && course.detectedCpls.some((d) => d.code === cplCode && !d.isClipped)) {
      return 0;
    }
  }

  // Matrix weighted average
  let weightedSum = 0;
  let totalWeight = 0;

  for (const cpmk of course.cpmks) {
    const w = mapping.weights[cpmk.code]?.[cplCode] ?? 0;
    if (w > 0) {
      const score = student.cpmkScores[cpmk.code] ?? 0;
      weightedSum += score * w;
      totalWeight += w;
    }
  }

  if (totalWeight <= 0) return null;
  return Math.round((weightedSum / totalWeight) * 100) / 100;
}

export function buildDefaultMappingForCourse(course: CourseDataset): CourseMappingConfig {
  const cplCodes =
    course.detectedCpls.length > 0 ? course.detectedCpls.map((c) => c.code) : ['CPL 1'];
  const weights: Record<string, Record<string, number>> = {};
  for (const cpmk of course.cpmks) {
    weights[cpmk.code] = {};
    for (const cpl of cplCodes) {
      weights[cpmk.code][cpl] = cpmk.weight;
    }
  }
  return {
    courseId: course.id,
    cplCodes,
    weights,
    sourceMode: 'matrix',
  };
}

export function computeAnalytics(
  courses: CourseDataset[],
  mappingStore: MappingStore,
  threshold: number
): AnalyticsSummary {
  const courseAnalyticsList: CourseAnalytics[] = [];
  const allCpmkStats: CpmkStat[] = [];
  const allStudentRows: ComputedStudentRow[] = [];
  const globalGradeCounts: Record<string, number> = {};
  const uniqueNims = new Set<string>();
  const uniqueCourseKeys = new Set<string>();

  // Per-CPL accumulator across all filtered courses
  const cplAccumulator: Record<
    string,
    {
      scores: number[];
      contributingCourses: CplAggregate['contributingCourses'];
    }
  > = {};

  for (const course of courses) {
    uniqueCourseKeys.add(`${course.courseCode}_${course.courseName}`);
    const mapping =
      mappingStore.byCourse[course.id] ?? buildDefaultMappingForCourse(course);

    const students = course.students;
    const studentCount = students.length;
    const activeStudentCount = students.filter((s) => s.finalScore > 0).length;

    const finalScores = students.map((s) => s.finalScore);
    const avgFinalScore =
      studentCount > 0 ? finalScores.reduce((a, b) => a + b, 0) / studentCount : 0;
    const passCount = students.filter((s) => s.finalScore >= threshold).length;
    const passRate = studentCount > 0 ? (passCount / studentCount) * 100 : 0;

    // Grade distribution per course & global
    const courseGradeDist: Record<string, number> = {};
    for (const s of students) {
      const g = s.letterGrade || '-';
      courseGradeDist[g] = (courseGradeDist[g] || 0) + 1;
      globalGradeCounts[g] = (globalGradeCounts[g] || 0) + 1;
      uniqueNims.add(s.nim);
    }

    // CPMK stats for this course
    const cpmkStats: CpmkStat[] = course.cpmks.map((cpmk) => {
      const vals = students.map((s) => s.cpmkScores[cpmk.code] ?? 0);
      const avg = vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      const min = vals.length > 0 ? Math.min(...vals) : 0;
      const max = vals.length > 0 ? Math.max(...vals) : 0;
      const stdDev = computeStdDev(vals, avg);
      const achievedCount = vals.filter((v) => v >= threshold).length;
      const achievementRate = vals.length > 0 ? (achievedCount / vals.length) * 100 : 0;

      const mappedCpls: { cplCode: string; weight: number }[] = [];
      for (const cplCode of mapping.cplCodes) {
        const w = mapping.weights[cpmk.code]?.[cplCode] ?? 0;
        if (w > 0) mappedCpls.push({ cplCode, weight: w });
      }

      const stat: CpmkStat = {
        courseId: course.id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        className: course.className,
        cpmkCode: cpmk.code,
        weight: cpmk.weight,
        average: Math.round(avg * 100) / 100,
        min: Math.round(min * 100) / 100,
        max: Math.round(max * 100) / 100,
        stdDev: Math.round(stdDev * 100) / 100,
        achievedCount,
        totalCount: vals.length,
        achievementRate: Math.round(achievementRate * 10) / 10,
        status: getAttainmentStatus(avg, threshold),
        mappedCpls,
      };
      allCpmkStats.push(stat);
      return stat;
    });

    const avgCpmkScore =
      cpmkStats.length > 0
        ? cpmkStats.reduce((a, c) => a + c.average, 0) / cpmkStats.length
        : 0;

    // Sub-assessment stats
    const subAssessmentStats: SubAssessmentStat[] = [];
    for (const cpmk of course.cpmks) {
      for (const sub of cpmk.subAssessments) {
        const vals = students
          .map((s) => s.subScores[sub.id])
          .filter((v): v is number => v !== null && v !== undefined);
        if (vals.length === 0) continue;
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        const achieved = vals.filter((v) => v >= threshold).length;
        subAssessmentStats.push({
          courseId: course.id,
          courseName: course.courseName,
          className: course.className,
          cpmkCode: cpmk.code,
          id: sub.id,
          label: sub.label,
          average: Math.round(avg * 100) / 100,
          min: Math.round(Math.min(...vals) * 100) / 100,
          max: Math.round(Math.max(...vals) * 100) / 100,
          achievementRate: Math.round((achieved / vals.length) * 1000) / 10,
        });
      }
    }

    // Active CPLs for this course (have positive mapping weight or raw PDF scores)
    const activeCourseCpls = sortCplCodes(mapping.cplCodes).filter((cplCode) => {
      if (mapping.sourceMode === 'pdf_raw') {
        const hasPdf = course.detectedCpls.some((d) => d.code === cplCode && !d.isClipped);
        if (hasPdf) return true;
      }
      return course.cpmks.some((c) => (mapping.weights[c.code]?.[cplCode] ?? 0) > 0);
    });

    const courseCplStats: CourseAnalytics['cplStats'] = {};
    const cplScoreBucketsByCode: Record<string, number[]> = {};
    for (const cplCode of activeCourseCpls) {
      cplScoreBucketsByCode[cplCode] = [];
    }

    // Compute per-student CPL scores & push ComputedStudentRow
    for (const s of students) {
      const computedCplScores: Record<string, number> = {};
      const cplVals: number[] = [];

      for (const cplCode of activeCourseCpls) {
        const val = computeStudentCplScore(s, course, mapping, cplCode);
        if (val !== null) {
          computedCplScores[cplCode] = val;
          cplVals.push(val);
          cplScoreBucketsByCode[cplCode].push(val);
        }
      }

      const avgCplScore =
        cplVals.length > 0
          ? Math.round((cplVals.reduce((a, b) => a + b, 0) / cplVals.length) * 100) / 100
          : s.finalScore;

      allStudentRows.push({
        rowKey: `${course.id}_${s.id}`,
        courseId: course.id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        className: course.className,
        sks: course.sks,
        no: s.no,
        nim: s.nim,
        name: s.name,
        cpmkScores: s.cpmkScores,
        subScores: s.subScores,
        finalScore: s.finalScore,
        letterGrade: s.letterGrade,
        computedCplScores,
        pdfCplScores: s.pdfCplScores,
        avgCplScore,
        status: getAttainmentStatus(avgCplScore, threshold),
      });
    }

    // Finalize course CPL stats & fold into global CPL accumulator
    for (const cplCode of activeCourseCpls) {
      const vals = cplScoreBucketsByCode[cplCode];
      if (!vals || vals.length === 0) continue;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const achievedCount = vals.filter((v) => v >= threshold).length;
      const achievementRate = (achievedCount / vals.length) * 100;

      courseCplStats[cplCode] = {
        cplCode,
        average: Math.round(avg * 100) / 100,
        min: Math.round(Math.min(...vals) * 100) / 100,
        max: Math.round(Math.max(...vals) * 100) / 100,
        achievedCount,
        totalCount: vals.length,
        achievementRate: Math.round(achievementRate * 10) / 10,
      };

      if (!cplAccumulator[cplCode]) {
        cplAccumulator[cplCode] = { scores: [], contributingCourses: [] };
      }
      cplAccumulator[cplCode].scores.push(...vals);

      const usedPdfRaw =
        mapping.sourceMode === 'pdf_raw' &&
        course.detectedCpls.some((d) => d.code === cplCode && !d.isClipped);

      cplAccumulator[cplCode].contributingCourses.push({
        courseId: course.id,
        courseCode: course.courseCode,
        courseName: course.courseName,
        className: course.className,
        sks: course.sks,
        studentCount: vals.length,
        average: Math.round(avg * 100) / 100,
        achievementRate: Math.round(achievementRate * 10) / 10,
        sourceUsed: usedPdfRaw ? 'pdf_raw' : 'matrix',
      });
    }

    courseAnalyticsList.push({
      course,
      studentCount,
      activeStudentCount,
      avgFinalScore: Math.round(avgFinalScore * 100) / 100,
      avgCpmkScore: Math.round(avgCpmkScore * 100) / 100,
      passRate: Math.round(passRate * 10) / 10,
      gradeDistribution: courseGradeDist,
      cpmkStats,
      subAssessmentStats,
      cplStats: courseCplStats,
    });
  }

  // Build global CPL aggregates
  const bucketRanges = [
    { label: '0–39', min: 0, max: 39.999 },
    { label: '40–59', min: 40, max: 59.999 },
    { label: '60–69', min: 60, max: 69.999 },
    { label: '70–79', min: 70, max: 79.999 },
    { label: '80–89', min: 80, max: 89.999 },
    { label: '90–100', min: 90, max: 101 },
  ];

  const cplAggregates: CplAggregate[] = sortCplCodes(Object.keys(cplAccumulator)).map(
    (cplCode) => {
      const entry = cplAccumulator[cplCode];
      const scores = entry.scores;
      const avg = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
      const min = scores.length > 0 ? Math.min(...scores) : 0;
      const max = scores.length > 0 ? Math.max(...scores) : 0;
      const stdDev = computeStdDev(scores, avg);
      const achievedCount = scores.filter((v) => v >= threshold).length;
      const achievementRate = scores.length > 0 ? (achievedCount / scores.length) * 100 : 0;

      const scoreBuckets = bucketRanges.map((b) => ({
        range: b.label,
        count: scores.filter((v) => v >= b.min && v <= b.max).length,
      }));

      return {
        cplCode,
        average: Math.round(avg * 100) / 100,
        min: Math.round(min * 100) / 100,
        max: Math.round(max * 100) / 100,
        stdDev: Math.round(stdDev * 100) / 100,
        totalEvaluations: scores.length,
        achievedCount,
        achievementRate: Math.round(achievementRate * 10) / 10,
        status: getAttainmentStatus(avg, threshold),
        contributingCourses: entry.contributingCourses,
        scoreBuckets,
      };
    }
  );

  // Global summary KPIs
  const totalStudentEntries = allStudentRows.length;
  const overallFinalAverage =
    totalStudentEntries > 0
      ? Math.round(
          (allStudentRows.reduce((a, s) => a + s.finalScore, 0) / totalStudentEntries) * 100
        ) / 100
      : 0;

  const allCplEvals = cplAggregates.reduce((a, c) => a + c.totalEvaluations, 0);
  const allCplAchieved = cplAggregates.reduce((a, c) => a + c.achievedCount, 0);
  const overallCplAverage =
    cplAggregates.length > 0
      ? Math.round(
          (cplAggregates.reduce((a, c) => a + c.average, 0) / cplAggregates.length) * 100
        ) / 100
      : 0;
  const overallCplAchievementRate =
    allCplEvals > 0 ? Math.round((allCplAchieved / allCplEvals) * 1000) / 10 : 0;

  const allCpmkEvals = allCpmkStats.reduce((a, c) => a + c.totalCount, 0);
  const allCpmkAchieved = allCpmkStats.reduce((a, c) => a + c.achievedCount, 0);
  const overallCpmkAverage =
    allCpmkStats.length > 0
      ? Math.round(
          (allCpmkStats.reduce((a, c) => a + c.average, 0) / allCpmkStats.length) * 100
        ) / 100
      : 0;
  const overallCpmkAchievementRate =
    allCpmkEvals > 0 ? Math.round((allCpmkAchieved / allCpmkEvals) * 1000) / 10 : 0;

  // Grade distribution sorted by GRADE_ORDER
  const presentGrades = [
    ...GRADE_ORDER.filter((g) => (globalGradeCounts[g] || 0) > 0),
    ...Object.keys(globalGradeCounts).filter(
      (g) => !GRADE_ORDER.includes(g) && globalGradeCounts[g] > 0
    ),
  ];
  const gradeDistribution = presentGrades.map((grade) => ({
    grade,
    count: globalGradeCounts[grade],
    percentage:
      totalStudentEntries > 0
        ? Math.round((globalGradeCounts[grade] / totalStudentEntries) * 1000) / 10
        : 0,
  }));

  // Global final score distribution
  const scoreDistribution = bucketRanges.map((b) => ({
    range: b.label,
    count: allStudentRows.filter((s) => s.finalScore >= b.min && s.finalScore <= b.max).length,
  }));

  const lowestCpmks = [...allCpmkStats].sort((a, b) => a.average - b.average).slice(0, 6);

  return {
    totalCourses: courses.length,
    uniqueCourseTitles: uniqueCourseKeys.size,
    totalStudentEntries,
    uniqueStudentCount: uniqueNims.size,
    overallCplAverage,
    overallCpmkAverage,
    overallFinalAverage,
    overallCplAchievementRate,
    overallCpmkAchievementRate,
    cplAggregates,
    courseAnalytics: courseAnalyticsList,
    allCpmkStats,
    gradeDistribution,
    scoreDistribution,
    studentRows: allStudentRows,
    lowestCpmks,
  };
}

export function buildStudentCrossCourseProfile(
  nim: string,
  allRows: ComputedStudentRow[]
): StudentCrossCourseProfile | null {
  const matches = allRows.filter((r) => r.nim === nim);
  if (matches.length === 0) return null;

  const overallAvgScore =
    Math.round((matches.reduce((a, m) => a + m.finalScore, 0) / matches.length) * 100) / 100;

  const cplBuckets: Record<string, number[]> = {};
  for (const row of matches) {
    for (const [cplCode, val] of Object.entries(row.computedCplScores)) {
      if (!cplBuckets[cplCode]) cplBuckets[cplCode] = [];
      cplBuckets[cplCode].push(val);
    }
  }

  const cplAverages: Record<string, number> = {};
  for (const [cplCode, vals] of Object.entries(cplBuckets)) {
    cplAverages[cplCode] =
      Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  }

  return {
    nim,
    name: matches[0].name,
    courses: matches,
    overallAvgScore,
    cplAverages,
  };
}
