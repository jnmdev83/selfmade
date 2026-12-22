import { prisma } from '../../config/db.js';

export function listUpcomingSlots({ educatorId = null, mode = null } = {}) {
  return prisma.mentorshipSlot.findMany({
    where: {
      isCancelled: false,
      startsAt: { gte: new Date(Date.now() - 2 * 60 * 60 * 1000) },
      ...(educatorId ? { educatorId } : {}),
      ...(mode ? { mode } : {}),
    },
    orderBy: [{ startsAt: 'asc' }],
    include: {
      educator: {
        select: {
          id: true,
          profile: { select: { fullName: true, displayName: true } },
          educatorProfile: { select: { id: true, headline: true, specialisations: true } },
        },
      },
      bookings: {
        where: { status: { not: 'CANCELLED' } },
        select: { id: true, studentId: true, status: true },
      },
    },
  });
}

export function listStudentBookings(studentId) {
  return prisma.mentorshipBooking.findMany({
    where: { studentId },
    orderBy: [{ bookedAt: 'desc' }],
    include: {
      slot: {
        include: {
          educator: {
            select: {
              id: true,
              profile: { select: { fullName: true, displayName: true } },
            },
          },
        },
      },
    },
  });
}

export function listEducatorHostedSlots(educatorId, isAdmin = false) {
  return prisma.mentorshipSlot.findMany({
    where: isAdmin ? {} : { educatorId },
    orderBy: [{ startsAt: 'desc' }],
    include: {
      educator: {
        select: { id: true, profile: { select: { fullName: true } } },
      },
      bookings: {
        orderBy: [{ bookedAt: 'asc' }],
        include: {
          student: { select: { id: true, email: true, profile: { select: { fullName: true } } } },
        },
      },
    },
  });
}

export function findBookingWithSlot(bookingId) {
  return prisma.mentorshipBooking.findUnique({
    where: { id: bookingId },
    include: { slot: true },
  });
}
