import * as studioRepo from './studio.repository.js';

function countCourseLessons(course) {
  return (course.modules || []).reduce((sum, m) => sum + (m.lessons?.length || 0), 0);
}

function summarizeEnrolmentsCompletion(enrolments, lessonCount) {
  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let progressSum = 0;

  for (const enr of enrolments || []) {
    const done = enr.lessonProgress?.length || 0;
    const pct = lessonCount > 0 ? Math.min(100, Math.round((done / lessonCount) * 100)) : 0;
    progressSum += pct;

    if (enr.completedAt || (lessonCount > 0 && done >= lessonCount)) {
      completedCount += 1;
    } else if (done > 0) {
      inProgressCount += 1;
    } else {
      notStartedCount += 1;
    }
  }

  const enrolledCount = enrolments?.length || 0;
  const avgProgressPct = enrolledCount > 0 ? Math.round(progressSum / enrolledCount) : 0;
  const completionRatePct =
    enrolledCount > 0 ? Math.round((completedCount / enrolledCount) * 100) : 0;

  return {
    enrolledCount,
    completedCount,
    inProgressCount,
    notStartedCount,
    avgProgressPct,
    completionRatePct,
  };
}

/**
 * Builds role-tailored Studio overview analytics for Educator, Quality Manager, and Admin.
 * @param {{ id: string, roles: string[] }} user
 */
export async function getStudioOverview(user) {
  const roles = user.roles || [];
  const isEducator = roles.includes('EDUCATOR') || roles.includes('ADMIN');
  const isQuality = roles.includes('QUALITY_MANAGER') || roles.includes('ADMIN');
  const isAdmin = roles.includes('ADMIN');

  const now = new Date();
  let educatorOverview = null;
  let qualityOverview = null;
  let adminOverview = null;

  // Run role sections sequentially to avoid spiking concurrent DB connections on pooled Postgres.
  const educatorResult = isEducator
    ? [
        await studioRepo.findEducatorCoursesAnalytics(user.id),
        await studioRepo.getEducatorNetEarningsPaise(user.id),
      ]
    : null;
  const q = isQuality ? await studioRepo.getQualityPipelineStats() : null;
  const a = isAdmin ? await studioRepo.getAdminPlatformStats() : null;

  if (educatorResult) {
    const [courses, netPaise] = educatorResult;

    let totalEnrolled = 0;
    let totalCompleted = 0;
    let totalInProgress = 0;
    let totalNotStarted = 0;
    let weightedProgressSum = 0;
    let totalCertificates = 0;
    let totalPendingGrading = 0;
    let totalUpcomingSessions = 0;
    let activeBatchesCount = 0;

    const courseAnalytics = [];
    const batchRows = [];
    const upcomingSessions = [];

    for (const c of courses) {
      const lessonCount = countCourseLessons(c);
      const stats = summarizeEnrolmentsCompletion(c.enrolments, lessonCount);
      const pendingGradingCount = (c.assignments || []).reduce(
        (sum, a) => sum + (a.submissions?.length || 0),
        0
      );
      const upcomingForCourse = (c.liveSessions || []).filter(
        (s) => s.status !== 'CANCELLED' && new Date(s.startsAt) >= now
      );

      totalEnrolled += stats.enrolledCount;
      totalCompleted += stats.completedCount;
      totalInProgress += stats.inProgressCount;
      totalNotStarted += stats.notStartedCount;
      weightedProgressSum += stats.avgProgressPct * stats.enrolledCount;
      totalCertificates += c._count?.certificates || 0;
      totalPendingGrading += pendingGradingCount;
      totalUpcomingSessions += upcomingForCourse.length;

      for (const sess of upcomingForCourse) {
        upcomingSessions.push({
          id: sess.id,
          courseId: c.id,
          courseTitle: c.title,
          batch: sess.batch || null,
          title: sess.title,
          platform: sess.platform,
          startsAt: sess.startsAt,
          durationMin: sess.durationMin,
          attendeeCount: sess._count?.attendances || 0,
        });
      }

      for (const b of c.batches || []) {
        if (b.status === 'ACTIVE') activeBatchesCount += 1;
        const batchEnrolments = (c.enrolments || []).filter((e) => e.batchId === b.id);
        const bStats = summarizeEnrolmentsCompletion(batchEnrolments, lessonCount);
        batchRows.push({
          id: b.id,
          courseId: c.id,
          courseTitle: c.title,
          courseSlug: c.slug,
          name: b.name,
          code: b.code,
          status: b.status,
          startDate: b.startDate,
          endDate: b.endDate,
          maxStudents: b.maxStudents,
          scheduleNote: b.scheduleNote,
          enrolledCount: bStats.enrolledCount,
          completedCount: bStats.completedCount,
          avgProgressPct: bStats.avgProgressPct,
          completionRatePct: bStats.completionRatePct,
          liveSessionsCount: b.liveSessions?.length || 0,
        });
      }

      courseAnalytics.push({
        id: c.id,
        slug: c.slug,
        title: c.title,
        status: c.status,
        format: c.format,
        level: c.level,
        priceInr: c.priceInr,
        moduleCount: c.modules?.length || 0,
        lessonCount,
        enrolledCount: stats.enrolledCount,
        completedCount: stats.completedCount,
        inProgressCount: stats.inProgressCount,
        notStartedCount: stats.notStartedCount,
        avgProgressPct: stats.avgProgressPct,
        completionRatePct: stats.completionRatePct,
        certificatesCount: c._count?.certificates || 0,
        pendingGradingCount,
        upcomingSessionsCount: upcomingForCourse.length,
        batchCount: c.batches?.length || 0,
      });
    }

    upcomingSessions.sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));

    educatorOverview = {
      summary: {
        totalCourses: courses.length,
        publishedCourses: courses.filter((c) => c.status === 'PUBLISHED').length,
        draftCourses: courses.filter((c) => c.status === 'DRAFT').length,
        changesRequestedCourses: courses.filter((c) => c.status === 'CHANGES_REQUESTED').length,
        totalEnrolled,
        completedCount: totalCompleted,
        inProgressCount: totalInProgress,
        notStartedCount: totalNotStarted,
        completionRatePct:
          totalEnrolled > 0 ? Math.round((totalCompleted / totalEnrolled) * 100) : 0,
        avgProgressPct:
          totalEnrolled > 0 ? Math.round(weightedProgressSum / totalEnrolled) : 0,
        certificatesIssued: totalCertificates,
        pendingGradingCount: totalPendingGrading,
        upcomingLiveSessionsCount: totalUpcomingSessions,
        activeBatchesCount,
        educatorNetInr: Math.round(netPaise / 100),
      },
      courses: courseAnalytics,
      batches: batchRows,
      upcomingSessions: upcomingSessions.slice(0, 6),
    };
  }

  if (q) {
    const appCounts = {
      pending: 0,
      underReview: 0,
      changesRequested: 0,
      verified: 0,
      rejected: 0,
      total: 0,
    };
    for (const g of q.appGroups) {
      const cnt = g._count._all;
      appCounts.total += cnt;
      if (g.verificationStatus === 'PENDING') appCounts.pending = cnt;
      if (g.verificationStatus === 'UNDER_REVIEW') appCounts.underReview = cnt;
      if (g.verificationStatus === 'CHANGES_REQUESTED') appCounts.changesRequested = cnt;
      if (g.verificationStatus === 'VERIFIED') appCounts.verified = cnt;
      if (g.verificationStatus === 'REJECTED') appCounts.rejected = cnt;
    }

    const courseCounts = {
      draft: 0,
      submitted: 0,
      underReview: 0,
      changesRequested: 0,
      approved: 0,
      published: 0,
      suspended: 0,
      total: 0,
    };
    for (const g of q.courseGroups) {
      const cnt = g._count._all;
      courseCounts.total += cnt;
      if (g.status === 'DRAFT') courseCounts.draft = cnt;
      if (g.status === 'SUBMITTED') courseCounts.submitted = cnt;
      if (g.status === 'UNDER_REVIEW') courseCounts.underReview = cnt;
      if (g.status === 'CHANGES_REQUESTED') courseCounts.changesRequested = cnt;
      if (g.status === 'APPROVED') courseCounts.approved = cnt;
      if (g.status === 'PUBLISHED') courseCounts.published = cnt;
      if (g.status === 'SUSPENDED') courseCounts.suspended = cnt;
    }

    qualityOverview = {
      applications: appCounts,
      courses: courseCounts,
      recentApplications: q.recentApps.map((a) => ({
        id: a.id,
        fullName: a.user?.profile?.fullName || a.user?.email || '',
        email: a.user?.email || '',
        headline: a.headline,
        tradingExperienceYears: a.tradingExperienceYears,
        verificationStatus: a.verificationStatus,
        updatedAt: a.updatedAt,
      })),
      recentCourses: q.recentCourses.map((c) => ({
        id: c.id,
        title: c.title,
        status: c.status,
        level: c.level,
        format: c.format,
        categoryName: c.category?.name || '',
        educatorName: c.educator?.profile?.fullName || c.educator?.email || '',
        updatedAt: c.updatedAt,
      })),
    };
  }

  if (a) {
    let students = 0;
    let educators = 0;
    let qualityManagers = 0;
    for (const ur of a.roleCounts) {
      if (ur.role?.code === 'STUDENT') students += 1;
      if (ur.role?.code === 'EDUCATOR') educators += 1;
      if (ur.role?.code === 'QUALITY_MANAGER') qualityManagers += 1;
    }

    const enrolments = { active: 0, completed: 0, refunded: 0 };
    for (const g of a.enrolmentStatusCounts) {
      if (g.status === 'ACTIVE') enrolments.active = g._count._all;
      if (g.status === 'REFUNDED') enrolments.refunded = g._count._all;
    }

    const batches = { total: 0, active: 0, upcoming: 0, completed: 0 };
    for (const g of a.batchStatusCounts) {
      const cnt = g._count._all;
      batches.total += cnt;
      if (g.status === 'ACTIVE') batches.active = cnt;
      if (g.status === 'UPCOMING') batches.upcoming = cnt;
      if (g.status === 'COMPLETED') batches.completed = cnt;
    }

    const platformCourseRows = a.courses.map((c) => {
      const lessonCount = countCourseLessons(c);
      const stats = summarizeEnrolmentsCompletion(c.enrolments, lessonCount);
      enrolments.completed += stats.completedCount;
      return {
        id: c.id,
        title: c.title,
        slug: c.slug,
        status: c.status,
        format: c.format,
        isOfficial: c.isOfficial,
        educatorName: c.educator?.profile?.fullName || c.educator?.email || '',
        enrolledCount: stats.enrolledCount,
        completedCount: stats.completedCount,
        avgProgressPct: stats.avgProgressPct,
        completionRatePct: stats.completionRatePct,
        batchCount: c._count?.batches || 0,
        certificatesCount: c._count?.certificates || 0,
      };
    });

    platformCourseRows.sort((x, y) => y.enrolledCount - x.enrolledCount);

    adminOverview = {
      users: {
        total: a.totalUsers,
        students,
        educators,
        qualityManagers,
        suspended: a.suspendedUsers,
      },
      courses: {
        total: a.courses.length,
        published: a.courses.filter((c) => c.status === 'PUBLISHED').length,
        official: a.courses.filter((c) => c.isOfficial).length,
        draft: a.courses.filter((c) => c.status === 'DRAFT').length,
        pendingReview: a.courses.filter((c) =>
          ['SUBMITTED', 'UNDER_REVIEW'].includes(c.status)
        ).length,
      },
      enrolments,
      batches,
      finance: {
        grossRevenueInr: Math.round((a.commissionAgg._sum?.grossPaise || 0) / 100),
        platformFeeInr: Math.round((a.commissionAgg._sum?.platformFeePaise || 0) / 100),
        educatorNetInr: Math.round((a.commissionAgg._sum?.educatorNetPaise || 0) / 100),
        refundedInr: Math.round((a.refundAgg._sum?.amountPaise || 0) / 100),
        paidOrdersCount: a.paidOrdersCount,
      },
      operations: {
        pendingEducatorApps:
          (qualityOverview?.applications?.pending || 0) +
          (qualityOverview?.applications?.underReview || 0),
        pendingCourseAudits:
          (qualityOverview?.courses?.submitted || 0) +
          (qualityOverview?.courses?.underReview || 0),
        upcomingLiveSessions: a.upcomingLiveSessions,
        certificatesIssued: a.certificatesIssued,
      },
      topCourses: platformCourseRows.slice(0, 8),
    };
  }

  return {
    roles,
    educatorOverview,
    qualityOverview,
    adminOverview,
  };
}

/**
 * Lists enrolled students and per-student progress, completion status, batch membership,
 * assignment scores, and help indicators for the educator's (or platform Admin's) courses.
 * @param {{ id: string, roles: string[] }} user
 * @param {{ courseId?: string, batchId?: string, completion?: string, q?: string, scope?: string }} query
 */
export async function listStudioStudents(user, query = {}) {
  const isAdmin = user.roles.includes('ADMIN');
  const scopeEducatorId = isAdmin && query.scope === 'all' ? null : user.id;

  const [enrolments, [courses, batches]] = await Promise.all([
    studioRepo.findStudioStudentEnrolments({
      educatorId: scopeEducatorId,
      courseId: query.courseId || null,
      batchId: query.batchId || null,
      q: query.q || null,
    }),
    studioRepo.findAuthorCourseAndBatchOptions(scopeEducatorId),
  ]);

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  let students = enrolments.map((enr) => {
    const totalLessons = countCourseLessons(enr.course);
    const completedLessons = (enr.lessonProgress || []).filter((p) => p.isCompleted).length;
    const progressPct =
      totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

    let completionBucket = 'NOT_STARTED';
    if (enr.completedAt || (totalLessons > 0 && completedLessons >= totalLessons)) {
      completionBucket = 'COMPLETED';
    } else if (completedLessons > 0) {
      completionBucket = 'IN_PROGRESS';
    }

    const courseSubs = (enr.user?.submissions || []).filter(
      (s) => s.assignment?.courseId === enr.courseId
    );
    const pendingSubmissionsCount = courseSubs.filter((s) => s.status === 'SUBMITTED').length;
    const resubmitCount = courseSubs.filter((s) => s.status === 'RESUBMIT_REQUESTED').length;
    const gradedSubs = courseSubs.filter((s) => s.evaluations?.[0]?.isPublished);
    const avgAssignmentScorePct =
      gradedSubs.length > 0
        ? Math.round(
            gradedSubs.reduce((sum, s) => {
              const max = s.assignment?.maxMarks || 100;
              return sum + ((s.evaluations?.[0]?.totalMarks || 0) / max) * 100;
            }, 0) / gradedSubs.length
          )
        : null;

    const courseCert = (enr.user?.certificates || []).find(
      (cert) => cert.courseId === enr.courseId
    );

    const needsHelp =
      resubmitCount > 0 ||
      (completionBucket === 'NOT_STARTED' && new Date(enr.enrolledAt).getTime() < sevenDaysAgo);

    return {
      enrolmentId: enr.id,
      userId: enr.userId,
      fullName: enr.user?.profile?.fullName || enr.user?.email || '',
      email: enr.user?.email || '',
      city: enr.user?.profile?.city || null,
      courseId: enr.courseId,
      courseTitle: enr.course?.title || '',
      courseSlug: enr.course?.slug || '',
      batchId: enr.batchId || null,
      batchName: enr.batch?.name || null,
      batchCode: enr.batch?.code || null,
      enrolledAt: enr.enrolledAt,
      completedAt: enr.completedAt,
      completedLessons,
      totalLessons,
      progressPct,
      completionBucket,
      submissionsCount: courseSubs.length,
      pendingSubmissionsCount,
      avgAssignmentScorePct,
      certificateCode: courseCert?.certificateCode || null,
      needsHelp,
    };
  });

  if (query.completion && query.completion !== 'ALL') {
    students = students.filter((s) => s.completionBucket === query.completion);
  }

  return {
    students,
    courses,
    batches,
  };
}
