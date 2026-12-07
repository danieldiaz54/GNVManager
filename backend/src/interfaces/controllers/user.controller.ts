import type { Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isSuperAdminRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import {
  IDLE_TIMEOUT_MS,
  normalizeRole,
  sessionService,
} from '../../application/services/SessionService';
import { getParamId, handleControllerError, prisma } from './helpers';

const createUserSchema = z.object({
  username: z.string().trim().min(3, 'El usuario debe tener al menos 3 caracteres').max(50),
  fullName: z.string().trim().min(1, 'El nombre completo es obligatorio').max(120),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(100),
  role: z.enum(['ADMIN', 'OPERATOR', 'STATION_USER']),
  stationId: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  password: z.string().min(6).max(100).optional().or(z.literal('')),
  role: z.enum(['ADMIN', 'OPERATOR', 'STATION_USER']),
  stationId: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  stationId: true,
  authProvider: true,
  active: true,
  lastLoginAt: true,
  passwordUpdatedAt: true,
  createdAt: true,
  station: {
    select: { id: true, name: true, city: true, stationType: true },
  },
};

function isSessionCurrentlyActive(
  s: { revokedAt: Date | null; expiresAt: Date; lastActivityAt: Date },
  nowMs: number
): boolean {
  if (s.revokedAt) return false;
  if (nowMs >= s.expiresAt.getTime()) return false;
  if (nowMs - s.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS) return false;
  return true;
}

function canManageTargetUser(actorRole: string | undefined, targetRole: string): boolean {
  const targetNormalized = normalizeRole(targetRole);
  if (isSuperAdminRole(actorRole)) {
    return true;
  }
  // ADMIN (Gerencia) solo puede ver y gestionar OPERATOR (nunca SUPER_ADMIN ni ADMIN)
  return targetNormalized === 'OPERATOR';
}

export const userController = {
  async getUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const superAdmin = isSuperAdminRole(req.user?.role);
      const where = superAdmin ? {} : { role: { in: ['OPERATOR', 'STATION_USER'] } };

      const now = new Date();
      const nowMs = now.getTime();

      const users = await prisma.user.findMany({
        where,
        orderBy: [{ role: 'asc' }, { username: 'asc' }],
        select: {
          ...userSelect,
          sessions: {
            orderBy: { lastActivityAt: 'desc' },
            take: 10,
            select: {
              id: true,
              revokedAt: true,
              expiresAt: true,
              lastActivityAt: true,
            },
          },
        },
      });

      const enriched = users.map((u) => {
        const activeSessionsCount = u.sessions.filter((s) =>
          isSessionCurrentlyActive(s, nowMs)
        ).length;
        const latestSession = u.sessions[0] ?? null;
        return {
          id: u.id,
          username: u.username,
          fullName: u.fullName,
          role: normalizeRole(u.role),
          stationId: u.stationId,
          authProvider: u.authProvider,
          active: u.active,
          lastLoginAt: u.lastLoginAt,
          lastActivityAt: latestSession?.lastActivityAt ?? u.lastLoginAt ?? null,
          passwordUpdatedAt: u.passwordUpdatedAt,
          createdAt: u.createdAt,
          station: u.station,
          activeSessionsCount,
        };
      });

      res.status(200).json({ success: true, data: enriched });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando usuarios');
    }
  },

  async getUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }

      const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true, username: true },
      });
      if (!target) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }
      if (!canManageTargetUser(req.user?.role, target.role)) {
        res.status(403).json({
          success: false,
          error: 'No tienes permisos para consultar las sesiones de este usuario.',
        });
        return;
      }

      const sessions = await prisma.userSession.findMany({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          deviceLabel: true,
          ipAddress: true,
          createdAt: true,
          lastActivityAt: true,
          expiresAt: true,
          revokedAt: true,
          revokeReason: true,
        },
      });

      const nowMs = Date.now();
      const formatted = sessions.map((s) => {
        const isActive = isSessionCurrentlyActive(s, nowMs);
        let status: 'ACTIVA' | 'EXPIRADA' | 'REVOCADA' = 'ACTIVA';
        let effectiveReason = s.revokeReason;
        if (s.revokedAt) {
          status =
            s.revokeReason === 'IDLE_TIMEOUT' || s.revokeReason === 'ABSOLUTE_TIMEOUT'
              ? 'EXPIRADA'
              : 'REVOCADA';
        } else if (!isActive) {
          status = 'EXPIRADA';
          effectiveReason =
            nowMs >= s.expiresAt.getTime() ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT';
        }
        return {
          ...s,
          isActive,
          status,
          revokeReason: effectiveReason,
        };
      });

      res.status(200).json({ success: true, data: formatted });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando sesiones del usuario');
    }
  },

  async revokeSingleSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req, 'id');
      const sessionId = getParamId(req, 'sessionId');
      if (!id || !sessionId) {
        res.status(400).json({ success: false, error: 'Parámetros inválidos' });
        return;
      }

      const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
      if (!target) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }
      if (!canManageTargetUser(req.user?.role, target.role)) {
        res.status(403).json({
          success: false,
          error: 'No tienes permisos para revocar sesiones de este usuario.',
        });
        return;
      }

      const session = await prisma.userSession.findFirst({
        where: { id: sessionId, userId: id },
      });
      if (!session) {
        res.status(404).json({ success: false, error: 'Sesión no encontrada' });
        return;
      }

      await sessionService.revokeSessionById(sessionId, 'ADMIN_REVOKED');
      res.status(200).json({ success: true, message: 'Sesión revocada correctamente.' });
    } catch (error) {
      handleControllerError(res, error, 'Error revocando sesión');
    }
  },

  async revokeAllSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }

      const target = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
      if (!target) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }
      if (!canManageTargetUser(req.user?.role, target.role)) {
        res.status(403).json({
          success: false,
          error: 'No tienes permisos para revocar sesiones de este usuario.',
        });
        return;
      }

      const revokedCount = await sessionService.revokeAllUserSessions(id, 'ADMIN_REVOKED');
      res.status(200).json({
        success: true,
        revokedCount,
        message: 'Sesiones activas cerradas correctamente.',
      });
    } catch (error) {
      handleControllerError(res, error, 'Error cerrando sesiones del usuario');
    }
  },

  async createUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parsed = createUserSchema.parse(req.body);
      const superAdmin = isSuperAdminRole(req.user?.role);
      const normalizedRole = parsed.role === 'ADMIN' ? 'ADMIN' : 'OPERATOR';

      if (!superAdmin && normalizedRole !== 'OPERATOR') {
        res.status(403).json({
          success: false,
          error: 'Solo el Ingeniero (SUPER_ADMIN) puede crear cuentas de Administrador.',
        });
        return;
      }

      if (normalizedRole === 'OPERATOR' && !parsed.stationId) {
        res.status(400).json({
          success: false,
          error: 'Debes asignar una estación a los operadores.',
        });
        return;
      }

      const existing = await prisma.user.findUnique({ where: { username: parsed.username } });
      if (existing) {
        res.status(400).json({ success: false, error: 'Ya existe un usuario con ese nombre' });
        return;
      }

      const passwordHash = await bcrypt.hash(parsed.password, 10);
      const created = await prisma.user.create({
        data: {
          username: parsed.username,
          fullName: parsed.fullName,
          passwordHash,
          role: normalizedRole,
          stationId: normalizedRole === 'ADMIN' ? null : parsed.stationId ?? null,
          active: parsed.active,
          passwordUpdatedAt: new Date(),
        },
        select: userSelect,
      });

      res.status(201).json({
        success: true,
        data: { ...created, role: normalizeRole(created.role), activeSessionsCount: 0, lastActivityAt: null },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error creando usuario');
    }
  },

  async updateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }

      const superAdmin = isSuperAdminRole(req.user?.role);
      const existingRole = normalizeRole(existing.role);

      if (!canManageTargetUser(req.user?.role, existing.role)) {
        res.status(403).json({
          success: false,
          error: 'No tienes permisos para modificar este usuario.',
        });
        return;
      }

      const parsed = updateUserSchema.parse(req.body);
      const nextRole =
        existingRole === 'SUPER_ADMIN'
          ? 'SUPER_ADMIN'
          : parsed.role === 'ADMIN'
          ? 'ADMIN'
          : 'OPERATOR';

      if (!superAdmin && nextRole !== 'OPERATOR') {
        res.status(403).json({
          success: false,
          error: 'Solo el Ingeniero (SUPER_ADMIN) puede asignar el perfil Administrador.',
        });
        return;
      }

      if (nextRole === 'OPERATOR' && !parsed.stationId) {
        res.status(400).json({
          success: false,
          error: 'Debes asignar una estación a los operadores.',
        });
        return;
      }

      const updateData: {
        fullName: string;
        role: string;
        stationId: string | null;
        active: boolean;
        passwordHash?: string;
        passwordUpdatedAt?: Date;
      } = {
        fullName: parsed.fullName,
        role: nextRole,
        stationId: nextRole === 'OPERATOR' ? parsed.stationId ?? null : null,
        active: existingRole === 'SUPER_ADMIN' ? true : parsed.active,
      };

      let passwordChanged = false;
      if (parsed.password && parsed.password.length >= 6) {
        updateData.passwordHash = await bcrypt.hash(parsed.password, 10);
        updateData.passwordUpdatedAt = new Date();
        passwordChanged = true;
      }

      const updated = await prisma.user.update({
        where: { id },
        data: updateData,
        select: userSelect,
      });

      if (!updated.active) {
        await sessionService.revokeAllUserSessions(id, 'USER_DISABLED');
      } else if (passwordChanged) {
        await sessionService.revokeAllUserSessions(id, 'PASSWORD_CHANGED');
      }

      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando usuario');
    }
  },

  async deleteUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      if (req.user?.id === id) {
        res.status(400).json({ success: false, error: 'No puedes eliminar tu propio usuario activo.' });
        return;
      }
      const existing = await prisma.user.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Usuario no encontrado' });
        return;
      }
      if (normalizeRole(existing.role) === 'SUPER_ADMIN') {
        res.status(403).json({
          success: false,
          error: 'Las cuentas de Ingeniero (SUPER_ADMIN) están protegidas contra eliminación.',
        });
        return;
      }
      if (!canManageTargetUser(req.user?.role, existing.role)) {
        res.status(403).json({
          success: false,
          error: 'No tienes permisos para eliminar este usuario.',
        });
        return;
      }
      await prisma.user.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando usuario');
    }
  },
};
