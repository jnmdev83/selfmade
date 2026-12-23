import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { signHmac, verifyHmac } from '../utils/crypto.js';
import { resolveBackblazeConfig } from '../modules/video/video.provider.js';
import { logger } from '../utils/logger.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

let s3Client = null;

function isS3Configured() {
  return Boolean(env.s3Bucket && env.s3AccessKeyId && env.s3SecretAccessKey);
}

function getS3Client() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.s3Region,
      ...(env.s3Endpoint ? { endpoint: env.s3Endpoint, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: env.s3AccessKeyId,
        secretAccessKey: env.s3SecretAccessKey,
      },
    });
  }
  return s3Client;
}

/**
 * Sanitizes and builds an object key scoped to the uploading user and folder.
 * @param {{ userId: string, folder: string, fileName: string }} input
 * @returns {string}
 */
function buildObjectKey({ userId, folder, fileName }) {
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniquePrefix = crypto.randomUUID();
  return `${folder}/${userId}/${uniquePrefix}-${safeName}`;
}

/**
 * Creates a signed upload URL:
 * 1. Explicit S3_* credentials -> direct S3 pre-signed PUT
 * 2. Backblaze B2_* credentials -> HMAC-signed API proxy PUT directly into B2 (zero B2 CORS setup needed)
 * 3. Neither -> HMAC-signed local disk upload (dev fallback)
 * @param {{ userId: string, folder: string, fileName: string, mimeType: string, sizeBytes: number, apiBaseUrl?: string }} params
 */
export async function createPresignedUpload({
  userId,
  folder,
  fileName,
  mimeType,
  sizeBytes,
  apiBaseUrl = '',
}) {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new AppError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'Only JPEG, PNG, WebP images and PDF documents are allowed.'
    );
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'File size must be between 1 byte and 5 MB.');
  }

  const s3Key = buildObjectKey({ userId, folder, fileName });
  const exp = Math.floor(Date.now() / 1000) + 600; // 10 minutes

  if (isS3Configured()) {
    const command = new PutObjectCommand({
      Bucket: env.s3Bucket,
      Key: s3Key,
      ContentType: mimeType,
      ContentLength: sizeBytes,
    });
    const uploadUrl = await getSignedUrl(getS3Client(), command, { expiresIn: 600 });
    return { s3Key, uploadUrl, method: 'PUT', maxBytes: MAX_UPLOAD_BYTES, storageMode: 's3' };
  }

  const b2 = await resolveBackblazeConfig();
  const baseUrl = String(apiBaseUrl || env.apiPublicUrl).replace(/\/+$/, '');
  const sig = signHmac(`put:${s3Key}:${mimeType}:${exp}`, env.jwtAccessSecret);
  const uploadUrl = `${baseUrl}/api/v1/files/local-upload?key=${encodeURIComponent(
    s3Key
  )}&mime=${encodeURIComponent(mimeType)}&exp=${exp}&sig=${sig}`;

  return {
    s3Key,
    uploadUrl,
    method: 'PUT',
    maxBytes: MAX_UPLOAD_BYTES,
    storageMode: b2.configured ? 'b2' : 'local',
  };
}

/**
 * Saves an HMAC-signed upload (<= 5 MB) to Backblaze B2 when configured,
 * or to local disk (`backend/uploads/`) as a dev fallback.
 * @param {{ s3Key: string, mimeType: string, exp: number, sig: string, buffer: Buffer }} params
 */
export async function saveLocalSignedUpload({ s3Key, mimeType, exp, sig, buffer }) {
  if (Date.now() / 1000 > Number(exp)) {
    throw new AppError(403, 'UPLOAD_URL_EXPIRED', 'Upload link has expired.');
  }
  if (!verifyHmac(`put:${s3Key}:${mimeType}:${exp}`, sig, env.jwtAccessSecret)) {
    throw new AppError(403, 'INVALID_SIGNATURE', 'Invalid upload signature.');
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new AppError(400, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file type.');
  }
  if (!buffer || buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'File exceeds 5 MB limit.');
  }

  const b2 = await resolveBackblazeConfig();
  if (b2.configured && b2.client) {
    try {
      await b2.client.send(
        new PutObjectCommand({
          Bucket: b2.bucket,
          Key: s3Key,
          Body: buffer,
          ContentType: mimeType,
          ContentLength: buffer.length,
        })
      );
      logger.info({ s3Key, bucket: b2.bucket, sizeBytes: buffer.length }, 'File uploaded to Backblaze B2');
      return { s3Key, sizeBytes: buffer.length, storageMode: 'b2' };
    } catch (err) {
      logger.error({ err, s3Key, bucket: b2.bucket }, 'Backblaze B2 file upload failed');
      throw new AppError(502, 'STORAGE_UPLOAD_FAILED', 'Could not store file in cloud bucket.');
    }
  }

  const resolvedPath = resolveSafeLocalPath(s3Key);
  await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
  await fs.writeFile(resolvedPath, buffer);
  return { s3Key, sizeBytes: buffer.length, storageMode: 'local' };
}

/**
 * Creates a short-lived signed download URL for an existing private object
 * (S3, Backblaze B2, or HMAC-signed local download endpoint).
 * @param {string} s3Key
 * @param {string} [apiBaseUrl]
 */
export async function createPresignedDownload(s3Key, apiBaseUrl = '') {
  const expiresInSec = 300;
  if (isS3Configured()) {
    const command = new GetObjectCommand({
      Bucket: env.s3Bucket,
      Key: s3Key,
    });
    const downloadUrl = await getSignedUrl(getS3Client(), command, { expiresIn: expiresInSec });
    return { downloadUrl, expiresInSec };
  }

  const b2 = await resolveBackblazeConfig();
  if (b2.configured && b2.client) {
    const command = new GetObjectCommand({
      Bucket: b2.bucket,
      Key: s3Key,
    });
    const downloadUrl = await getSignedUrl(b2.client, command, { expiresIn: expiresInSec });
    return { downloadUrl, expiresInSec };
  }

  const baseUrl = String(apiBaseUrl || env.apiPublicUrl).replace(/\/+$/, '');
  const exp = Math.floor(Date.now() / 1000) + expiresInSec;
  const sig = signHmac(`get:${s3Key}:${exp}`, env.jwtAccessSecret);
  const downloadUrl = `${baseUrl}/api/v1/files/local-download?key=${encodeURIComponent(
    s3Key
  )}&exp=${exp}&sig=${sig}`;
  return { downloadUrl, expiresInSec };
}

/**
 * Resolves a local file path safely inside env.uploadsDir, preventing path traversal.
 * @param {string} s3Key
 * @returns {string}
 */
export function resolveSafeLocalPath(s3Key) {
  const cleanKey = String(s3Key || '').replace(/^\/+/, '');
  const fullPath = path.resolve(env.uploadsDir, cleanKey);
  const baseDir = path.resolve(env.uploadsDir) + path.sep;
  if (!fullPath.startsWith(baseDir)) {
    throw new AppError(400, 'INVALID_FILE_KEY', 'Invalid file key.');
  }
  return fullPath;
}

/**
 * Verifies a local signed download signature and returns the local file path.
 * @param {{ s3Key: string, exp: number, sig: string }} params
 * @returns {Promise<string>}
 */
export async function verifyLocalSignedDownload({ s3Key, exp, sig }) {
  if (Date.now() / 1000 > Number(exp)) {
    throw new AppError(403, 'DOWNLOAD_URL_EXPIRED', 'Download link has expired.');
  }
  if (!verifyHmac(`get:${s3Key}:${exp}`, sig, env.jwtAccessSecret)) {
    throw new AppError(403, 'INVALID_SIGNATURE', 'Invalid download signature.');
  }
  const resolved = resolveSafeLocalPath(s3Key);
  try {
    await fs.access(resolved);
  } catch {
    throw new AppError(404, 'FILE_NOT_FOUND', 'Requested file does not exist.');
  }
  return resolved;
}
