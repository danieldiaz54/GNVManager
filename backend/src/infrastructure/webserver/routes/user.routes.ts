import { Router } from 'express';
import { userController } from '../../../interfaces/controllers/user.controller';
import { requireAuth, requireAdminOrSuper } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth, requireAdminOrSuper);

router.get('/', userController.getUsers);
router.post('/', userController.createUser);
router.put('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);
router.get('/:id/sessions', userController.getUserSessions);
router.delete('/:id/sessions/:sessionId', userController.revokeSingleSession);
router.post('/:id/revoke-sessions', userController.revokeAllSessions);

export { router as userRoutes };
