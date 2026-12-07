import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as qrController from '../controllers/qr.controller';

const router = Router();

router.use(requireAuth);

router.get('/', qrController.listMyQrInvitations);
router.post('/', qrController.createQrInvitation);
router.post('/resolve/:token', qrController.resolveQrInvitation);
router.post('/:id/revoke', qrController.revokeQrInvitation);

export default router;
