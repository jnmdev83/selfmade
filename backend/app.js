import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { generalRateLimiter } from './middleware/security.js';
import { publicReadCacheMiddleware } from './utils/ttl-cache.js';
import { httpLogger } from './utils/logger.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import filesRoutes from './modules/files/files.routes.js';
import educatorsRoutes from './modules/educators/educators.routes.js';
import qualityRoutes from './modules/quality/quality.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import coursesRoutes from './modules/courses/courses.routes.js';
import categoriesRoutes from './modules/courses/categories.routes.js';
import publicRoutes from './modules/public/public.routes.js';
import videoRoutes from './modules/video/video.routes.js';
import { enrolmentsRouter, learningRouter, lessonsRouter } from './modules/learning/learning.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import liveRoutes from './modules/live/live.routes.js';
import assessmentsRoutes from './modules/assessments/assessments.routes.js';
import notificationsRoutes from './modules/notifications/notifications.routes.js';
import certificatesRoutes from './modules/certificates/certificates.routes.js';
import batchesRoutes from './modules/batches/batches.routes.js';
import studioRoutes from './modules/studio/studio.routes.js';
import journalRoutes from './modules/journal/journal.routes.js';
import practiceRoutes from './modules/practice/practice.routes.js';
import performanceRoutes from './modules/performance/performance.routes.js';
import revenueRoutes from './modules/revenue/revenue.routes.js';
import reviewsRoutes from './modules/reviews/reviews.routes.js';
import communityRoutes from './modules/community/community.routes.js';
import mentorshipRoutes from './modules/mentorship/mentorship.routes.js';
import webinarsRoutes from './modules/webinars/webinars.routes.js';

/**
 * Builds and configures the Express application instance.
 * @returns {import('express').Express}
 */
export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'X-Impersonate-User-Id',
        'X-Webinar-Host-Token',
      ],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(cookieParser());
  app.use(httpLogger);
  app.use((req, res, next) => {
    if (
      req.path === '/api/v1/files/local-upload' ||
      req.path === '/api/v1/video/b2/local-upload' ||
      req.path === '/api/v1/video/b2/upload-proxy' ||
      req.path === '/api/v1/video/b2/upload-compress' ||
      req.path === '/api/v1/payments/webhooks/razorpay'
    ) {
      return next();
    }
    return express.json({ limit: '1mb' })(req, res, next);
  });
  app.use(generalRateLimiter);
  app.use(publicReadCacheMiddleware());

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'learnnearn-api' });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/files', filesRoutes);
  app.use('/api/v1/educators', educatorsRoutes);
  app.use('/api/v1/quality', qualityRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/courses', coursesRoutes);
  app.use('/api/v1/categories', categoriesRoutes);
  app.use('/api/v1/video', videoRoutes);
  app.use('/api/v1/enrolments', enrolmentsRouter);
  app.use('/api/v1/learning', learningRouter);
  app.use('/api/v1/lessons', lessonsRouter);
  app.use('/api/v1/payments', paymentsRoutes);
  app.use('/api/v1/live', liveRoutes);
  app.use('/api/v1/assessments', assessmentsRoutes);
  app.use('/api/v1/notifications', notificationsRoutes);
  app.use('/api/v1/certificates', certificatesRoutes);
  app.use('/api/v1/batches', batchesRoutes);
  app.use('/api/v1/studio', studioRoutes);
  app.use('/api/v1/journal', journalRoutes);
  app.use('/api/v1/practice', practiceRoutes);
  app.use('/api/v1/performance', performanceRoutes);
  app.use('/api/v1/revenue', revenueRoutes);
  app.use('/api/v1/reviews', reviewsRoutes);
  app.use('/api/v1/community', communityRoutes);
  app.use('/api/v1/mentorship', mentorshipRoutes);
  app.use('/api/v1/webinars', webinarsRoutes);
  app.use('/api/v1/public', publicRoutes);
  app.use('/api/v1', publicRoutes); // Exposes GET /api/v1/search

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
