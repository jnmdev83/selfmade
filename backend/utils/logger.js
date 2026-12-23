import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { env } from '../config/env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logsDir = path.resolve(__dirname, '..', 'logs');

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  'newPassword',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'apiKey',
  'databaseUrl',
  'DATABASE_URL',
  '*.password',
  '*.newPassword',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.secret',
  '*.apiKey',
  '*.databaseUrl',
];

const useLocalDevOutputs = !env.isProduction && env.nodeEnv !== 'test';

/**
 * Shared structured logger powered by pino.
 * - Local dev: colorized terminal (`pino-pretty`) + `backend/logs/app.log` + `backend/logs/error.log`
 * - Production (Render): fast structured JSON to stdout only
 */
export const logger = pino({
  level: env.logLevel,
  redact: {
    paths: REDACT_PATHS,
    censor: '[REDACTED]',
  },
  ...(useLocalDevOutputs
    ? {
        transport: {
          targets: [
            {
              target: 'pino-pretty',
              level: env.logLevel,
              options: {
                colorize: true,
                translateTime: 'SYS:HH:MM:ss.l',
                ignore: 'pid,hostname',
                singleLine: false,
              },
            },
            {
              target: 'pino/file',
              level: env.logLevel,
              options: {
                destination: path.join(logsDir, 'app.log'),
                mkdir: true,
              },
            },
            {
              target: 'pino/file',
              level: 'error',
              options: {
                destination: path.join(logsDir, 'error.log'),
                mkdir: true,
              },
            },
          ],
        },
      }
    : {}),
});

/**
 * Express HTTP request/response logger middleware with safe minimal serializers
 * and automatic request correlation IDs.
 */
export const httpLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const existing = req.get('x-request-id');
    const id = existing && existing.length <= 64 ? existing : crypto.randomUUID().slice(0, 8);
    res.setHeader('x-request-id', id);
    return id;
  },
  customLogLevel(_req, res, err) {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    if (_req.originalUrl === '/api/v1/health') return 'debug';
    return 'info';
  },
  customSuccessMessage(req, res) {
    return `${req.method} ${req.originalUrl} ${res.statusCode}`;
  },
  customErrorMessage(req, res, err) {
    return `${req.method} ${req.originalUrl} ${res.statusCode} - ${err.message}`;
  },
  serializers: {
    req(req) {
      return {
        id: req.id,
        method: req.method,
        url: req.url,
        remoteAddress: req.remoteAddress,
      };
    },
    res(res) {
      return {
        statusCode: res.statusCode,
      };
    },
  },
});
