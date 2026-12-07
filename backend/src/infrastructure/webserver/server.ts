import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';

// Carga dinámica de variables de entorno según NODE_ENV con fallback a .env
const envFileName = process.env.NODE_ENV === 'production'
  ? '.env.production'
  : '.env.development';

const specificEnvPath = path.resolve(process.cwd(), envFileName);
const fallbackEnvPath = path.resolve(process.cwd(), '.env');

if (fs.existsSync(specificEnvPath)) {
  dotenv.config({ path: specificEnvPath });
} else if (fs.existsSync(fallbackEnvPath)) {
  dotenv.config({ path: fallbackEnvPath });
} else {
  dotenv.config();
}

import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { getJwtSecret } from '../../application/services/SessionService';
import { disconnectPrisma } from '../database/prismaClient';
import authRoutes from './routes/auth.routes';
import thermodynamicRoutes from './routes/thermodynamic.routes';
import reconciliationRoutes from './routes/reconciliation.routes';
import { gasProfileRoutes } from './routes/gas-profile.routes';
import { storageModuleRoutes } from './routes/storage-module.routes';
import { stationRoutes } from './routes/station.routes';
import { trailerRoutes } from './routes/trailer.routes';
import { tripRoutes } from './routes/trip.routes';
import { userRoutes } from './routes/user.routes';

// Fail-fast si falta JWT_SECRET en runtime real
getJwtSecret();

const app = express();

// 0. Confianza en reverse proxy (Railway/Vercel) para IP real en rate-limit y auditoría de sesiones
app.set('trust proxy', 1);

// 1. Hardening de Cabeceras HTTP (Helmet) y Compresión Gzip
app.use(helmet());
app.use(compression());

// 2. Parseo de JSON y Cookies HttpOnly
app.use(express.json({ limit: '50kb' }));
app.use(cookieParser());

// 3. Control de Acceso (CORS) - Admite múltiples orígenes o comodines Vercel
const rawOrigins = process.env.CORS_ORIGINS || 'http://localhost:5173';
const allowedOrigins = rawOrigins.split(',').map(o => o.trim());

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Permitir peticiones sin origin (como apps móviles, curl, Postman o health checks)
    if (!origin) return callback(null, true);
    if (rawOrigins === '*' || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    return callback(new Error(`CORS bloqueado para origen: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// 4. Rate Limiting (Protección contra fuerza bruta en Login: 10 fallos / 15 min)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.VITEST ? 1000 : 10,
  skipSuccessfulRequests: true,
  message: { success: false, error: 'Demasiados intentos fallidos de acceso, intenta de nuevo en 15 minutos.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/v1/auth/login', authLimiter);

// Límite amplio para operaciones internas (cálculos masivos de rack y reconciliación)
const internalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10000, // 10,000 peticiones cada 15 min para uso interno continuo
  message: { success: false, error: 'Demasiadas peticiones desde esta IP, intente de nuevo más tarde.' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', internalApiLimiter);

// Rutas (Interfaces / Adapters)
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/thermodynamics', thermodynamicRoutes);
app.use('/api/v1/reconciliation', reconciliationRoutes);
app.use('/api/v1/gas-profiles', gasProfileRoutes);
app.use('/api/v1/storage-modules', storageModuleRoutes);
app.use('/api/v1/stations', stationRoutes);
app.use('/api/v1/trailers', trailerRoutes);
app.use('/api/v1/trips', tripRoutes);
app.use('/api/v1/users', userRoutes);

// Ruta base para Health Check
app.get('/api/v1/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', message: 'GNV Manager API is running securely.' });
});

// Middleware Global de Manejo de Errores
app.use((err: { status?: number; message?: string; stack?: string }, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err.stack ?? err);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && err.stack ? { stack: err.stack } : {}),
  });
});

if (process.env.VERCEL !== '1' && !process.env.VITEST) {
  const PORT = process.env.PORT || 3000;
  const serverInstance = app.listen(PORT, () => {
    console.log(`[Seguridad Activada] Servidor escuchando en el puerto ${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[Shutdown] Señal ${signal} recibida. Cerrando servidor y conexiones DB...`);
    serverInstance.close(() => {
      void disconnectPrisma().finally(() => process.exit(0));
    });
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

export default app;

