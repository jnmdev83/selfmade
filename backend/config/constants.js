/**
 * Shared domain constants, roles, status enums, and compliance helpers.
 * Plain JavaScript only — no TypeScript.
 */

export const ROLES = Object.freeze({
  STUDENT: 'STUDENT',
  EDUCATOR: 'EDUCATOR',
  QUALITY_MANAGER: 'QUALITY_MANAGER',
  ADMIN: 'ADMIN',
});

export const COURSE_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
  APPROVED: 'APPROVED',
  PUBLISHED: 'PUBLISHED',
  SUSPENDED: 'SUSPENDED',
});

export const EDUCATOR_VERIFICATION_STATUS = Object.freeze({
  PENDING: 'PENDING',
  UNDER_REVIEW: 'UNDER_REVIEW',
  CHANGES_REQUESTED: 'CHANGES_REQUESTED',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
  SUSPENDED: 'SUSPENDED',
});

export const VIDEO_PROVIDER = Object.freeze({
  BACKBLAZE: 'BACKBLAZE',
  YOUTUBE: 'YOUTUBE',
});

export const TRADING_STYLES = Object.freeze({
  DELIVERY: 'DELIVERY',
  SWING: 'SWING',
  INTRADAY: 'INTRADAY',
});

export const COURSE_FORMATS = Object.freeze({
  RECORDED: 'RECORDED',
  LIVE: 'LIVE',
  HYBRID: 'HYBRID',
});

export const COURSE_LEVELS = Object.freeze({
  BEGINNER: 'BEGINNER',
  INTERMEDIATE: 'INTERMEDIATE',
  ADVANCED: 'ADVANCED',
});

export const LOOP_STEPS = Object.freeze([
  { key: 'learn', label: 'Learn', description: 'Lessons, concepts, and guided notes' },
  { key: 'practise', label: 'Practise', description: 'Chart exercises and simulated setups' },
  { key: 'review', label: 'Review', description: 'Educator margin notes and journal checks' },
  { key: 'improve', label: 'Improve', description: 'Assessments, risk discipline, and next focus' },
]);

export const DEFAULT_GRADING_RUBRIC = Object.freeze([
  { key: 'trend', label: 'Trend reading', maxMarks: 20 },
  { key: 'setup', label: 'Setup quality', maxMarks: 20 },
  { key: 'entry', label: 'Entry timing', maxMarks: 20 },
  { key: 'risk', label: 'Risk and stop-loss', maxMarks: 20 },
  { key: 'exit', label: 'Exit discipline', maxMarks: 20 },
]);

export const SECURITIES_DATA_MIN_AGE_DAYS = 30;
export const MIN_USER_AGE_YEARS = 18;

/**
 * Checks whether a historical market data timestamp satisfies the 30-day age rule.
 * @param {Date|string|number} dataDate - Date of the candle or market observation.
 * @param {Date} [referenceDate] - Reference date (defaults to now).
 * @returns {boolean} True when dataDate is at least 30 full days old.
 */
export function isHistoricalDataCompliant(dataDate, referenceDate = new Date()) {
  const parsed = new Date(dataDate);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }
  const cutoff = new Date(referenceDate.getTime() - SECURITIES_DATA_MIN_AGE_DAYS * 24 * 60 * 60 * 1000);
  return parsed.getTime() <= cutoff.getTime();
}

const BLOCKED_TIP_PATTERNS = [
  /\b(?:guaranteed|sure\s*shot|100%\s*profit|double\s*your\s*money|risk[\s-]*free\s*return)\b/i,
  /\b(?:buy|short|sell)\s+(?:now|tomorrow|today|immediately)\s+(?:at|above|below)\s+\d+/i,
  /\b(?:jackpot|multibagger)\s+(?:call|tip|pick|stock)\b/i,
  /\b(?:intraday|btst|stbt)\s+(?:tip|call)\b/i,
];

/**
 * Checks whether user-submitted text contains prohibited stock tips or profit guarantees.
 * @param {string} text
 * @returns {boolean}
 */
export function containsBlockedStockTip(text) {
  const value = String(text || '');
  return BLOCKED_TIP_PATTERNS.some((re) => re.test(value));
}
