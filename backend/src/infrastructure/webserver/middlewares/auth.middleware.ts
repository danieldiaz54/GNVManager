import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import {
  AppRole,
  getJwtSecret,
  normalizeRole,
  SessionAuthError,
  SessionMetadataDTO,
  sessionService,
} from '../../../application/services/SessionService';

export type { AppRole };

export interface AuthenticatedUser {
  id: string;
  sid: string;
  username?: string;
  fullName?: string | null;
  role: AppRole;
  stationId?: string | null;
  stationName?: string | null;
  stationType?: string | null;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  sessionMeta?: SessionMetadataDTO;
}

export const isSuperAdminRole = (role?: string | null): boolean =>
  normalizeRole(role) === 'SUPER_ADMIN';

export const isAdminRole = (role?: string | null): boolean =>
  normalizeRole(role) === 'ADMIN';

export const isAdminOrSuperRole = (role?: string | null): boolean => {
  const normalized = normalizeRole(role);
  return normalized === 'SUPER_ADMIN' || normalized === 'ADMIN';
};

export const isOperatorRole = (role?: string | null): boolean =>
  normalizeRole(role) === 'OPERATOR';

interface DecodedAccessJwt {
  id: string;
  sid?: string;
  username?: string;
  role?: string;
  stationId?: string | null;
  stationName?: string | null;
  stationType?: string | null;
}

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: 'No autorizado. Token requerido o formato inválido.',
      code: 'NO_TOKEN',
    });
    return;
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'No autorizado. Token requerido o formato inválido.',
      code: 'NO_TOKEN',
    });
    return;
  }

  try {
    const secret = getJwtSecret();
    const decoded = jwt.verify(token, secret) as DecodedAccessJwt;

    if (!decoded.sid) {
      res.status(401).json({
        success: false,
        error: 'Sesión inválida. Inicia sesión nuevamente.',
        code: 'INVALID_SESSION',
      });
      return;
    }

    const { user, session } = await sessionService.validateActiveSession(decoded.sid);

    req.user = {
      id: user.id,
      sid: session.id,
      username: user.username,
      fullName: user.fullName ?? null,
      role: user.role,
      stationId: user.stationId ?? null,
      stationName: user.stationName ?? null,
      stationType: user.stationType ?? null,
    };
    req.sessionMeta = session;
    next();
  } catch (err) {
    if (err instanceof SessionAuthError) {
      res.status(err.statusCode).json({
        success: false,
        error: err.message,
        code: err.reason,
      });
      return;
    }
    if (
      err instanceof jwt.JsonWebTokenError ||
      err instanceof jwt.TokenExpiredError ||
      err instanceof jwt.NotBeforeError
    ) {
      res.status(401).json({
        success: false,
        error: 'Token inválido o expirado.',
        code: 'TOKEN_EXPIRED',
      });
      return;
    }
    console.error('[AuthMiddleware] Error inesperado validando sesión:', err);
    res.status(503).json({
      success: false,
      error: 'Servicio temporalmente no disponible al validar la sesión.',
      code: 'AUTH_SERVICE_UNAVAILABLE',
    });
  }
};

export const requireRoles = (allowedRoles: AppRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: 'Acceso restringido. No tienes permisos para realizar esta acción.',
      });
      return;
    }
    next();
  };
};

export const requireSuperAdmin = requireRoles(['SUPER_ADMIN']);
export const requireAdminOrSuper = requireRoles(['SUPER_ADMIN', 'ADMIN']);
// Alias retrocompatible para rutas que permiten gestión de administración general
export const requireAdmin = requireAdminOrSuper;
