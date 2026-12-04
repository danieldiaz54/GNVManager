import { Router } from 'express';
import { gasProfileController } from '../../../interfaces/controllers/gas-profile.controller';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', gasProfileController.getProfiles);
router.get('/:id', gasProfileController.getProfileById);
router.post('/', requireAdmin, gasProfileController.createProfile);
router.put('/:id', requireAdmin, gasProfileController.updateProfile);
router.delete('/:id', requireAdmin, gasProfileController.deleteProfile);

export { router as gasProfileRoutes };
