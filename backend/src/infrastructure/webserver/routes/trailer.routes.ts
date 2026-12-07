import { Router } from 'express';
import { trailerController } from '../../../interfaces/controllers/trailer.controller';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', trailerController.getTrailers);
router.post('/', requireAdmin, trailerController.createTrailer);
router.put('/:id', requireAdmin, trailerController.updateTrailer);
router.delete('/:id', requireAdmin, trailerController.deleteTrailer);

export { router as trailerRoutes };
