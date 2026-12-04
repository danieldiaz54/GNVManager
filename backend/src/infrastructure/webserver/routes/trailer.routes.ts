import { Router } from 'express';
import { trailerController } from '../../../interfaces/controllers/trailer.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', trailerController.getTrailers);
router.post('/', trailerController.createTrailer);
router.put('/:id', trailerController.updateTrailer);
router.delete('/:id', trailerController.deleteTrailer);

export { router as trailerRoutes };
