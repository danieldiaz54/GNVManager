import { Router } from 'express';
import { AuthController } from '../../../interfaces/controllers/auth.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const router = Router();
const authController = new AuthController();

// Rutas públicas de autenticación y manejo de sesiones
router.post('/login', authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

// Rutas protegidas (requieren sesión activa)
router.get('/me', requireAuth, authController.getProfile);
router.post('/change-password', requireAuth, authController.changePassword);

export default router;
