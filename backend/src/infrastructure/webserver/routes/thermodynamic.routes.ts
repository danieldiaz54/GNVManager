import { Router } from 'express';
import { ThermodynamicController } from '../../../interfaces/controllers/thermodynamic.controller';
import { requireAuth } from '../middlewares/auth.middleware';

// Capa 4: Frameworks & Drivers (Web/Routes)
// Conecta el framework de Express con los Controladores.
const router = Router();
const thermodynamicController = new ThermodynamicController();

// Todas las rutas de cálculo termodinámico requieren autenticación JWT
router.use(requireAuth);

router.post('/calculate', thermodynamicController.calculateTransfer);
router.post('/calculate-batch', thermodynamicController.calculateBatch);
router.post('/aforo-instant', thermodynamicController.calculateInstantAforo);

export default router;
