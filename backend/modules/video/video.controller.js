import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import * as videoService from './video.service.js';
import { BackblazeProvider } from './video.provider.js';

export async function getB2Status(_req, res) {
  const status = await videoService.getBackblazeStatus();
  res.status(200).json(status);
}

export async function postB2EnsureCors(_req, res) {
  const result = await videoService.ensureBackblazeBucketCors();
  res.status(200).json(result);
}

export async function postB2UploadUrl(req, res) {
  const result = await videoService.createBackblazeUploadForLesson(req.body, req.user);
  res.status(200).json(result);
}

export async function putB2UploadProxy(req, res) {
  const result = await videoService.proxyBackblazeUploadForLesson(
    {
      lessonId: String(req.query.lessonId || ''),
      objectKey: String(req.query.key || ''),
      mimeType: req.get('content-type') || 'video/mp4',
      buffer: req.body,
    },
    req.user
  );
  res.status(200).json(result);
}

export async function getB2JobStatus(req, res) {
  const job = await videoService.getBackblazeJobStatus(req.params.lessonId, req.user);
  res.status(200).json({ job });
}

export async function postB2JobCancel(req, res) {
  const result = await videoService.cancelBackblazeJob(req.params.lessonId, req.user);
  res.status(200).json(result);
}

export async function putB2UploadCompress(req, res) {
  const lessonId = String(req.query.lessonId || '').trim();
  const fileName = String(req.query.fileName || 'lesson.mp4').trim();
  const durationHintSec = Math.max(0, Math.round(Number(req.query.durationSec) || 0));
  const maxBytes = Math.max(100, env.videoMaxUploadMb) * 1024 * 1024;
  const contentLength = Number(req.get('content-length') || 0);

  if (!/^[0-9a-f-]{36}$/i.test(lessonId)) {
    throw new AppError(400, 'INVALID_LESSON_ID', 'Valid lessonId query parameter is required.');
  }
  if (contentLength > maxBytes) {
    throw new AppError(
      413,
      'VIDEO_TOO_LARGE',
      `Maximum upload size is ${env.videoMaxUploadMb} MB.`
    );
  }

  const ext = path.extname(fileName).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 10) || '.mp4';
  const tmpDir = path.join(env.uploadsDir, '.tmp-transcode');
  await fsPromises.mkdir(tmpDir, { recursive: true });
  const rawTempPath = path.join(tmpDir, `${crypto.randomUUID()}-raw${ext}`);

  let writtenBytes = 0;
  try {
    req.on('data', (chunk) => {
      writtenBytes += chunk.length;
      if (writtenBytes > maxBytes) {
        req.destroy(new AppError(413, 'VIDEO_TOO_LARGE', `Maximum upload size is ${env.videoMaxUploadMb} MB.`));
      }
    });
    await pipeline(req, fs.createWriteStream(rawTempPath));
  } catch (err) {
    await fsPromises.rm(rawTempPath, { force: true }).catch(() => {});
    throw err;
  }

  if (writtenBytes <= 0) {
    await fsPromises.rm(rawTempPath, { force: true }).catch(() => {});
    throw new AppError(400, 'EMPTY_VIDEO', 'Uploaded video body is empty.');
  }

  try {
    const job = await videoService.startBackblazeCompressedUpload(
      {
        lessonId,
        fileName,
        rawTempPath,
        originalBytes: writtenBytes,
        durationHintSec,
      },
      req.user
    );
    res.status(202).json(job);
  } catch (err) {
    await fsPromises.rm(rawTempPath, { force: true }).catch(() => {});
    throw err;
  }
}

export async function postB2Complete(req, res) {
  const result = await videoService.completeBackblazeUpload(req.body, req.user);
  res.status(200).json(result);
}

export async function putB2LocalUpload(req, res) {
  const result = await BackblazeProvider.saveLocalSignedUpload({
    objectKey: String(req.query.key || ''),
    mimeType: String(req.query.mime || req.get('content-type') || 'video/mp4'),
    exp: Number(req.query.exp || 0),
    sig: String(req.query.sig || ''),
    buffer: req.body,
  });
  res.status(200).json(result);
}

export async function getB2LocalStream(req, res) {
  const filePath = await BackblazeProvider.verifyLocalStream({
    objectKey: String(req.query.key || ''),
    exp: Number(req.query.exp || 0),
    sig: String(req.query.sig || ''),
  });

  const stat = await fsPromises.stat(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === '.webm'
      ? 'video/webm'
      : ext === '.mov'
      ? 'video/quicktime'
      : ext === '.mkv'
      ? 'video/x-matroska'
      : ext === '.ogv'
      ? 'video/ogg'
      : 'video/mp4';

  const rangeHeader = req.get('range');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, no-store');

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      if (start >= 0 && start <= end && end < stat.size) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(end - start + 1));
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
  }

  res.status(200);
  res.setHeader('Content-Length', String(stat.size));
  fs.createReadStream(filePath).pipe(res);
}

export async function getPlayback(req, res) {
  const playback = await videoService.getLessonPlayback(req.params.id, req.user);
  res.status(200).json({ playback });
}
