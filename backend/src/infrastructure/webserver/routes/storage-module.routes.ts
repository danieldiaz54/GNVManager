import { Router } from 'express';
import { storageModuleController } from '../../../interfaces/controllers/storage-module.controller';
import { requireAuth, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', storageModuleController.getStorageModules);
router.post('/', requireAdmin, storageModuleController.createStorageModule);
router.put('/:id', requireAdmin, storageModuleController.updateStorageModule);
router.delete('/:id', requireAdmin, storageModuleController.deleteStorageModule);

export { router as storageModuleRoutes };
