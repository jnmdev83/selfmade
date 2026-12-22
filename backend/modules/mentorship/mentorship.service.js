import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/errors.js';
import { dispatchNotification } from '../notifications/notifications.repository.js';
import * as mentorRepo from './mentorship.repository.js';

/**
 * Lists upcoming 1:1 and group mentorship slots for public discovery and booking.
 * Join meeting URLs are hidden unless the caller already has a confirmed booking.
 * @param {{ educatorId?: string, mode?: string }} query
 * @param {{ id: string }|null} user
 */
export async function listAvailableSlots(query = {}, user = null) {
  const rows = await mentorRepo.listUpcomingSlots({
    educatorId: query.educatorId || null,
    mode: query.mode || null,
  });

  return rows.map((slot) => {
    const bookedCount = slot.bookings.length;
    const myBooking = user ? slot.bookings.find((b) => b.studentId === user.id) || null : null;
    const isHost = user && slot.educatorId === user.id;
    return {
      id: slot.id,
      educatorId: slot.educatorId,
      educatorProfileId: slot.educator?.educatorProfile?.id || null,
      educatorName:
        slot.educator?.profile?.fullName || slot.educator?.profile?.displayName || 'Mentor',
      educatorHeadline: slot.educator?.educatorProfile?.headline || '',
      specialisations: slot.educator?.educatorProfile?.specialisations || [],
      title: slot.title,
      mode: slot.mode,
      startsAt: slot.startsAt,
      durationMin: slot.durationMin,
      capacity: slot.capacity,
      seatsRemaining: Math.max(0, slot.capacity - bookedCount),
      feeInr: slot.feeInr,
      notes: slot.notes,
      myBookingId: myBooking?.id || null,
      meetingUrl: myBooking || isHost ? slot.meetingUrl : null,
    };
  });
}

/**
 * Returns the caller's student bookings (with meeting links and personalized learning plans)
 * and, for Educators/Admins, their hosted mentorship availability calendar & bookings.
 * @param {{ id: string, roles: string[] }} user
 */
export async function getMyMentorshipOverview(user) {
  const isHost = user.roles.includes('EDUCATOR') || user.roles.includes('ADMIN');
  const [bookings, hostedSlots] = await Promise.all([
    mentorRepo.listStudentBookings(user.id),
    isHost
      ? mentorRepo.listEducatorHostedSlots(user.id, user.roles.includes('ADMIN'))
      : Promise.resolve([]),
  ]);

  return {
    bookings: bookings.map((b) => ({
      id: b.id,
      status: b.status,
      goalNote: b.goalNote,
      learningPlanText: b.learningPlanText,
      bookedAt: b.bookedAt,
      slot: {
        id: b.slot.id,
        title: b.slot.title,
        mode: b.slot.mode,
        startsAt: b.slot.startsAt,
        durationMin: b.slot.durationMin,
        feeInr: b.slot.feeInr,
        meetingUrl: b.status !== 'CANCELLED' ? b.slot.meetingUrl : null,
        educatorName:
          b.slot.educator?.profile?.fullName || b.slot.educator?.profile?.displayName || 'Mentor',
      },
    })),
    hostedSlots: hostedSlots.map((s) => ({
      id: s.id,
      title: s.title,
      mode: s.mode,
      startsAt: s.startsAt,
      durationMin: s.durationMin,
      capacity: s.capacity,
      feeInr: s.feeInr,
      meetingUrl: s.meetingUrl,
      notes: s.notes,
      isCancelled: s.isCancelled,
      educatorName: s.educator?.profile?.fullName || '',
      bookings: s.bookings.map((b) => ({
        id: b.id,
        studentName: b.student?.profile?.fullName || b.student?.email || '',
        studentEmail: b.student?.email || '',
        goalNote: b.goalNote,
        learningPlanText: b.learningPlanText,
        status: b.status,
        bookedAt: b.bookedAt,
      })),
    })),
  };
}

/**
 * Creates a new 1:1 or group mentorship consultation slot on an educator's calendar.
 * @param {{ id: string }} user
 * @param {object} input
 */
export async function createMentorshipSlot(user, input) {
  const capacity = input.mode === 'ONE_TO_ONE' ? 1 : input.capacity || 10;
  return prisma.mentorshipSlot.create({
    data: {
      educatorId: user.id,
      title: input.title,
      mode: input.mode,
      startsAt: new Date(input.startsAt),
      durationMin: input.durationMin,
      capacity,
      feeInr: input.feeInr || 0,
      meetingUrl: input.meetingUrl,
      notes: input.notes || null,
    },
  });
}

/**
 * Books an available consultation slot inside a transaction enforcing seat capacity.
 * @param {string} slotId
 * @param {{ id: string, profile?: object }} user
 * @param {{ goalNote: string }} input
 */
export async function bookMentorshipSlot(slotId, user, input) {
  const booking = await prisma.$transaction(async (tx) => {
    const slot = await tx.mentorshipSlot.findUnique({
      where: { id: slotId },
      include: { bookings: { where: { status: { not: 'CANCELLED' } } } },
    });
    if (!slot || slot.isCancelled) {
      throw new AppError(404, 'SLOT_NOT_FOUND', 'Mentorship slot not found or cancelled.');
    }
    if (slot.educatorId === user.id) {
      throw new AppError(400, 'CANNOT_BOOK_OWN_SLOT', 'You cannot book your own mentorship slot.');
    }

    const existing = await tx.mentorshipBooking.findUnique({
      where: { slotId_studentId: { slotId, studentId: user.id } },
    });
    if (existing && existing.status !== 'CANCELLED') {
      throw new AppError(409, 'ALREADY_BOOKED', 'You have already booked this mentorship slot.');
    }
    if (slot.bookings.length >= slot.capacity) {
      throw new AppError(409, 'SLOT_FULL', 'No seats left in this mentorship slot.');
    }

    const saved = existing
      ? await tx.mentorshipBooking.update({
          where: { id: existing.id },
          data: { status: 'BOOKED', goalNote: input.goalNote },
          include: { slot: true },
        })
      : await tx.mentorshipBooking.create({
          data: {
            slotId,
            studentId: user.id,
            goalNote: input.goalNote,
            status: 'BOOKED',
          },
          include: { slot: true },
        });
    return saved;
  });

  await dispatchNotification({
    userId: booking.slot.educatorId,
    type: 'MENTORSHIP_BOOKED',
    title: `New mentorship booking: ${booking.slot.title}`,
    body: `Goal: ${input.goalNote.slice(0, 120)}`,
    linkPath: '/mentorship',
  });

  return booking;
}

/**
 * Updates a mentorship booking: student may cancel, or hosting educator/Admin may mark COMPLETED
 * and attach a personalized study learning plan.
 * @param {string} bookingId
 * @param {{ id: string, roles: string[] }} user
 * @param {{ status?: string, learningPlanText?: string }} input
 */
export async function updateMentorshipBooking(bookingId, user, input) {
  const existing = await mentorRepo.findBookingWithSlot(bookingId);
  if (!existing) {
    throw new AppError(404, 'BOOKING_NOT_FOUND', 'Mentorship booking not found.');
  }
  const isStudent = existing.studentId === user.id;
  const isHost = existing.slot.educatorId === user.id || user.roles.includes('ADMIN');

  if (!isStudent && !isHost) {
    throw new AppError(403, 'FORBIDDEN', 'Not authorised to modify this booking.');
  }

  if (isStudent && !isHost) {
    if (input.status !== 'CANCELLED') {
      throw new AppError(403, 'FORBIDDEN', 'Students can only cancel their booking.');
    }
    return prisma.mentorshipBooking.update({
      where: { id: bookingId },
      data: { status: 'CANCELLED' },
    });
  }

  const updated = await prisma.mentorshipBooking.update({
    where: { id: bookingId },
    data: {
      ...(input.status ? { status: input.status } : {}),
      ...(input.learningPlanText !== undefined ? { learningPlanText: input.learningPlanText } : {}),
    },
  });

  if (input.learningPlanText) {
    await dispatchNotification({
      userId: existing.studentId,
      type: 'LEARNING_PLAN_UPDATED',
      title: `Personalized learning plan ready (${existing.slot.title})`,
      body: input.learningPlanText.slice(0, 140),
      linkPath: '/mentorship',
    });
  }

  return updated;
}
