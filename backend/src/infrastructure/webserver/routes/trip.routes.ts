import { Router } from 'express';
import { tripController } from '../../../interfaces/controllers/trip.controller';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', tripController.getTrips);
router.get('/:id', tripController.getTripById);
router.post('/', tripController.createTrip);
router.post('/:id/loading-events', tripController.addLoadingEvent);
router.post('/:id/unloading-preview', tripController.previewUnloadingStop);
router.post('/:id/unloading-stops', tripController.addUnloadingStop);
router.delete('/:id', requireSuperAdmin, tripController.deleteTrip);

export { router as tripRoutes };
