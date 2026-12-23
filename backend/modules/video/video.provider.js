import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/errors.js';
import { signHmac, verifyHmac } from '../../utils/crypto.js';
import { resolveSafeLocalPath } from '../../services/storage.service.js';

/**
 * Abstraction for lesson video delivery:
 * - YouTubeProvider: public unauthenticated embed URLs for free courses / previews only.
 * - BackblazeProvider: Backblaze B2 App Key uploads and short-lived signed playback URLs (with optional Cloudflare Worker proxy).
 */
export const YouTubeProvider = {
  name: 'YOUTUBE',

  /**
   * Formats unauthenticated YouTube embed metadata for free lessons.
   * @param {object} video
   */
  async buildPlaybackPayload(video) {
    if (!video?.youtubeId) {
      throw new AppError(404, 'VIDEO_NOT_READY', 'Free lesson YouTube ID is not configured.');
    }
    const yt = video.youtubeId.trim();
    return {
      provider: 'YOUTUBE',
      mode: 'public_embed',
      youtubeId: yt,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}?rel=0`,
      durationSec: video.durationSec || 0,
    };
  },
};

let cachedB2Auth = null;
let cachedB2S3 = { signature: '', client: null };

function normalizeB2Endpoint(rawEndpoint) {
  const trimmed = String(rawEndpoint || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function encodeObjectKeyPath(objectKey) {
  return String(objectKey || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

/**
 * Builds a short-lived HMAC-SHA256 signed URL served through the Cloudflare Worker proxy
 * when `CF_PROXY_URL` and `CF_PROXY_SECRET` are configured.
 * @param {string} objectKey
 * @param {number} [ttlSec]
 */
export function buildCloudflareProxyPlaybackUrl(
  objectKey,
  ttlSec = Math.max(60, env.cfProxyTtlSec || 1800)
) {
  const baseUrl = normalizeB2Endpoint(env.cfProxyUrl);
  const secret = String(env.cfProxySecret || '').trim();
  if (!baseUrl || !secret) {
    return null;
  }
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = signHmac(`cfget:${objectKey}:${exp}`, secret);
  const encodedKey = encodeObjectKeyPath(objectKey);
  return {
    streamUrl: `${baseUrl}/${encodedKey}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    exp,
    sig,
  };
}

function deriveB2Region(endpoint, fallbackRegion) {
  const match = String(endpoint || '').match(/s3\.([a-z0-9-]+)\.backblazeb2\.com/i);
  if (match) return match[1];
  return String(fallbackRegion || '').trim() || 'us-west-004';
}

async function authorizeB2Account(keyId, applicationKey) {
  const now = Date.now();
  if (
    cachedB2Auth &&
    cachedB2Auth.keyId === keyId &&
    cachedB2Auth.expiresAt > now
  ) {
    return cachedB2Auth.data;
  }

  const basic = Buffer.from(`${keyId}:${applicationKey}`).toString('base64');
  const res = await fetch('https://api.backblazeb2.com/b2api/v3/b2_authorize_account', {
    method: 'GET',
    headers: { Authorization: `Basic ${basic}` },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.authorizationToken) {
    const msg = json?.message || `Backblaze authorization failed (${res.status}).`;
    throw new AppError(502, 'BACKBLAZE_AUTH_ERROR', msg);
  }

  cachedB2Auth = {
    keyId,
    expiresAt: now + 15 * 60 * 1000, // 15 minutes
    data: json,
  };
  return json;
}

/**
 * Resolves Backblaze B2 App Key credentials (`keyID` + `applicationKey`), bucket,
 * and S3-compatible endpoint, auto-discovering endpoint/bucket via b2_authorize_account
 * when omitted in env.
 */
export async function resolveBackblazeConfig() {
  const keyId = env.b2KeyId || (String(env.s3Endpoint || '').includes('backblazeb2.com') ? env.s3AccessKeyId : '');
  const applicationKey =
    env.b2ApplicationKey || (String(env.s3Endpoint || '').includes('backblazeb2.com') ? env.s3SecretAccessKey : '');

  if (!keyId || !applicationKey) {
    return {
      configured: false,
      keyId: '',
      bucket: env.b2Bucket || '',
      endpoint: normalizeB2Endpoint(env.b2Endpoint),
      region: env.b2Region || 'us-west-004',
      client: null,
      discoveryError: null,
    };
  }

  let bucket = env.b2Bucket || env.s3Bucket || '';
  let endpoint = normalizeB2Endpoint(env.b2Endpoint || env.s3Endpoint);
  let region = env.b2Region || '';
  let discoveryError = null;

  if (!endpoint || !bucket) {
    try {
      const auth = await authorizeB2Account(keyId, applicationKey);
      const storageApi = auth?.apiInfo?.storageApi || {};
      if (!endpoint && storageApi.s3ApiUrl) {
        endpoint = normalizeB2Endpoint(storageApi.s3ApiUrl);
      }
      if (!bucket && storageApi.allowed?.bucketName) {
        bucket = storageApi.allowed.bucketName;
      }
    } catch (err) {
      discoveryError = err.message || 'Could not contact Backblaze b2_authorize_account.';
    }
  }

  if (!region) {
    region = deriveB2Region(endpoint, env.s3Region);
  }

  const configured = Boolean(keyId && applicationKey && bucket && endpoint);
  let client = null;
  if (configured) {
    const signature = `${keyId}|${bucket}|${endpoint}|${region}`;
    if (cachedB2S3.signature !== signature || !cachedB2S3.client) {
      cachedB2S3 = {
        signature,
        client: new S3Client({
          region,
          endpoint,
          forcePathStyle: true,
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
          credentials: {
            accessKeyId: keyId,
            secretAccessKey: applicationKey,
          },
        }),
      };
    }
    client = cachedB2S3.client;
  }

  return {
    configured,
    keyId,
    bucket,
    endpoint,
    region,
    client,
    discoveryError,
  };
}

export const BackblazeProvider = {
  name: 'BACKBLAZE',

  async getStatus() {
    const cfg = await resolveBackblazeConfig();
    const cfUrl = normalizeB2Endpoint(env.cfProxyUrl);
    const cfEnabled = Boolean(cfUrl && String(env.cfProxySecret || '').trim());
    return {
      provider: 'BACKBLAZE',
      configured: cfg.configured,
      bucket: cfg.bucket || null,
      endpoint: cfg.endpoint || null,
      region: cfg.region || null,
      discoveryError: cfg.discoveryError || null,
      cloudflareProxyEnabled: cfEnabled,
      cloudflareProxyUrl: cfEnabled ? cfUrl : null,
    };
  },

  /**
   * Generates a presigned Backblaze B2 S3 PUT URL (or local dev signed upload fallback when keys are absent).
   * @param {{ courseId: string, lessonId: string, fileName: string, mimeType: string, sizeBytes: number }} input
   */
  async createDirectUpload({ courseId, lessonId, fileName, mimeType, sizeBytes }) {
    const safeName = path.basename(fileName || 'lesson.mp4').replace(/[^a-zA-Z0-9._-]/g, '_');
    const objectKey = `videos/${courseId}/${lessonId}/${crypto.randomUUID()}-${safeName}`;
    const cfg = await resolveBackblazeConfig();

    if (cfg.configured && cfg.client) {
      const command = new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        ContentType: mimeType || 'video/mp4',
        ContentLength: sizeBytes,
      });
      const uploadUrl = await getSignedUrl(cfg.client, command, { expiresIn: 900 });
      return {
        mode: 'b2_presigned',
        objectKey,
        uploadUrl,
        proxyUploadUrl: `${env.apiPublicUrl}/api/v1/video/b2/upload-proxy?lessonId=${encodeURIComponent(
          lessonId
        )}&key=${encodeURIComponent(objectKey)}`,
        method: 'PUT',
        expiresInSec: 900,
        bucket: cfg.bucket,
        endpoint: cfg.endpoint,
      };
    }

    const exp = Math.floor(Date.now() / 1000) + 900;
    const contentType = mimeType || 'video/mp4';
    const sig = signHmac(`b2put:${objectKey}:${contentType}:${exp}`, env.jwtAccessSecret);
    return {
      mode: 'local',
      objectKey,
      uploadUrl: `${env.apiPublicUrl}/api/v1/video/b2/local-upload?key=${encodeURIComponent(
        objectKey
      )}&mime=${encodeURIComponent(contentType)}&exp=${exp}&sig=${sig}`,
      proxyUploadUrl: null,
      method: 'PUT',
      expiresInSec: 900,
      bucket: null,
      endpoint: null,
    };
  },

  /**
   * Server-relayed upload into Backblaze B2 when browser CORS on the bucket blocks direct PUT.
   */
  async uploadBuffer({ objectKey, mimeType, buffer }) {
    const cfg = await resolveBackblazeConfig();
    if (!cfg.configured || !cfg.client) {
      throw new AppError(
        400,
        'BACKBLAZE_NOT_CONFIGURED',
        cfg.discoveryError || 'Set B2_KEY_ID, B2_APPLICATION_KEY, and B2_BUCKET in backend/.env first.'
      );
    }
    const res = await cfg.client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: objectKey,
        ContentType: mimeType || 'video/mp4',
        ContentLength: buffer.length,
        Body: buffer,
      })
    );
    return {
      objectKey,
      eTag: String(res.ETag || '').replace(/"/g, ''),
      sizeBytes: buffer.length,
    };
  },

  /**
   * Streams a local compressed video file directly from disk to Backblaze B2 (or local storage
   * fallback when B2 credentials are absent) without loading the entire file into RAM.
   * @param {{ objectKey: string, filePath: string, mimeType?: string, abortSignal?: AbortSignal }} input
   */
  async uploadFileFromDisk({ objectKey, filePath, mimeType = 'video/mp4', abortSignal = null }) {
    const stat = await fs.stat(filePath);
    const cfg = await resolveBackblazeConfig();

    if (cfg.configured && cfg.client) {
      const stream = fsSync.createReadStream(filePath);
      const onAbort = () => stream.destroy(new Error('Upload cancelled.'));
      if (abortSignal) {
        if (abortSignal.aborted) {
          stream.destroy();
          throw new AppError(409, 'UPLOAD_CANCELLED', 'Video upload was cancelled.');
        }
        abortSignal.addEventListener('abort', onAbort, { once: true });
      }
      try {
        const res = await cfg.client.send(
          new PutObjectCommand({
            Bucket: cfg.bucket,
            Key: objectKey,
            ContentType: mimeType,
            ContentLength: stat.size,
            Body: stream,
          }),
          abortSignal ? { abortSignal } : undefined
        );
        return {
          mode: 'b2',
          bucket: cfg.bucket,
          objectKey,
          eTag: String(res.ETag || '').replace(/"/g, ''),
          sizeBytes: stat.size,
        };
      } finally {
        if (abortSignal) abortSignal.removeEventListener('abort', onAbort);
      }
    }

    if (abortSignal?.aborted) {
      throw new AppError(409, 'UPLOAD_CANCELLED', 'Video upload was cancelled.');
    }
    const destPath = resolveSafeLocalPath(objectKey);
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.copyFile(filePath, destPath);
    return {
      mode: 'local',
      bucket: null,
      objectKey,
      eTag: `local:${objectKey}`,
      sizeBytes: stat.size,
    };
  },

  /**
   * Saves a local video file fallback when Backblaze B2 credentials are not set yet.
   */
  async saveLocalSignedUpload({ objectKey, mimeType, exp, sig, buffer }) {
    if (Date.now() / 1000 > Number(exp)) {
      throw new AppError(403, 'UPLOAD_URL_EXPIRED', 'Video upload link has expired.');
    }
    if (!verifyHmac(`b2put:${objectKey}:${mimeType}:${exp}`, sig, env.jwtAccessSecret)) {
      throw new AppError(403, 'INVALID_SIGNATURE', 'Invalid video upload signature.');
    }
    if (!buffer || buffer.length === 0) {
      throw new AppError(400, 'EMPTY_VIDEO', 'Uploaded video payload is empty.');
    }
    const resolvedPath = resolveSafeLocalPath(objectKey);
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
    await fs.writeFile(resolvedPath, buffer);
    return { objectKey, sizeBytes: buffer.length };
  },

  /**
   * Confirms the uploaded video exists in Backblaze B2 (or local storage) before marking READY.
   */
  async verifyUploadedObject(objectKey, { isLocalFallback = false } = {}) {
    if (isLocalFallback) {
      const resolvedPath = resolveSafeLocalPath(objectKey);
      const st = await fs.stat(resolvedPath).catch(() => null);
      if (!st || st.size <= 0) {
        throw new AppError(404, 'VIDEO_FILE_NOT_FOUND', 'Uploaded local video file was not found.');
      }
      return {
        sizeBytes: st.size,
        eTag: `local:${objectKey}`,
      };
    }

    const cfg = await resolveBackblazeConfig();
    if (!cfg.configured || !cfg.client) {
      // Fallback to checking local path in case upload completed in local mode
      const resolvedPath = resolveSafeLocalPath(objectKey);
      const st = await fs.stat(resolvedPath).catch(() => null);
      if (st && st.size > 0) {
        return { sizeBytes: st.size, eTag: `local:${objectKey}` };
      }
      throw new AppError(
        400,
        'BACKBLAZE_NOT_CONFIGURED',
        cfg.discoveryError || 'Backblaze B2 credentials are not configured.'
      );
    }

    try {
      const head = await cfg.client.send(
        new HeadObjectCommand({
          Bucket: cfg.bucket,
          Key: objectKey,
        })
      );
      return {
        sizeBytes: Number(head.ContentLength || 0),
        eTag: String(head.ETag || '').replace(/"/g, ''),
      };
    } catch {
      throw new AppError(
        404,
        'VIDEO_FILE_NOT_FOUND',
        'Uploaded video was not found in the Backblaze B2 bucket.'
      );
    }
  },

  /**
   * Applies S3-compatible CORS rules to the configured Backblaze B2 bucket for direct browser uploads & playback.
   */
  async ensureBucketCors(allowedOrigins) {
    const cfg = await resolveBackblazeConfig();
    if (!cfg.configured || !cfg.client) {
      throw new AppError(
        400,
        'BACKBLAZE_NOT_CONFIGURED',
        cfg.discoveryError || 'Set B2_KEY_ID, B2_APPLICATION_KEY, and B2_BUCKET in backend/.env first.'
      );
    }
    try {
      await cfg.client.send(
        new PutBucketCorsCommand({
          Bucket: cfg.bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: allowedOrigins,
                AllowedMethods: ['GET', 'HEAD', 'PUT'],
                AllowedHeaders: ['*'],
                ExposeHeaders: ['ETag', 'Content-Length', 'Content-Range', 'Accept-Ranges'],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        })
      );
      return { bucket: cfg.bucket, allowedOrigins };
    } catch (err) {
      throw new AppError(
        502,
        'BACKBLAZE_CORS_ERROR',
        `Could not update Backblaze bucket CORS (${err.message}). Ensure your App Key has writeBucketCors or set CORS in the Backblaze dashboard.`
      );
    }
  },

  /**
   * Issues a short-lived signed GetObject playback URL (or signed local stream URL with HTTP Range support).
   * @param {object} video
   */
  async buildPlaybackPayload(video) {
    if (!video || video.uploadStatus !== 'READY' || !video.providerAssetId) {
      throw new AppError(
        409,
        'VIDEO_NOT_READY',
        'This video lesson is still uploading or has not been finalized yet.'
      );
    }

    const exp = Math.floor(Date.now() / 1000) + 1800; // 30-minute signed playback window
    const isLocalFile = String(video.playbackId || '').startsWith('local:');

    if (!isLocalFile) {
      const cfSigned = buildCloudflareProxyPlaybackUrl(video.providerAssetId);
      if (cfSigned) {
        return {
          provider: 'BACKBLAZE',
          mode: 'cloudflare_signed',
          objectKey: video.providerAssetId,
          streamUrl: cfSigned.streamUrl,
          expiresAt: cfSigned.expiresAt,
          durationSec: video.durationSec || 0,
        };
      }

      const cfg = await resolveBackblazeConfig();
      if (cfg.configured && cfg.client) {
        const command = new GetObjectCommand({
          Bucket: cfg.bucket,
          Key: video.providerAssetId,
        });
        const streamUrl = await getSignedUrl(cfg.client, command, { expiresIn: 1800 });
        return {
          provider: 'BACKBLAZE',
          mode: 'signed',
          objectKey: video.providerAssetId,
          streamUrl,
          expiresAt: new Date(exp * 1000).toISOString(),
          durationSec: video.durationSec || 0,
        };
      }
    }

    const sig = signHmac(`b2get:${video.providerAssetId}:${exp}`, env.jwtAccessSecret);
    return {
      provider: 'BACKBLAZE',
      mode: 'local_signed',
      objectKey: video.providerAssetId,
      streamUrl: `${env.apiPublicUrl}/api/v1/video/b2/local-stream?key=${encodeURIComponent(
        video.providerAssetId
      )}&exp=${exp}&sig=${sig}`,
      expiresAt: new Date(exp * 1000).toISOString(),
      durationSec: video.durationSec || 0,
    };
  },

  /**
   * Verifies a local-stream HMAC signature and returns the safe file path on disk.
   */
  async verifyLocalStream({ objectKey, exp, sig }) {
    if (Date.now() / 1000 > Number(exp)) {
      throw new AppError(403, 'STREAM_URL_EXPIRED', 'Video playback link has expired.');
    }
    if (!verifyHmac(`b2get:${objectKey}:${exp}`, sig, env.jwtAccessSecret)) {
      throw new AppError(403, 'INVALID_SIGNATURE', 'Invalid video playback signature.');
    }
    const resolved = resolveSafeLocalPath(objectKey);
    try {
      await fs.access(resolved);
    } catch {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Requested video file does not exist.');
    }
    return resolved;
  },
};

/**
 * Resolves the appropriate VideoProvider implementation for a given provider type.
 * @param {'BACKBLAZE'|'YOUTUBE'} providerType
 */
export function getVideoProvider(providerType) {
  if (providerType === 'YOUTUBE') {
    return YouTubeProvider;
  }
  return BackblazeProvider;
}
