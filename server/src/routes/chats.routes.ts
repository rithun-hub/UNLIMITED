import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as chatsController from '../controllers/chats.controller';

const router = Router();

router.use(requireAuth);

router.get('/', chatsController.listConversations);
router.post('/', chatsController.getOrCreateConversation);
router.get('/:id/messages', chatsController.listMessages);
router.post('/:id/messages', chatsController.sendMessage);
router.delete('/messages/:messageId', chatsController.deleteMessage);

export default router;
