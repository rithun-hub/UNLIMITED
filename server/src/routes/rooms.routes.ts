import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as roomsController from '../controllers/rooms.controller';

const router = Router();

router.use(requireAuth);

router.get('/', roomsController.listRooms);
router.post('/', roomsController.createRoom);
router.get('/:id', roomsController.getRoomDetails);
router.post('/:id/messages', roomsController.sendRoomMessage);
router.post('/:id/members', roomsController.addRoomMember);
router.delete('/:id/members/:userId', roomsController.removeRoomMember);
router.delete('/:id', roomsController.deleteRoom);

export default router;
