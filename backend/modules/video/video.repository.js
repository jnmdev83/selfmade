import { prisma } from '../../config/db.js';

export function findLessonForVideoAction(lessonId) {
  return prisma.lesson.findFirst({
    where: { id: lessonId, deletedAt: null },
    include: {
      video: true,
      module: {
        include: {
          course: {
            select: {
              id: true,
              educatorId: true,
              priceInr: true,
              status: true,
            },
          },
        },
      },
    },
  });
}

export function findActiveEnrolment(userId, courseId) {
  return prisma.enrolment.findFirst({
    where: {
      userId,
      courseId,
      status: 'ACTIVE',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  });
}

export function upsertBackblazeVideoPending({ lessonId, title, objectKey, uploadStatus = 'PENDING_UPLOAD' }) {
  return prisma.video.upsert({
    where: { lessonId },
    update: {
      provider: 'BACKBLAZE',
      providerAssetId: objectKey,
      uploadStatus,
      isPublished: false,
      youtubeId: null,
    },
    create: {
      lessonId,
      provider: 'BACKBLAZE',
      providerAssetId: objectKey,
      title,
      uploadStatus,
      isPublished: false,
    },
  });
}

export function setBackblazeVideoStatus({ lessonId, status }) {
  return prisma.video.updateMany({
    where: { lessonId },
    data: {
      uploadStatus: status,
      isPublished: status === 'READY',
    },
  });
}

export async function restoreBackblazeVideo({ lessonId, previousVideo }) {
  if (!previousVideo) {
    return prisma.video.deleteMany({ where: { lessonId } });
  }
  return prisma.video.updateMany({
    where: { lessonId },
    data: {
      provider: previousVideo.provider,
      providerAssetId: previousVideo.providerAssetId ?? null,
      playbackId: previousVideo.playbackId ?? null,
      youtubeId: previousVideo.youtubeId ?? null,
      title: previousVideo.title,
      durationSec: previousVideo.durationSec ?? 0,
      uploadStatus: previousVideo.uploadStatus === 'PROCESSING' ? 'PENDING_UPLOAD' : previousVideo.uploadStatus,
      isPublished: Boolean(previousVideo.isPublished && previousVideo.uploadStatus === 'READY'),
    },
  });
}

export async function markBackblazeVideoReady({
  lessonId,
  title,
  objectKey,
  eTag,
  durationSec,
}) {
  return prisma.$transaction(async (tx) => {
    const video = await tx.video.upsert({
      where: { lessonId },
      update: {
        provider: 'BACKBLAZE',
        providerAssetId: objectKey,
        playbackId: eTag || objectKey,
        ...(durationSec !== undefined ? { durationSec } : {}),
        uploadStatus: 'READY',
        isPublished: true,
        youtubeId: null,
      },
      create: {
        lessonId,
        provider: 'BACKBLAZE',
        providerAssetId: objectKey,
        playbackId: eTag || objectKey,
        title,
        durationSec: durationSec || 0,
        uploadStatus: 'READY',
        isPublished: true,
      },
    });

    if (durationSec && durationSec > 0) {
      await tx.lesson.update({
        where: { id: lessonId },
        data: { durationSec },
      });
    }

    return video;
  });
}
