import { AppError } from '../../utils/errors.js';
import { isHistoricalDataCompliant } from '../../config/constants.js';
import * as journalRepo from './journal.repository.js';

function computePlannedRiskReward(direction, entry, stopLoss, target) {
  const risk = Math.abs(entry - stopLoss);
  if (risk <= 0) {
    throw new AppError(400, 'INVALID_STOP_LOSS', 'Stop-loss must differ from entry price.');
  }
  const reward = direction === 'LONG' ? target - entry : entry - target;
  if (reward <= 0) {
    throw new AppError(
      400,
      'INVALID_TARGET_PRICE',
      direction === 'LONG'
        ? 'For LONG entries, target price must be above entry price.'
        : 'For SHORT entries, target price must be below entry price.'
    );
  }
  return Number((reward / risk).toFixed(2));
}

function computeEntryOutcome(row) {
  const entry = Number(row.entryPrice);
  const stop = Number(row.stopLoss);
  const target = Number(row.targetPrice);
  const exit = row.exitPrice !== null && row.exitPrice !== undefined ? Number(row.exitPrice) : null;
  const qty = Number(row.quantity);

  let realisedPnlInr = null;
  let resultStatus = 'OPEN';
  if (exit !== null) {
    const diff = row.direction === 'LONG' ? exit - entry : entry - exit;
    realisedPnlInr = Number((diff * qty).toFixed(2));
    resultStatus = realisedPnlInr > 0 ? 'WIN' : realisedPnlInr < 0 ? 'LOSS' : 'BREAKEVEN';
  }

  return {
    id: row.id,
    userId: row.userId,
    symbol: row.symbol,
    exchange: row.exchange,
    tradeDate: row.tradeDate,
    style: row.style,
    direction: row.direction,
    entryPrice: entry,
    stopLoss: stop,
    targetPrice: target,
    exitPrice: exit,
    quantity: qty,
    plannedRiskReward: Number(row.plannedRiskReward),
    setupName: row.setupName,
    entryReason: row.entryReason,
    exitReason: row.exitReason,
    mistakes: row.mistakes,
    lessonsLearned: row.lessonsLearned,
    isSharedWithEducator: row.isSharedWithEducator,
    canShare: isHistoricalDataCompliant(row.tradeDate),
    realisedPnlInr,
    resultStatus,
    attachments: row.attachments || [],
    createdAt: row.createdAt,
  };
}

function buildAnalytics(entries) {
  const totalEntries = entries.length;
  const closed = entries.filter((e) => e.resultStatus !== 'OPEN');
  const wins = closed.filter((e) => e.resultStatus === 'WIN').length;
  const losses = closed.filter((e) => e.resultStatus === 'LOSS').length;
  const breakeven = closed.filter((e) => e.resultStatus === 'BREAKEVEN').length;

  const winRatePct = closed.length > 0 ? Math.round((wins / closed.length) * 100) : 0;
  const avgPlannedRR =
    totalEntries > 0
      ? Number(
          (entries.reduce((s, e) => s + e.plannedRiskReward, 0) / totalEntries).toFixed(2)
        )
      : 0;
  const totalNetResultInr = Number(
    closed.reduce((s, e) => s + (e.realisedPnlInr || 0), 0).toFixed(2)
  );
  const avgResultInr =
    closed.length > 0 ? Number((totalNetResultInr / closed.length).toFixed(2)) : 0;

  const completedLogs = entries.filter(
    (e) => e.exitPrice !== null && Boolean(e.lessonsLearned?.trim())
  ).length;
  const completionPct =
    totalEntries > 0 ? Math.round((completedLogs / totalEntries) * 100) : 0;

  const setupMap = new Map();
  const mistakeMap = new Map();

  for (const e of entries) {
    const key = e.setupName || 'General setup';
    if (!setupMap.has(key)) {
      setupMap.set(key, { setupName: key, count: 0, closed: 0, wins: 0, rrSum: 0 });
    }
    const st = setupMap.get(key);
    st.count += 1;
    st.rrSum += e.plannedRiskReward;
    if (e.resultStatus !== 'OPEN') {
      st.closed += 1;
      if (e.resultStatus === 'WIN') st.wins += 1;
    }

    if (e.mistakes?.trim()) {
      for (const rawTag of e.mistakes.split(/[,\n;]+/)) {
        const tag = rawTag.trim();
        if (tag) {
          mistakeMap.set(tag, (mistakeMap.get(tag) || 0) + 1);
        }
      }
    }
  }

  const strategyPerformance = [...setupMap.values()].map((s) => ({
    setupName: s.setupName,
    count: s.count,
    closed: s.closed,
    wins: s.wins,
    winRatePct: s.closed > 0 ? Math.round((s.wins / s.closed) * 100) : 0,
    avgPlannedRR: Number((s.rrSum / s.count).toFixed(2)),
  }));

  const commonMistakes = [...mistakeMap.entries()]
    .map(([mistake, count]) => ({ mistake, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    selfReportedDisclaimer:
      'Self-reported and unverified educational trade log. Entries within 30 days remain strictly private.',
    totalEntries,
    openCount: totalEntries - closed.length,
    closedCount: closed.length,
    wins,
    losses,
    breakeven,
    winRatePct,
    avgPlannedRR,
    totalNetResultInr,
    avgResultInr,
    completionPct,
    strategyPerformance,
    commonMistakes,
  };
}

/**
 * Returns a student's trading journal entries and self-reported analytics.
 * @param {string} userId
 * @param {object} query
 */
export async function getMyJournal(userId, query = {}) {
  const rows = await journalRepo.listUserEntries(userId, query);
  const allRows =
    query.style || query.direction || query.q ? await journalRepo.listUserEntries(userId) : rows;

  const entries = rows.map(computeEntryOutcome);
  const analytics = buildAnalytics(allRows.map(computeEntryOutcome));
  return { entries, analytics };
}

/**
 * Logs a new trading journal entry and enforces the 30-day privacy rule on sharing.
 * @param {string} userId
 * @param {object} input
 */
export async function createJournalEntry(userId, input) {
  const tradeDate = new Date(input.tradeDate);
  const canShare = isHistoricalDataCompliant(tradeDate);
  if (input.isSharedWithEducator && !canShare) {
    throw new AppError(
      400,
      'JOURNAL_PRIVACY_30_DAYS',
      'Entries dated within 30 days remain strictly private to you and cannot be shared with educators.'
    );
  }

  const plannedRiskReward = computePlannedRiskReward(
    input.direction,
    input.entryPrice,
    input.stopLoss,
    input.targetPrice
  );

  const created = await journalRepo.createEntryRecord(
    {
      userId,
      symbol: input.symbol.toUpperCase(),
      exchange: input.exchange || 'NSE',
      tradeDate,
      style: input.style,
      direction: input.direction,
      entryPrice: input.entryPrice,
      stopLoss: input.stopLoss,
      targetPrice: input.targetPrice,
      exitPrice: input.exitPrice ?? null,
      quantity: input.quantity,
      plannedRiskReward,
      setupName: input.setupName,
      entryReason: input.entryReason,
      exitReason: input.exitReason || null,
      mistakes: input.mistakes || null,
      lessonsLearned: input.lessonsLearned || null,
      isSharedWithEducator: Boolean(input.isSharedWithEducator && canShare),
    },
    input.attachments || []
  );

  return computeEntryOutcome(created);
}

/**
 * Updates a student's own journal entry, enforcing the 30-day privacy rule on educator sharing.
 * @param {string} entryId
 * @param {string} userId
 * @param {object} input
 */
export async function updateJournalEntry(entryId, userId, input) {
  const existing = await journalRepo.findEntryById(entryId);
  if (!existing) {
    throw new AppError(404, 'JOURNAL_ENTRY_NOT_FOUND', 'Journal entry not found.');
  }
  if (existing.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only edit your own journal entries.');
  }

  const nextDate = input.tradeDate ? new Date(input.tradeDate) : existing.tradeDate;
  const nextShare =
    input.isSharedWithEducator !== undefined
      ? Boolean(input.isSharedWithEducator)
      : existing.isSharedWithEducator;

  if (nextShare && !isHistoricalDataCompliant(nextDate)) {
    throw new AppError(
      400,
      'JOURNAL_PRIVACY_30_DAYS',
      'Entries dated within 30 days remain strictly private to you and cannot be shared with educators.'
    );
  }

  const nextDirection = input.direction || existing.direction;
  const nextEntry = input.entryPrice ?? Number(existing.entryPrice);
  const nextStop = input.stopLoss ?? Number(existing.stopLoss);
  const nextTarget = input.targetPrice ?? Number(existing.targetPrice);
  const plannedRiskReward = computePlannedRiskReward(
    nextDirection,
    nextEntry,
    nextStop,
    nextTarget
  );

  const updated = await journalRepo.updateEntryRecord(
    entryId,
    {
      ...(input.symbol !== undefined ? { symbol: input.symbol.toUpperCase() } : {}),
      ...(input.exchange !== undefined ? { exchange: input.exchange } : {}),
      ...(input.tradeDate !== undefined ? { tradeDate: nextDate } : {}),
      ...(input.style !== undefined ? { style: input.style } : {}),
      ...(input.direction !== undefined ? { direction: input.direction } : {}),
      ...(input.entryPrice !== undefined ? { entryPrice: input.entryPrice } : {}),
      ...(input.stopLoss !== undefined ? { stopLoss: input.stopLoss } : {}),
      ...(input.targetPrice !== undefined ? { targetPrice: input.targetPrice } : {}),
      ...(input.exitPrice !== undefined ? { exitPrice: input.exitPrice } : {}),
      ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
      plannedRiskReward,
      ...(input.setupName !== undefined ? { setupName: input.setupName } : {}),
      ...(input.entryReason !== undefined ? { entryReason: input.entryReason } : {}),
      ...(input.exitReason !== undefined ? { exitReason: input.exitReason || null } : {}),
      ...(input.mistakes !== undefined ? { mistakes: input.mistakes || null } : {}),
      ...(input.lessonsLearned !== undefined
        ? { lessonsLearned: input.lessonsLearned || null }
        : {}),
      ...(input.isSharedWithEducator !== undefined
        ? { isSharedWithEducator: nextShare }
        : {}),
    },
    input.attachments || []
  );

  return computeEntryOutcome(updated);
}

/**
 * Deletes a student's own journal entry.
 * @param {string} entryId
 * @param {string} userId
 */
export async function deleteJournalEntry(entryId, userId) {
  const existing = await journalRepo.findEntryById(entryId);
  if (!existing) {
    throw new AppError(404, 'JOURNAL_ENTRY_NOT_FOUND', 'Journal entry not found.');
  }
  if (existing.userId !== userId) {
    throw new AppError(403, 'FORBIDDEN', 'You can only delete your own journal entries.');
  }
  await journalRepo.softDeleteEntry(entryId);
  return { deleted: true };
}

/**
 * Lists educator-shared journal entries (strictly >= 30 days old) for students enrolled with the educator.
 * @param {{ id: string, roles: string[] }} user
 * @param {{ studentId?: string }} query
 */
export async function listSharedStudentJournals(user, query = {}) {
  const isAdmin = user.roles.includes('ADMIN');
  const rows = await journalRepo.listSharedEntriesForEducator(user.id, {
    isAdmin,
    studentId: query.studentId || null,
  });

  return rows.map((row) => ({
    ...computeEntryOutcome(row),
    studentName: row.user?.profile?.fullName || row.user?.email || '',
    studentEmail: row.user?.email || '',
  }));
}
