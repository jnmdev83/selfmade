import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { getVideoProvider, BackblazeProvider } from './video.provider.js';
import { compressVideoFile } from './video.compress.js';
import * as videoRepo from './video.repository.js';

const compressionJobs = new Map();

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-matroska',
  'video/ogg',
  'application/octet-stream',
]);
const ALLOWED_VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|ogv)$/i;
const MAX_VIDEO_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

function assertAuthorizedVideoEditor(lesson, user) {
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }
  const isOwner = lesson.module.course.educatorId === user.id;
  const isAdmin = user.roles.includes('ADMIN');
  if (!isOwner && !isAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only the course educator or an Admin can upload lesson videos.');
  }
}

export async function getBackblazeStatus() {
  return BackblazeProvider.getStatus();
}

export async function ensureBackblazeBucketCors() {
  return BackblazeProvider.ensureBucketCors(env.allowedOrigins);
}

/**
 * Issues a Backblaze B2 presigned upload URL (or local fallback URL when B2 keys are unset)
 * for a lesson video owned by the educator or Admin.
 */
export async function createBackblazeUploadForLesson(
  { lessonId, fileName, mimeType, sizeBytes },
  user
) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const normalizedMime = String(mimeType || 'video/mp4').toLowerCase().split(';')[0].trim();
  if (!ALLOWED_VIDEO_MIME_TYPES.has(normalizedMime) && !ALLOWED_VIDEO_EXT_RE.test(fileName || '')) {
    throw new AppError(
      400,
      'UNSUPPORTED_VIDEO_TYPE',
      'Only MP4, WebM, MOV, MKV, and OGG video files are allowed.'
    );
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_VIDEO_UPLOAD_BYTES) {
    throw new AppError(
      400,
      'VIDEO_TOO_LARGE',
      'Video file size must be between 1 byte and 2 GB.'
    );
  }

  const upload = await BackblazeProvider.createDirectUpload({
    courseId: lesson.module.course.id,
    lessonId,
    fileName,
    mimeType: normalizedMime || 'video/mp4',
    sizeBytes,
  });

  await videoRepo.upsertBackblazeVideoPending({
    lessonId,
    title: lesson.title,
    objectKey: upload.objectKey,
  });

  return {
    lessonId,
    ...upload,
  };
}

/**
 * Uploads raw video bytes via the API server into Backblaze B2 when direct browser CORS PUT is blocked.
 */
export async function proxyBackblazeUploadForLesson(
  { lessonId, objectKey, mimeType, buffer },
  user
) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const expectedPrefix = `videos/${lesson.module.course.id}/${lesson.id}/`;
  if (!String(objectKey || '').startsWith(expectedPrefix)) {
    throw new AppError(400, 'INVALID_OBJECT_KEY', 'Object key does not belong to this lesson.');
  }
  if (!buffer || buffer.length === 0) {
    throw new AppError(400, 'EMPTY_VIDEO', 'Uploaded video body is empty.');
  }

  return BackblazeProvider.uploadBuffer({
    objectKey,
    mimeType: mimeType || 'video/mp4',
    buffer,
  });
}

/**
 * Verifies the uploaded video exists in Backblaze B2 (or local storage) and marks playback READY.
 */
export async function completeBackblazeUpload(
  { lessonId, objectKey, durationSec, isLocalFallback = false },
  user
) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const resolvedKey = objectKey || lesson.video?.providerAssetId;
  const expectedPrefix = `videos/${lesson.module.course.id}/${lesson.id}/`;
  if (!resolvedKey || !resolvedKey.startsWith(expectedPrefix)) {
    throw new AppError(400, 'INVALID_OBJECT_KEY', 'Missing or invalid Backblaze video object key.');
  }

  const verified = await BackblazeProvider.verifyUploadedObject(resolvedKey, {
    isLocalFallback: Boolean(isLocalFallback),
  });

  const video = await videoRepo.markBackblazeVideoReady({
    lessonId,
    title: lesson.title,
    objectKey: resolvedKey,
    eTag: verified.eTag,
    durationSec: durationSec || lesson.durationSec || 0,
  });

  return { video, sizeBytes: verified.sizeBytes };
}

/**
 * Accepts a streamed raw video written to temp disk, responds immediately with 202 PROCESSING,
 * compresses asynchronously via ffmpeg targeting <= env.videoTargetMaxMb, uploads ONLY the
 * compressed MP4 to Backblaze B2, and unconditionally deletes both temp files.
 */
export async function startBackblazeCompressedUpload(
  { lessonId, fileName, rawTempPath, originalBytes, durationHintSec = 0 },
  user
) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const baseName = path
    .basename(fileName || 'lesson.mp4', path.extname(fileName || 'lesson.mp4'))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 80);
  const objectKey = `videos/${lesson.module.course.id}/${lesson.id}/${crypto.randomUUID()}-${baseName || 'lesson'}.mp4`;
  const compressedTempPath = path.join(
    path.dirname(rawTempPath),
    `${crypto.randomUUID()}-compressed.mp4`
  );
  const targetMaxBytes = Math.max(10, env.videoTargetMaxMb) * 1024 * 1024;
  const jobId = crypto.randomUUID();
  const abortController = new AbortController();

  // If another job is already running for this lesson, cancel it first so ffmpeg never collides.
  const existingJob = compressionJobs.get(lessonId);
  let previousVideo = lesson.video ? { ...lesson.video } : null;
  if (
    existingJob &&
    (existingJob.stage === 'COMPRESSING' || existingJob.stage === 'UPLOADING_B2')
  ) {
    if (existingJob.previousVideo) {
      previousVideo = existingJob.previousVideo;
    }
    existingJob.stage = 'CANCELLED';
    existingJob.error = 'Replaced by a newer upload.';
    existingJob.updatedAt = Date.now();
    existingJob.abortController?.abort();
  }

  await videoRepo.upsertBackblazeVideoPending({
    lessonId,
    title: lesson.title,
    objectKey,
    uploadStatus: 'PROCESSING',
  });

  compressionJobs.set(lessonId, {
    jobId,
    lessonId,
    stage: 'COMPRESSING',
    progressPct: 1,
    etaSec: null,
    speedX: null,
    encoder: null,
    originalBytes,
    compressedBytes: null,
    savedPct: null,
    targetMaxMb: env.videoTargetMaxMb,
    durationSec: durationHintSec || lesson.durationSec || 0,
    bucket: null,
    mode: null,
    error: null,
    updatedAt: Date.now(),
    abortController,
    previousVideo,
  });

  setImmediate(async () => {
    try {
      const result = await compressVideoFile({
        inputPath: rawTempPath,
        outputPath: compressedTempPath,
        targetMaxBytes,
        signal: abortController.signal,
        onMeta: ({ pct, etaSec, speedX, encoder }) => {
          const current = compressionJobs.get(lessonId);
          if (current && current.jobId === jobId && current.stage === 'COMPRESSING') {
            current.progressPct = pct;
            current.etaSec = etaSec;
            current.speedX = speedX;
            current.encoder = encoder;
            current.updatedAt = Date.now();
          }
        },
      });

      if (abortController.signal.aborted) {
        return;
      }

      const jobAfterCompress = compressionJobs.get(lessonId);
      if (jobAfterCompress && jobAfterCompress.jobId === jobId) {
        jobAfterCompress.stage = 'UPLOADING_B2';
        jobAfterCompress.progressPct = 99;
        jobAfterCompress.etaSec = null;
        jobAfterCompress.encoder = result.encoding?.encoder || jobAfterCompress.encoder;
        jobAfterCompress.compressedBytes = result.compressedBytes;
        jobAfterCompress.savedPct = result.savedPct;
        jobAfterCompress.durationSec =
          result.durationSec || durationHintSec || lesson.durationSec || 0;
        jobAfterCompress.updatedAt = Date.now();
      }

      const uploaded = await BackblazeProvider.uploadFileFromDisk({
        objectKey,
        filePath: result.filePath,
        mimeType: 'video/mp4',
        abortSignal: abortController.signal,
      });

      if (abortController.signal.aborted) {
        return;
      }

      const finalDuration = result.durationSec || durationHintSec || lesson.durationSec || 0;
      await videoRepo.markBackblazeVideoReady({
        lessonId,
        title: lesson.title,
        objectKey,
        eTag: uploaded.eTag,
        durationSec: finalDuration,
      });

      const doneJob = compressionJobs.get(lessonId);
      if (doneJob && doneJob.jobId === jobId) {
        doneJob.stage = 'READY';
        doneJob.progressPct = 100;
        doneJob.compressedBytes = uploaded.sizeBytes;
        doneJob.bucket = uploaded.bucket;
        doneJob.mode = uploaded.mode;
        doneJob.durationSec = finalDuration;
        doneJob.updatedAt = Date.now();
        doneJob.abortController = null;
        doneJob.previousVideo = null;
      }
    } catch (err) {
      if (abortController.signal.aborted) {
        return;
      }
      await videoRepo.setBackblazeVideoStatus({ lessonId, status: 'ERRORED' }).catch(() => {});
      const errJob = compressionJobs.get(lessonId);
      if (errJob && errJob.jobId === jobId) {
        errJob.stage = 'ERRORED';
        errJob.error = err.message || 'Video compression or upload failed.';
        errJob.updatedAt = Date.now();
        errJob.abortController = null;
      }
    } finally {
      await fs.rm(rawTempPath, { force: true }).catch(() => {});
      await fs.rm(compressedTempPath, { force: true }).catch(() => {});
    }
  });

  return {
    jobId,
    lessonId,
    status: 'PROCESSING',
    originalBytes,
    targetMaxMb: env.videoTargetMaxMb,
  };
}

function serializeJob(job, uploadStatus) {
  return {
    jobId: job.jobId,
    lessonId: job.lessonId,
    stage: job.stage,
    progressPct: job.progressPct,
    etaSec: job.etaSec ?? null,
    speedX: job.speedX ?? null,
    encoder: job.encoder ?? null,
    originalBytes: job.originalBytes,
    compressedBytes: job.compressedBytes,
    savedPct: job.savedPct,
    targetMaxMb: job.targetMaxMb,
    durationSec: job.durationSec,
    bucket: job.bucket,
    mode: job.mode,
    error: job.error,
    updatedAt: job.updatedAt,
    uploadStatus,
  };
}

/**
 * Cancels an active Backblaze B2 compression/upload job for a lesson, kills ffmpeg,
 * removes temp files via the worker finally block, and restores the prior video record.
 */
export async function cancelBackblazeJob(lessonId, user) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const memJob = compressionJobs.get(lessonId) || null;
  if (memJob && (memJob.stage === 'COMPRESSING' || memJob.stage === 'UPLOADING_B2')) {
    const previousVideo = memJob.previousVideo || null;
    memJob.stage = 'CANCELLED';
    memJob.progressPct = 0;
    memJob.error = 'Upload cancelled.';
    memJob.updatedAt = Date.now();
    const ctrl = memJob.abortController;
    memJob.abortController = null;
    memJob.previousVideo = null;
    ctrl?.abort();
    await videoRepo.restoreBackblazeVideo({ lessonId, previousVideo });
    return {
      lessonId,
      stage: 'CANCELLED',
      cancelled: true,
    };
  }

  // Handle stale PROCESSING state left behind after a backend restart
  if (lesson.video?.uploadStatus === 'PROCESSING') {
    await videoRepo.setBackblazeVideoStatus({ lessonId, status: 'PENDING_UPLOAD' });
    return {
      lessonId,
      stage: 'CANCELLED',
      cancelled: true,
    };
  }

  return {
    lessonId,
    stage: memJob?.stage || lesson.video?.uploadStatus || 'NONE',
    cancelled: false,
  };
}

/**
 * Returns live compression/upload progress for a lesson's Backblaze B2 job.
 */
export async function getBackblazeJobStatus(lessonId, user) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  assertAuthorizedVideoEditor(lesson, user);

  const memJob = compressionJobs.get(lessonId) || null;
  if (memJob) {
    return serializeJob(memJob, lesson.video?.uploadStatus || memJob.stage);
  }

  return {
    lessonId,
    stage: lesson.video?.uploadStatus || 'NONE',
    uploadStatus: lesson.video?.uploadStatus || null,
    progressPct: lesson.video?.uploadStatus === 'READY' ? 100 : 0,
    originalBytes: null,
    compressedBytes: null,
    savedPct: null,
    durationSec: lesson.video?.durationSec || lesson.durationSec || 0,
    error: null,
  };
}

/**
 * Returns playback authorization & stream/embed metadata for a lesson.
 * Paid lessons strictly enforce active enrolment, author ownership, QM, or Admin role.
 * @param {string} lessonId
 * @param {{ id: string, roles: string[] }|null} user
 * @returns {Promise<object>}
 */
export async function getLessonPlayback(lessonId, user) {
  const lesson = await videoRepo.findLessonForVideoAction(lessonId);
  if (!lesson) {
    throw new AppError(404, 'LESSON_NOT_FOUND', 'Lesson not found.');
  }

  const course = lesson.module.course;
  const isFree = course.priceInr === 0 || Boolean(lesson.isFreePreview);

  if (lesson.video?.provider === 'YOUTUBE' && isFree) {
    const provider = getVideoProvider('YOUTUBE');
    const playback = await provider.buildPlaybackPayload(lesson.video);
    return { lessonId: lesson.id, title: lesson.title, ...playback };
  }

  if (lesson.video?.provider === 'BACKBLAZE' && isFree && lesson.video?.uploadStatus === 'READY') {
    const provider = getVideoProvider('BACKBLAZE');
    const playback = await provider.buildPlaybackPayload(lesson.video);
    return { lessonId: lesson.id, title: lesson.title, ...playback };
  }

  // Anything non-free (or non-YouTube) requires authentication & ownership/enrolment
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Sign in to access this lesson video.');
  }

  const isElevated =
    user.roles.includes('ADMIN') ||
    user.roles.includes('QUALITY_MANAGER') ||
    course.educatorId === user.id;

  if (!isElevated && !isFree) {
    const enrolled = await videoRepo.findActiveEnrolment(user.id, course.id);
    if (!enrolled) {
      throw new AppError(
        403,
        'ENROLMENT_REQUIRED',
        'Enrol in this programme to watch paid video lessons.'
      );
    }
  }

  if (!lesson.video) {
    return {
      lessonId: lesson.id,
      title: lesson.title,
      provider: 'NONE',
      mode: 'text_only',
    };
  }

  const provider = getVideoProvider(lesson.video.provider);
  const playback = await provider.buildPlaybackPayload(lesson.video);
  return {
    lessonId: lesson.id,
    title: lesson.title,
    ...playback,
  };
}
