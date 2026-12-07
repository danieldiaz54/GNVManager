import { Request, Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../infrastructure/webserver/middlewares/auth.middleware';
import { LoginUserUseCase } from '../../application/use-cases/LoginUser';
import { PrismaUserRepository } from '../../infrastructure/database/PrismaUserRepository';
import {
  ABSOLUTE_TIMEOUT_MS,
  REFRESH_COOKIE_NAME,
  SessionAuthError,
  sessionService,
} from '../../application/services/SessionService';
import { prisma } from './helpers';

const loginSchema = z.object({
  username: z.string().trim().min(3, 'El usuario debe tener al menos 3 caracteres').max(50),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(100),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Ingresa tu contraseña actual').max(100),
  newPassword: z
    .string()
    .min(8, 'La nueva contraseña debe tener al menos 8 caracteres')
    .max(100),
});

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0]?.trim() || req.ip || 'unknown';
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function setRefreshCookie(res: Response, refreshToken: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: ABSOLUTE_TIMEOUT_MS,
  });
}

function clearRefreshCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
  });
}

export class AuthController {
  private loginUseCase: LoginUserUseCase;

  constructor() {
    const userRepository = new PrismaUserRepository();
    this.loginUseCase = new LoginUserUseCase(userRepository);
  }

  public login = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = loginSchema.parse(req.body);
      const result = await this.loginUseCase.execute(
        validatedData.username,
        validatedData.password,
        {
          userAgent: req.headers['user-agent'] ?? null,
          ipAddress: getClientIp(req),
        }
      );

      setRefreshCookie(res, result.refreshToken);

      res.status(200).json({
        success: true,
        message: 'Autenticación exitosa',
        token: result.accessToken,
        user: result.user,
        session: result.session,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: 'Datos de entrada inválidos', details: error.issues });
        return;
      }
      if (error instanceof Error && error.message === 'Credenciales inválidas') {
        res.status(401).json({ error: 'Credenciales inválidas' });
        return;
      }
      console.error('Error en login:', error);
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  };

  public refresh = async (req: Request, res: Response): Promise<void> => {
    try {
      const cookies = req.cookies as Record<string, string | undefined> | undefined;
      const rawRefreshToken = cookies?.[REFRESH_COOKIE_NAME];

      if (!rawRefreshToken) {
        clearRefreshCookie(res);
        res.status(401).json({
          success: false,
          error: 'No hay una sesión activa.',
          code: 'NO_REFRESH_TOKEN',
        });
        return;
      }

      const result = await sessionService.refreshSession(rawRefreshToken, {
        userAgent: req.headers['user-agent'] ?? null,
        ipAddress: getClientIp(req),
      });

      setRefreshCookie(res, result.refreshToken);

      res.status(200).json({
        success: true,
        token: result.accessToken,
        user: result.user,
        session: result.session,
      });
    } catch (error) {
      clearRefreshCookie(res);
      if (error instanceof SessionAuthError) {
        res.status(error.statusCode).json({
          success: false,
          error: error.message,
          code: error.reason,
        });
        return;
      }
      console.error('Error en refresh:', error);
      res.status(401).json({
        success: false,
        error: 'Sesión inválida o expirada.',
        code: 'INVALID_REFRESH',
      });
    }
  };

  public logout = async (req: Request, res: Response): Promise<void> => {
    try {
      const cookies = req.cookies as Record<string, string | undefined> | undefined;
      const rawRefreshToken = cookies?.[REFRESH_COOKIE_NAME];
      if (rawRefreshToken) {
        await sessionService.revokeSessionByRefreshToken(rawRefreshToken, 'LOGOUT');
      }
    } catch (err) {
      console.error('Error revocando sesión en logout:', err);
    } finally {
      clearRefreshCookie(res);
      res.status(200).json({ success: true, message: 'Sesión cerrada correctamente.' });
    }
  };

  public getProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    res.status(200).json({
      success: true,
      message: 'Acceso autorizado al perfil',
      user: req.user,
      session: req.sessionMeta,
    });
  };

  public changePassword = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      if (!req.user?.id) {
        res.status(401).json({ success: false, error: 'No autorizado' });
        return;
      }

      const parsed = changePasswordSchema.parse(req.body);
      if (parsed.currentPassword === parsed.newPassword) {
        res.status(400).json({
          success: false,
          error: 'La nueva contraseña debe ser diferente a la contraseña actual.',
        });
        return;
      }

      const dbUser = await prisma.user.findUnique({ where: { id: req.user.id } });
      if (!dbUser || !dbUser.active) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }

      const matches = await bcrypt.compare(parsed.currentPassword, dbUser.passwordHash);
      if (!matches) {
        res.status(400).json({
          success: false,
          error: 'La contraseña actual es incorrecta.',
        });
        return;
      }

      const newHash = await bcrypt.hash(parsed.newPassword, 10);
      await prisma.user.update({
        where: { id: dbUser.id },
        data: {
          passwordHash: newHash,
          passwordUpdatedAt: new Date(),
        },
      });

      // Revocar todas las demás sesiones activas del usuario manteniendo solo la actual
      const revokedCount = await sessionService.revokeAllUserSessions(
        dbUser.id,
        'PASSWORD_CHANGED',
        req.user.sid
      );

      res.status(200).json({
        success: true,
        message: 'Contraseña actualizada correctamente.',
        revokedOtherSessions: revokedCount,
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({
          success: false,
          error: error.issues[0]?.message || 'Datos inválidos',
          details: error.issues,
        });
        return;
      }
      console.error('Error cambiando contraseña:', error);
      res.status(500).json({ success: false, error: 'Error interno al cambiar la contraseña' });
    }
  };
}
