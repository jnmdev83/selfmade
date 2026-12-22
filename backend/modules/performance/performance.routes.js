import { Router } from 'express';
import { asyncHandler } from '../../utils/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './performance.controller.js';

const router = Router();

router.get('/', requireAuth, asyncHandler(controller.getMyPerformance));

export default router;
