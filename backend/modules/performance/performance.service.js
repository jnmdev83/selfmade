import * as perfRepo from './performance.repository.js';

function avgNums(nums) {
  const valid = nums.filter((n) => typeof n === 'number' && Number.isFinite(n));
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
}

/**
 * Computes a student's non-profit-ranked educational performance across the 7 core trading competencies
 * (Market fundamentals, Technical analysis, Chart reading, Risk management, Trade planning, Psychology, Trade review).
 * @param {string} userId
 */
export async function getStudentPerformanceReport(userId) {
  const snap = await perfRepo.getStudentPerformanceSnapshot(userId);

  // 1. Lesson completion %
  let totalLessons = 0;
  let completedLessons = 0;
  for (const enr of snap.enrolments) {
    const lessonCount = (enr.course?.modules || []).reduce(
      (s, m) => s + (m.lessons?.length || 0),
      0
    );
    totalLessons += lessonCount;
    completedLessons += enr.lessonProgress?.length || 0;
  }
  const lessonCompletionPct =
    totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

  // 2. Attendance %
  const registeredSessions = snap.attendances.length;
  const presentSessions = snap.attendances.filter((a) => a.status === 'PRESENT').length;
  const attendancePct =
    registeredSessions > 0 ? Math.round((presentSessions / registeredSessions) * 100) : null;

  // 3. Quiz score average %
  const quizScores = snap.quizAttempts
    .filter((a) => a.maxMarks > 0)
    .map((a) => Math.round((a.scoreMarks / a.maxMarks) * 100));
  const avgQuizPct = avgNums(quizScores);

  // 4. Rubric breakdown (trend, setup, entry, risk, exit)
  const criterionMap = new Map();
  const assignmentScores = [];
  for (const sub of snap.submissions) {
    const evalRec = sub.evaluations?.[0];
    if (!evalRec) continue;
    const maxMarks = sub.assignment?.maxMarks || 100;
    assignmentScores.push(Math.round((evalRec.totalMarks / maxMarks) * 100));
    for (const rs of evalRec.rubricScores || []) {
      const k = rs.criterionKey.toLowerCase();
      if (!criterionMap.has(k)) criterionMap.set(k, []);
      const pct = rs.maxMarks > 0 ? Math.round((rs.marksAwarded / rs.maxMarks) * 100) : 0;
      criterionMap.get(k).push(pct);
    }
  }
  const avgAssignmentPct = avgNums(assignmentScores);
  const rubricAvg = {
    trend: avgNums(criterionMap.get('trend') || []),
    setup: avgNums(criterionMap.get('setup') || []),
    entry: avgNums(criterionMap.get('entry') || []),
    risk: avgNums(criterionMap.get('risk') || []),
    exit: avgNums(criterionMap.get('exit') || []),
  };

  // 5. Practice lab scores
  const practiceByType = new Map();
  for (const att of snap.practiceAttempts) {
    const t = att.exercise?.type || 'OTHER';
    if (!practiceByType.has(t)) practiceByType.set(t, []);
    practiceByType.get(t).push(att.scorePct);
  }
  const avgPracticePct = avgNums(snap.practiceAttempts.map((a) => a.scorePct));

  // 6. Trading journal consistency (never ranked by profit)
  const journalTotal = snap.journalEntries.length;
  const journalClosedWithLessons = snap.journalEntries.filter(
    (j) => j.exitPrice !== null && Boolean(j.lessonsLearned?.trim())
  ).length;
  const journalConsistencyPct =
    journalTotal > 0 ? Math.round((journalClosedWithLessons / journalTotal) * 100) : null;
  const avgPlannedRR =
    journalTotal > 0
      ? Number(
          (
            snap.journalEntries.reduce((s, j) => s + Number(j.plannedRiskReward || 0), 0) /
            journalTotal
          ).toFixed(2)
        )
      : null;
  const rrDisciplineScore =
    avgPlannedRR !== null ? Math.min(100, Math.round((avgPlannedRR / 2) * 100)) : null;

  const competencies = [
    {
      key: 'fundamentals',
      label: 'Market fundamentals',
      scorePct: avgNums([lessonCompletionPct, avgQuizPct]) ?? 0,
      evidence: `${completedLessons}/${totalLessons} lessons · ${snap.quizAttempts.length} quizzes`,
    },
    {
      key: 'technical_analysis',
      label: 'Technical analysis',
      scorePct: avgNums([avgQuizPct, rubricAvg.trend, rubricAvg.setup]) ?? 0,
      evidence:
        rubricAvg.setup !== null
          ? `Setup rubric ${rubricAvg.setup}% · Quiz avg ${avgQuizPct ?? 0}%`
          : `Quiz avg ${avgQuizPct ?? 0}%`,
    },
    {
      key: 'chart_reading',
      label: 'Chart reading',
      scorePct:
        avgNums([
          ...(practiceByType.get('TREND_IDENTIFICATION') || []),
          ...(practiceByType.get('SUPPORT_RESISTANCE') || []),
          ...(practiceByType.get('CHART_PATTERN') || []),
          rubricAvg.trend,
        ]) ?? 0,
      evidence: `${snap.practiceAttempts.length} chart lab attempts`,
    },
    {
      key: 'risk_management',
      label: 'Risk management',
      scorePct:
        avgNums([
          rubricAvg.risk,
          ...(practiceByType.get('STOP_TARGET_PLACEMENT') || []),
          rrDisciplineScore,
        ]) ?? 0,
      evidence:
        avgPlannedRR !== null
          ? `Avg planned R:R 1:${avgPlannedRR}${rubricAvg.risk !== null ? ` · Risk rubric ${rubricAvg.risk}%` : ''}`
          : 'Log stops/targets & complete risk drills to score',
    },
    {
      key: 'trade_planning',
      label: 'Trade planning',
      scorePct:
        avgNums([
          rubricAvg.setup,
          rubricAvg.entry,
          ...(practiceByType.get('SIMULATED_TRADE') || []),
          ...(practiceByType.get('ENTRY_EXIT_REASONING') || []),
        ]) ?? 0,
      evidence: `${assignmentScores.length} graded plans`,
    },
    {
      key: 'psychology',
      label: 'Psychology',
      scorePct: avgNums([journalConsistencyPct, attendancePct]) ?? 0,
      evidence: `${journalClosedWithLessons}/${journalTotal} completed journal reflections`,
    },
    {
      key: 'trade_review',
      label: 'Trade review',
      scorePct: avgNums([rubricAvg.exit, journalConsistencyPct]) ?? 0,
      evidence:
        rubricAvg.exit !== null
          ? `Exit review rubric ${rubricAvg.exit}% · Journal review ${journalConsistencyPct ?? 0}%`
          : `${journalClosedWithLessons} reviewed journal exits`,
    },
  ];

  return {
    policyNotice:
      'Educational readiness metrics based on lessons, rubrics, attendance, chart practice, and journal discipline. Never ranked by profit.',
    summary: {
      enrolledCourses: snap.enrolments.length,
      completedLessons,
      totalLessons,
      lessonCompletionPct,
      avgAssignmentPct,
      avgQuizPct,
      avgPracticePct,
      attendancePct,
      journalTotal,
      journalClosedWithLessons,
      avgPlannedRR,
    },
    rubricAvg,
    competencies,
  };
}
