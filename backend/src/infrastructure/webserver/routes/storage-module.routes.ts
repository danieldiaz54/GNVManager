import { Router } from 'express';
import { storageModuleController } from '../../../interfaces/controllers/storage-module.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', storageModuleController.getStorageModules);
router.post('/', storageModuleController.createStorageModule);
router.put('/:id', storageModuleController.updateStorageModule);
router.delete('/:id', storageModuleController.deleteStorageModule);

export { router as storageModuleRoutes };
