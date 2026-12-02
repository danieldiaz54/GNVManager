import { Router } from 'express';
import { storageModuleController } from '../../../interfaces/controllers/storage-module.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();

router.use(requireAuth);

router.get('/', storageModuleController.getStorageModules);
router.post('/', storageModuleController.createStorageModule);

export { router as storageModuleRoutes };
