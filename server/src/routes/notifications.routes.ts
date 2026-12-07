import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as notificationsController from '../controllers/notifications.controller';

const router = Router();

router.use(requireAuth);

router.get('/', notificationsController.listNotifications);
router.post('/read-all', notificationsController.markAllRead);
router.post('/:id/read', notificationsController.markRead);

export default router;
