import { Router } from 'express';
import { stationController } from '../../../interfaces/controllers/station.controller';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', stationController.getStations);
router.get('/:id', stationController.getStationById);
router.post('/', requireAdmin, stationController.createStation);
router.put('/:id', requireAdmin, stationController.updateStation);
router.delete('/:id', requireAdmin, stationController.deleteStation);

router.post('/:id/banks', requireAdmin, stationController.createBank);
router.put('/:id/banks/:bankId', requireAdmin, stationController.updateBank);
router.delete('/:id/banks/:bankId', requireAdmin, stationController.deleteBank);

router.get('/:id/snapshots', stationController.getSnapshots);

export { router as stationRoutes };
