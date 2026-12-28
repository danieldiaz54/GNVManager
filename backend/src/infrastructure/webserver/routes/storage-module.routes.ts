import { Router } from 'express';
import { storageModuleController } from '../../../interfaces/controllers/storage-module.controller';
import { requireAuth, requireSuperAdmin } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth, requireSuperAdmin);

router.get('/', storageModuleController.getStorageModules);
router.get('/:id', storageModuleController.getStorageModuleById);
router.post('/', storageModuleController.createStorageModule);
router.put('/:id', storageModuleController.updateStorageModule);
router.delete('/:id', storageModuleController.deleteStorageModule);

export { router as storageModuleRoutes };
