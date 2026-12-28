import { Router } from 'express';
import { trailerController } from '../../../interfaces/controllers/trailer.controller';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', trailerController.getTrailers);
router.post('/', requireSuperAdmin, trailerController.createTrailer);
router.put('/:id', requireSuperAdmin, trailerController.updateTrailer);
router.delete('/:id', requireSuperAdmin, trailerController.deleteTrailer);

export { router as trailerRoutes };
