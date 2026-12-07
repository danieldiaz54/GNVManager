import { Router } from 'express';
import { ReconciliationController } from '../../../interfaces/controllers/reconciliation.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();
const reconciliationController = new ReconciliationController();

router.use(requireAuth);

router.post('/', reconciliationController.saveRecord);
router.post('/rack', reconciliationController.saveRackRecord);
router.post('/manifold', reconciliationController.saveRackRecord);
router.get('/', reconciliationController.getHistory);
router.get('/:id', reconciliationController.getRecordById);
router.patch('/:id/sale', reconciliationController.updateSale);
router.get('/:id/export', reconciliationController.exportRecord);

export default router;
