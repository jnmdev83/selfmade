import crypto from 'node:crypto';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { recordAuditLog } from '../../services/audit.service.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as revenueRepo from './revenue.repository.js';

function paiseToInr(paise) {
  return Math.round(Number(paise || 0) / 100);
}

/**
 * Returns the signed-in educator's sales, platform fees, TDS, net earnings, refunds,
 * per-course breakdown, pending/paid balances, and payout history.
 * @param {string} educatorId
 */
export async function getEducatorRevenueDashboard(educatorId) {
  const { earnings, payouts, refunds } = await revenueRepo.getEducatorEarningsData(educatorId);

  let grossPaise = 0;
  let platformFeePaise = 0;
  let tdsPaise = 0;
  let netPaise = 0;
  let pendingSettlementPaise = 0;
  let availablePaise = 0;
  let paidOutPaise = 0;
  let reversedPaise = 0;

  const courseMap = new Map();

  for (const e of earnings) {
    const c = e.commission;
    const ord = c?.payment?.order;
    const course = ord?.course;
    const isRev = e.status === 'REVERSED';

    if (!isRev) {
      grossPaise += c?.grossPaise || 0;
      platformFeePaise += c?.platformFeePaise || 0;
      tdsPaise += c?.tdsPaise || 0;
      netPaise += e.amountPaise;
    } else {
      reversedPaise += e.amountPaise;
    }

    if (e.status === 'PENDING_SETTLEMENT') pendingSettlementPaise += e.amountPaise;
    if (e.status === 'AVAILABLE') availablePaise += e.amountPaise;
    if (e.status === 'PAID_OUT') paidOutPaise += e.amountPaise;

    if (course) {
      if (!courseMap.has(course.id)) {
        courseMap.set(course.id, {
          courseId: course.id,
          courseTitle: course.title,
          salesCount: 0,
          grossInr: 0,
          platformFeeInr: 0,
          netInr: 0,
          refundedCount: 0,
        });
      }
      const entry = courseMap.get(course.id);
      if (!isRev) {
        entry.salesCount += 1;
        entry.grossInr += paiseToInr(c?.grossPaise || 0);
        entry.platformFeeInr += paiseToInr(c?.platformFeePaise || 0);
        entry.netInr += paiseToInr(e.amountPaise);
      } else {
        entry.refundedCount += 1;
      }
    }
  }

  const refundsPaise = refunds.reduce((sum, r) => sum + (r.amountPaise || 0), 0);

  return {
    summary: {
      salesCount: earnings.filter((e) => e.status !== 'REVERSED').length,
      grossInr: paiseToInr(grossPaise),
      platformFeeInr: paiseToInr(platformFeePaise),
      tdsInr: paiseToInr(tdsPaise),
      refundsInr: paiseToInr(refundsPaise || reversedPaise),
      netInr: paiseToInr(netPaise),
      pendingPayoutInr: paiseToInr(pendingSettlementPaise + availablePaise),
      paidOutInr: paiseToInr(paidOutPaise),
    },
    courseBreakdown: [...courseMap.values()],
    ledger: earnings.slice(0, 40).map((e) => ({
      id: e.id,
      status: e.status,
      amountInr: paiseToInr(e.amountPaise),
      grossInr: paiseToInr(e.commission?.grossPaise || 0),
      platformFeePct: Number(e.commission?.platformFeePct || 0),
      courseTitle: e.commission?.payment?.order?.course?.title || 'Course',
      studentName:
        e.commission?.payment?.order?.user?.profile?.fullName ||
        e.commission?.payment?.order?.user?.email ||
        'Learner',
      receiptNumber: e.commission?.payment?.order?.receiptNumber || '',
      payoutReference: e.payout?.referenceNumber || null,
      createdAt: e.createdAt,
    })),
    payouts: payouts.map((p) => ({
      id: p.id,
      referenceNumber: p.referenceNumber,
      amountInr: paiseToInr(p.amountPaise),
      status: p.status,
      notes: p.notes,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    })),
  };
}

/**
 * Returns Admin configurable fee/GST/TDS rates, unsettled balances by educator, and payout history.
 */
export async function getAdminRevenueSummary() {
  const { settingsRows, pendingEarnings, payouts } = await revenueRepo.getAdminFinanceOverview();

  const rateMap = { platform_fee_pct: 20, gst_pct: 18, tds_pct: 1 };
  for (const row of settingsRows) {
    const val = Number(row.valueJson?.pct ?? row.valueJson?.value ?? row.valueJson);
    if (Number.isFinite(val)) {
      rateMap[row.key] = val;
    }
  }

  const byEducator = new Map();
  for (const e of pendingEarnings) {
    if (!byEducator.has(e.educatorId)) {
      byEducator.set(e.educatorId, {
        educatorId: e.educatorId,
        educatorName: e.educator?.profile?.fullName || e.educator?.email || 'Educator',
        educatorEmail: e.educator?.email || '',
        earningCount: 0,
        unpaidPaise: 0,
      });
    }
    const bucket = byEducator.get(e.educatorId);
    bucket.earningCount += 1;
    bucket.unpaidPaise += e.amountPaise;
  }

  return {
    rates: {
      platformFeePct: rateMap.platform_fee_pct,
      gstPct: rateMap.gst_pct,
      tdsPct: rateMap.tds_pct,
    },
    pendingByEducator: [...byEducator.values()].map((b) => ({
      educatorId: b.educatorId,
      educatorName: b.educatorName,
      educatorEmail: b.educatorEmail,
      earningCount: b.earningCount,
      unpaidInr: paiseToInr(b.unpaidPaise),
    })),
    payouts: payouts.map((p) => ({
      id: p.id,
      educatorId: p.educatorId,
      educatorName: p.educator?.profile?.fullName || p.educator?.email || '',
      referenceNumber: p.referenceNumber,
      amountInr: paiseToInr(p.amountPaise),
      status: p.status,
      notes: p.notes,
      paidAt: p.paidAt,
      createdAt: p.createdAt,
    })),
  };
}

/**
 * Updates configurable platform revenue share %, GST %, and TDS %.
 * @param {string} actorId
 * @param {{ platformFeePct?: number, gstPct?: number, tdsPct?: number }} input
 */
export async function updatePlatformRates(actorId, input) {
  const ops = [];
  if (input.platformFeePct !== undefined) {
    ops.push(
      revenueRepo.upsertPlatformRateSetting(
        'platform_fee_pct',
        { pct: input.platformFeePct },
        'Platform fee percentage deducted before educator settlement',
        actorId
      )
    );
  }
  if (input.gstPct !== undefined) {
    ops.push(
      revenueRepo.upsertPlatformRateSetting(
        'gst_pct',
        { pct: input.gstPct },
        'GST percentage included in course pricing',
        actorId
      )
    );
  }
  if (input.tdsPct !== undefined) {
    ops.push(
      revenueRepo.upsertPlatformRateSetting(
        'tds_pct',
        { pct: input.tdsPct },
        'TDS percentage withheld pending CA confirmation',
        actorId
      )
    );
  }
  await Promise.all(ops);

  await recordAuditLog({
    actorId,
    action: 'PLATFORM_RATES_UPDATED',
    entityType: 'SETTING',
    metaJson: input,
  });

  return getAdminRevenueSummary();
}

/**
 * Settles an educator's pending/available earnings into a recorded PAID payout transaction.
 * @param {string} actorId
 * @param {{ educatorId: string, notes?: string }} input
 */
export async function createEducatorPayout(actorId, input) {
  const result = await prisma.$transaction(async (tx) => {
    const eligible = await tx.educatorEarning.findMany({
      where: {
        educatorId: input.educatorId,
        status: { in: ['PENDING_SETTLEMENT', 'AVAILABLE'] },
        payoutId: null,
      },
    });

    const totalPaise = eligible.reduce((s, e) => s + e.amountPaise, 0);
    if (eligible.length === 0 || totalPaise <= 0) {
      throw new AppError(400, 'NO_UNPAID_EARNINGS', 'No unsettled educator earnings found to pay out.');
    }

    const referenceNumber = `PD-PAY-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const payout = await tx.payout.create({
      data: {
        educatorId: input.educatorId,
        amountPaise: totalPaise,
        referenceNumber,
        status: 'PAID',
        paidAt: new Date(),
        notes: input.notes || 'Settled via Practice Desk Admin payout console',
      },
    });

    await tx.educatorEarning.updateMany({
      where: { id: { in: eligible.map((e) => e.id) } },
      data: { payoutId: payout.id, status: 'PAID_OUT' },
    });

    return payout;
  });

  await recordAuditLog({
    actorId,
    action: 'PAYOUT_RECORDED',
    entityType: 'PAYOUT',
    entityId: result.id,
    metaJson: { educatorId: input.educatorId, amountPaise: result.amountPaise, referenceNumber: result.referenceNumber },
  });

  await dispatchNotification({
    userId: input.educatorId,
    type: 'PAYOUT_PAID',
    title: `Payout settled: INR ${paiseToInr(result.amountPaise).toLocaleString('en-IN')}`,
    body: `Reference ${result.referenceNumber} has been marked PAID.`,
    linkPath: '/revenue',
    emailChannel: 'emailPayments',
  });

  return {
    payout: {
      id: result.id,
      referenceNumber: result.referenceNumber,
      amountInr: paiseToInr(result.amountPaise),
      status: result.status,
      paidAt: result.paidAt,
    },
  };
}
