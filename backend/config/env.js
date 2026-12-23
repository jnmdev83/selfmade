import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(backendRoot, '.env') });

const webOrigin = process.env.WEB_ORIGIN || 'http://localhost:3000';
const cmsOrigin = process.env.CMS_ORIGIN || 'http://localhost:3001';
const allowedOrigins = Array.from(
  new Set(
    [webOrigin, cmsOrigin, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
      .map((s) => s.trim())
      .filter(Boolean)
  )
);

export const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  logLevel:
    (process.env.LOG_LEVEL || '').trim() ||
    (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  port: Number(process.env.PORT || 4000),
  webOrigin,
  cmsOrigin,
  allowedOrigins,
  apiPublicUrl: process.env.API_PUBLIC_URL || `http://localhost:${process.env.PORT || 4000}`,
  jwtAccessSecret:
    process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-in-production-32ch',
  jwtRefreshSecret:
    process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-in-production-32ch',
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  jwtRefreshTtlDays: Number(process.env.JWT_REFRESH_TTL_DAYS || 30),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  supabaseUrl: (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
  supabaseJwtSecret: (process.env.SUPABASE_JWT_SECRET || '').trim(),
  supabaseAuthRequired: process.env.SUPABASE_AUTH_REQUIRED === 'true',
  s3Endpoint: process.env.S3_ENDPOINT || '',
  s3Region: process.env.S3_REGION || 'ap-south-1',
  s3Bucket: process.env.S3_BUCKET || '',
  s3AccessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
  b2KeyId: process.env.B2_KEY_ID || '',
  b2ApplicationKey: process.env.B2_APPLICATION_KEY || '',
  b2Bucket: process.env.B2_BUCKET || '',
  b2Endpoint: process.env.B2_ENDPOINT || '',
  b2Region: process.env.B2_REGION || '',
  cfProxyUrl: process.env.CF_PROXY_URL || '',
  cfProxySecret: process.env.CF_PROXY_SECRET || '',
  cfProxyTtlSec: Number(process.env.CF_PROXY_TTL_SEC || 1800),
  ffmpegPath: process.env.FFMPEG_PATH || '',
  videoTargetMaxMb: Number(process.env.VIDEO_TARGET_MAX_MB || 95),
  videoMaxUploadMb: Number(process.env.VIDEO_MAX_UPLOAD_MB || 2048),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  emailFrom: process.env.EMAIL_FROM || 'Practice Desk <noreply@example.in>',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
  livekitUrl: (process.env.LIVEKIT_URL || '').trim().replace(/\/+$/, ''),
  livekitApiKey: (process.env.LIVEKIT_API_KEY || '').trim(),
  livekitApiSecret: (process.env.LIVEKIT_API_SECRET || '').trim(),
  uploadsDir: path.join(backendRoot, 'uploads'),
});
