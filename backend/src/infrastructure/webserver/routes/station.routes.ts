import { Router } from 'express';
import { stationController } from '../../../interfaces/controllers/station.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', stationController.getStations);
router.get('/:id', stationController.getStationById);
router.post('/', stationController.createStation);
router.put('/:id', stationController.updateStation);
router.delete('/:id', stationController.deleteStation);

router.post('/:id/banks', stationController.createBank);
router.put('/:id/banks/:bankId', stationController.updateBank);
router.delete('/:id/banks/:bankId', stationController.deleteBank);

router.get('/:id/snapshots', stationController.getSnapshots);

export { router as stationRoutes };
