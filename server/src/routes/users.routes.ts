import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as usersController from '../controllers/users.controller';

const router = Router();

router.use(requireAuth);

router.patch('/profile', usersController.updateProfile);
router.patch('/preferences', usersController.updatePreferences);
router.get('/search', usersController.searchUsers);
router.get('/by-username/:username', usersController.getUserByUsername);
router.get('/devices', usersController.listDevices);
router.patch('/devices/:id', usersController.renameDevice);
router.delete('/devices/:id', usersController.removeDevice);

export default router;
