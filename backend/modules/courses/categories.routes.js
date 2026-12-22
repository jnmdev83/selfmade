import { Router } from 'express';
import { asyncHandler } from '../../utils/errors.js';
import * as controller from './courses.controller.js';

const router = Router();
router.get('/', asyncHandler(controller.listCategories));

export default router;
