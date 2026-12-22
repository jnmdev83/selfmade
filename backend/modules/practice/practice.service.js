import { AppError } from '../../utils/errors.js';
import { isHistoricalDataCompliant } from '../../config/constants.js';
import * as practiceRepo from './practice.repository.js';

function sanitizeExerciseForStudent(ex) {
  const sol = ex.solutionJson || {};
  return {
    id: ex.id,
    courseId: ex.courseId,
    course: ex.course || null,
    slug: ex.slug,
    title: ex.title,
    prompt: ex.prompt,
    type: ex.type,
    symbol: ex.symbol,
    exchange: ex.exchange,
    timeframe: ex.timeframe,
    candleEndAt: ex.candleEndAt,
    candlesJson: ex.candlesJson,
    isPublicDemo: ex.isPublicDemo,
    options: Array.isArray(sol.options) ? sol.options : null,
    fieldsRequired: sol.fieldsRequired || null,
    myAttempts: ex.attempts || [],
  };
}

function evaluatePracticeSubmission(exercise, response) {
  const sol = exercise.solutionJson || {};
  const explanation = sol.explanation || 'Review the historical candles against your invalidation level.';

  // 1. Multiple choice / scenario option drills
  if (Array.isArray(sol.options) && sol.correctOption) {
    const selected = String(response.selectedOption || '').trim();
    if (!selected) {
      throw new AppError(400, 'OPTION_REQUIRED', 'Choose an analysis option before submitting.');
    }
    const isCorrect = selected === sol.correctOption;
    const scorePct = isCorrect ? 100 : 25;
    const feedbackText = isCorrect
      ? `Correct analysis. ${explanation}`
      : `Not quite right. ${explanation}`;
    return { scorePct, feedbackText, isCorrect };
  }

  // 2. Numeric level / stop-target / simulated trade evaluation
  let score = 0;
  const notes = [];

  if (exercise.type === 'SUPPORT_RESISTANCE') {
    const sup = Number(response.supportLevel);
    const res = Number(response.resistanceLevel);
    if (!Number.isFinite(sup) || !Number.isFinite(res)) {
      throw new AppError(400, 'LEVELS_REQUIRED', 'Provide both support and resistance levels.');
    }
    const tol = Number(sol.tolerancePct || 1.5) / 100;
    const targetSup = Number(sol.expectedSupport);
    const targetRes = Number(sol.expectedResistance);
    const supDiff = targetSup ? Math.abs(sup - targetSup) / targetSup : 0;
    const resDiff = targetRes ? Math.abs(res - targetRes) / targetRes : 0;

    if (supDiff <= tol) {
      score += 50;
      notes.push(`Support level INR ${sup} sits accurately near historical demand (INR ${targetSup}).`);
    } else {
      notes.push(`Support level INR ${sup} is outside target zone (~INR ${targetSup}).`);
    }

    if (resDiff <= tol) {
      score += 50;
      notes.push(`Resistance level INR ${res} aligns with overhead supply (INR ${targetRes}).`);
    } else {
      notes.push(`Resistance level INR ${res} misses key swing supply (~INR ${targetRes}).`);
    }
    return {
      scorePct: score,
      feedbackText: `${notes.join(' ')} ${explanation}`,
      isCorrect: score >= 70,
    };
  }

  // STOP_TARGET_PLACEMENT or SIMULATED_TRADE
  const dir = response.direction || 'LONG';
  const entry = Number(response.entryPrice);
  const stop = Number(response.stopLoss);
  const target = Number(response.targetPrice);
  const rationale = String(response.reasoning || '').trim();

  if (!Number.isFinite(entry) || !Number.isFinite(stop) || !Number.isFinite(target)) {
    throw new AppError(400, 'PLAN_PRICES_REQUIRED', 'Enter valid entry, stop-loss, and target prices.');
  }

  const risk = Math.abs(entry - stop);
  const reward = dir === 'LONG' ? target - entry : entry - target;
  if (risk <= 0 || reward <= 0) {
    throw new AppError(
      400,
      'INVALID_STOP_OR_TARGET',
      'Stop-loss and target must be placed on valid sides of your entry price.'
    );
  }

  const rr = Number((reward / risk).toFixed(2));
  const minRr = Number(sol.minRiskReward || 1.5);
  const expectedDir = sol.expectedDirection || 'LONG';

  if (dir === expectedDir) {
    score += 30;
    notes.push(`Direction (${dir}) matches historical structure.`);
  } else {
    notes.push(`Direction (${dir}) trades against historical ${expectedDir} structure.`);
  }

  if (rr >= minRr) {
    score += 35;
    notes.push(`Planned Risk:Reward 1:${rr} satisfies minimum 1:${minRr} discipline.`);
  } else {
    score += 10;
    notes.push(`Planned Risk:Reward 1:${rr} is tight relative to 1:${minRr} benchmark.`);
  }

  if (sol.expectedStopMax && dir === 'LONG' && stop <= Number(sol.expectedStopMax) && stop >= Number(sol.expectedStopMin || 0)) {
    score += 20;
    notes.push(`Stop-loss INR ${stop} sits cleanly below structural invalidation.`);
  } else if (sol.expectedStopMin && dir === 'SHORT' && stop >= Number(sol.expectedStopMin)) {
    score += 20;
    notes.push(`Stop-loss INR ${stop} respects overhead invalidation.`);
  } else {
    score += 10;
    notes.push('Check whether stop-loss avoids normal daily candle noise.');
  }

  if (rationale.length >= 20) {
    score += 15;
    notes.push('Trade thesis documented.');
  } else {
    notes.push('Document clear invalidation reasoning (20+ chars).');
  }

  return {
    scorePct: Math.min(100, score),
    feedbackText: `${notes.join(' ')} ${explanation}`,
    isCorrect: score >= 70,
  };
}

/**
 * Lists compliant (>= 30 days old) practice lab chart exercises.
 * @param {{ courseId?: string, type?: string }} query
 * @param {{ id: string }|null} user
 */
export async function listPracticeExercises(query = {}, user = null) {
  const rows = await practiceRepo.listExercises({
    courseId: query.courseId || null,
    type: query.type || null,
    userId: user?.id || null,
  });
  return rows.map((ex) => sanitizeExerciseForStudent(ex));
}

/**
 * Fetches one chart exercise by slug, enforcing 30-day compliance.
 * @param {string} slug
 * @param {{ id: string }|null} user
 */
export async function getPracticeExercise(slug, user = null) {
  const ex = await practiceRepo.findExerciseBySlug(slug, user?.id || null);
  if (!ex || !isHistoricalDataCompliant(ex.candleEndAt)) {
    throw new AppError(404, 'EXERCISE_NOT_FOUND', 'Practice exercise not found.');
  }
  return sanitizeExerciseForStudent(ex);
}

/**
 * Evaluates and records a student's attempt on a historical chart exercise.
 * @param {string} slug
 * @param {string} userId
 * @param {object} responseJson
 */
export async function submitPracticeAttempt(slug, userId, responseJson) {
  const ex = await practiceRepo.findExerciseBySlug(slug, userId);
  if (!ex || !isHistoricalDataCompliant(ex.candleEndAt)) {
    throw new AppError(404, 'EXERCISE_NOT_FOUND', 'Practice exercise not found.');
  }

  const evaluation = evaluatePracticeSubmission(ex, responseJson);
  const attempt = await practiceRepo.createAttemptRecord({
    exerciseId: ex.id,
    userId,
    responseJson,
    scorePct: evaluation.scorePct,
    feedbackText: evaluation.feedbackText,
  });

  return {
    attempt,
    evaluation,
  };
}

/**
 * Allows verified educators or admins to publish a 30-day+ historical chart exercise.
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function createPracticeExercise(user, input) {
  const candleEndAt = new Date(input.candleEndAt);
  if (!isHistoricalDataCompliant(candleEndAt)) {
    throw new AppError(
      400,
      'HISTORICAL_DATA_30_DAYS_REQUIRED',
      'Practice exercises must use historical price series at least 30 days old.'
    );
  }

  if (input.courseId) {
    const course = await practiceRepo.findCourseOwnership(input.courseId);
    if (!course) {
      throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
    }
    if (course.educatorId !== user.id && !user.roles.includes('ADMIN')) {
      throw new AppError(403, 'FORBIDDEN', 'You can only attach exercises to your own courses.');
    }
  }

  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const created = await practiceRepo.createExerciseRecord({
    courseId: input.courseId || null,
    slug,
    title: input.title,
    prompt: input.prompt,
    type: input.type,
    symbol: input.symbol.toUpperCase(),
    exchange: input.exchange || 'NSE',
    timeframe: input.timeframe || '1D',
    candleEndAt,
    candlesJson: input.candlesJson,
    solutionJson: input.solutionJson,
    isPublicDemo: Boolean(input.isPublicDemo && user.roles.includes('ADMIN')),
  });

  return created;
}

/**
 * Lists all chart exercises for a course with solution payloads for CMS authoring.
 * @param {string} courseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function getAllExercisesForAdmin() {
  return practiceRepo.listAllExercisesForAdmin();
}

export async function getCourseExercisesForBuilder(courseId, user) {
  const course = await practiceRepo.findCourseOwnership(courseId);
  if (!course) {
    throw new AppError(404, 'COURSE_NOT_FOUND', 'Course not found.');
  }
  const canInspect =
    course.educatorId === user.id ||
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER');
  if (!canInspect) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to manage these exercises.');
  }
  return practiceRepo.listExercisesForBuilder(courseId);
}

/**
 * Updates an existing 30-day+ historical chart exercise owned by the educator or Admin.
 * @param {string} exerciseId
 * @param {{ id: string, roles: string[] }} user
 * @param {object} input
 */
export async function updatePracticeExercise(exerciseId, user, input) {
  const ex = await practiceRepo.findExerciseById(exerciseId);
  if (!ex) {
    throw new AppError(404, 'EXERCISE_NOT_FOUND', 'Practice exercise not found.');
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (ex.course) {
    if (ex.course.educatorId !== user.id && !isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'You can only edit exercises for your own courses.');
    }
  } else if (!isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only admins can edit unattached exercises.');
  }

  const updateData = {};
  if (input.title !== undefined) updateData.title = input.title;
  if (input.prompt !== undefined) updateData.prompt = input.prompt;
  if (input.type !== undefined) updateData.type = input.type;
  if (input.symbol !== undefined) updateData.symbol = input.symbol.toUpperCase();
  if (input.exchange !== undefined) updateData.exchange = input.exchange;
  if (input.timeframe !== undefined) updateData.timeframe = input.timeframe;
  if (input.candlesJson !== undefined) updateData.candlesJson = input.candlesJson;
  if (input.solutionJson !== undefined) updateData.solutionJson = input.solutionJson;
  if (input.isPublicDemo !== undefined && isAdmin) {
    updateData.isPublicDemo = Boolean(input.isPublicDemo);
  }
  if (input.candleEndAt !== undefined) {
    const candleEndAt = new Date(input.candleEndAt);
    if (!isHistoricalDataCompliant(candleEndAt)) {
      throw new AppError(
        400,
        'HISTORICAL_DATA_30_DAYS_REQUIRED',
        'Practice exercises must use historical price series at least 30 days old.'
      );
    }
    updateData.candleEndAt = candleEndAt;
  }

  return practiceRepo.updateExerciseRecord(exerciseId, updateData);
}

/**
 * Soft-deletes a chart exercise owned by the educator or Admin.
 * @param {string} exerciseId
 * @param {{ id: string, roles: string[] }} user
 */
export async function deletePracticeExercise(exerciseId, user) {
  const ex = await practiceRepo.findExerciseById(exerciseId);
  if (!ex) {
    throw new AppError(404, 'EXERCISE_NOT_FOUND', 'Practice exercise not found.');
  }
  const isAdmin = user.roles.includes('ADMIN');
  if (ex.course) {
    if (ex.course.educatorId !== user.id && !isAdmin) {
      throw new AppError(403, 'FORBIDDEN', 'You can only delete exercises for your own courses.');
    }
  } else if (!isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only admins can delete unattached exercises.');
  }

  await practiceRepo.softDeleteExerciseRecord(exerciseId);
  return { deleted: true };
}
