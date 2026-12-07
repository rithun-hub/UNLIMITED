import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as transfersController from '../controllers/transfers.controller';

const router = Router();

router.use(requireAuth);

router.get('/ice-config', transfersController.getIceConfig);
router.get('/', transfersController.listTransfers);
router.post('/', transfersController.createTransfer);
router.patch('/:id', transfersController.updateTransferStatus);
router.delete('/:id', transfersController.deleteTransfer);

export default router;
