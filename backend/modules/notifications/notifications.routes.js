import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../utils/errors.js';
import { validate } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './notifications.controller.js';

const router = Router();

const idParam = z.object({ id: z.string().uuid('Invalid notification ID.') });

const prefsBodySchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnrolment: z.boolean().optional(),
  emailLiveClasses: z.boolean().optional(),
  emailGrading: z.boolean().optional(),
  emailDeadlines: z.boolean().optional(),
  emailPayments: z.boolean().optional(),
});

router.use(requireAuth);

router.get('/', asyncHandler(controller.listMine));
router.post('/read-all', asyncHandler(controller.markAllRead));
router.get('/preferences', asyncHandler(controller.getPreferences));
router.put('/preferences', validate({ body: prefsBodySchema }), asyncHandler(controller.putPreferences));
router.patch('/:id/read', validate({ params: idParam }), asyncHandler(controller.markRead));

export default router;
