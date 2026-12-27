import { Router } from 'express';
import { stationController } from '../../../interfaces/controllers/station.controller';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', stationController.getStations);
router.get('/:id', stationController.getStationById);
router.post('/', requireSuperAdmin, stationController.createStation);
router.put('/:id', requireSuperAdmin, stationController.updateStation);
router.delete('/:id', requireSuperAdmin, stationController.deleteStation);

router.post('/:id/banks', requireSuperAdmin, stationController.createBank);
router.put('/:id/banks/:bankId', requireSuperAdmin, stationController.updateBank);
router.delete('/:id/banks/:bankId', requireSuperAdmin, stationController.deleteBank);

router.get('/:id/snapshots', stationController.getSnapshots);
router.get('/:id/snapshots/:snapshotId', stationController.getSnapshotById);

export { router as stationRoutes };
