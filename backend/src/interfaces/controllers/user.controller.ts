import type { Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isSuperAdminRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { accessPolicyService } from '../../application/services/AccessPolicyService';
import {
  classifySessionStatus,
  IDLE_TIMEOUT_MS,
  normalizeRole,
  sessionService,
} from '../../application/services/SessionService';
import { getParamId, handleControllerError, parseBoundedLimit, prisma } from './helpers';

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
} as const;

export const userController = {
  async getUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const superAdmin = isSuperAdminRole(req.user?.role);
      const where = superAdmin ? {} : { role: { in: ['OPERATOR', 'STATION_USER'] } };
      const take = parseBoundedLimit(req.query.limit, 200, 500);

      const now = new Date();
      const idleCutoff = new Date(now.getTime() - IDLE_TIMEOUT_MS);

      // SQL _count exacto de sesiones activas + solo la última sesión (take: 1) en lugar de traer 10 sesiones por usuario
      const users = await prisma.user.findMany({
        where,
        take,
        orderBy: [{ role: 'asc' }, { username: 'asc' }],
        select: {
          ...userSelect,
          _count: {
            select: {
              sessions: {
                where: {
                  revokedAt: null,
                  expiresAt: { gt: now },
                  lastActivityAt: { gt: idleCutoff },
                },
              },
            },
          },
          sessions: {
            orderBy: { lastActivityAt: 'desc' },
            take: 1,
            select: { lastActivityAt: true },
          },
        },
      });

      const enriched = users.map((u) => ({
        id: u.id,
        username: u.username,
        fullName: u.fullName,
        role: normalizeRole(u.role),
        stationId: u.stationId,
        authProvider: u.authProvider,
        active: u.active,
        lastLoginAt: u.lastLoginAt,
        lastActivityAt: u.sessions[0]?.lastActivityAt ?? u.lastLoginAt ?? null,
        passwordUpdatedAt: u.passwordUpdatedAt,
        createdAt: u.createdAt,
        station: u.station,
        activeSessionsCount: u._count.sessions,
      }));

      res.status(200).json({ success: true, data: enriched });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando usuarios');
    }
  },

  async getUserSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!target) throw new AppHttpError('Usuario no encontrado', 404);

      accessPolicyService.assertCanManageTargetUser(
        req.user?.role,
        target.role,
        'No tienes permisos para consultar las sesiones de este usuario.'
      );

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
      const formatted = sessions.map((s) => ({
        ...s,
        ...classifySessionStatus(s, nowMs),
      }));

      res.status(200).json({ success: true, data: formatted });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando sesiones del usuario');
    }
  },

  async revokeSingleSession(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req, 'id');
      const sessionId = getParamId(req, 'sessionId');
      if (!id || !sessionId) throw new AppHttpError('Parámetros inválidos', 400);

      const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!target) throw new AppHttpError('Usuario no encontrado', 404);

      accessPolicyService.assertCanManageTargetUser(
        req.user?.role,
        target.role,
        'No tienes permisos para revocar sesiones de este usuario.'
      );

      const session = await prisma.userSession.findFirst({
        where: { id: sessionId, userId: id },
        select: { id: true },
      });
      if (!session) throw new AppHttpError('Sesión no encontrada', 404);

      await sessionService.revokeSessionById(sessionId, 'ADMIN_REVOKED');
      res.status(200).json({ success: true, message: 'Sesión cerrada correctamente.' });
    } catch (error) {
      handleControllerError(res, error, 'Error revocando sesión');
    }
  },

  async revokeAllSessions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const target = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!target) throw new AppHttpError('Usuario no encontrado', 404);

      accessPolicyService.assertCanManageTargetUser(
        req.user?.role,
        target.role,
        'No tienes permisos para cerrar las sesiones de este usuario.'
      );

      const exceptCurrent = req.user?.id === id ? req.user.sid : undefined;
      const revokedCount = await sessionService.revokeAllUserSessions(
        id,
        'ADMIN_REVOKED',
        exceptCurrent
      );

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
        throw new AppHttpError(
          'Solo el Ingeniero (SUPER_ADMIN) puede crear cuentas de Administrador.',
          403
        );
      }

      if (normalizedRole === 'OPERATOR' && !parsed.stationId) {
        throw new AppHttpError('Debes asignar una estación a los operadores.', 400);
      }

      const existing = await prisma.user.findUnique({
        where: { username: parsed.username },
        select: { id: true },
      });
      if (existing) {
        throw new AppHttpError('Ya existe un usuario con ese nombre', 400);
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
        data: {
          ...created,
          role: normalizeRole(created.role),
          activeSessionsCount: 0,
          lastActivityAt: null,
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error creando usuario');
    }
  },

  async updateUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true, stationId: true, active: true },
      });
      if (!existing) throw new AppHttpError('Usuario no encontrado', 404);

      const superAdmin = isSuperAdminRole(req.user?.role);
      const existingRole = normalizeRole(existing.role);

      accessPolicyService.assertCanManageTargetUser(
        req.user?.role,
        existing.role,
        'No tienes permisos para modificar este usuario.'
      );

      const parsed = updateUserSchema.parse(req.body);
      const nextRole =
        existingRole === 'SUPER_ADMIN'
          ? 'SUPER_ADMIN'
          : parsed.role === 'ADMIN'
          ? 'ADMIN'
          : 'OPERATOR';

      if (!superAdmin && nextRole !== 'OPERATOR') {
        throw new AppHttpError(
          'Solo el Ingeniero (SUPER_ADMIN) puede asignar el perfil Administrador.',
          403
        );
      }

      if (nextRole === 'OPERATOR' && !parsed.stationId) {
        throw new AppHttpError('Debes asignar una estación a los operadores.', 400);
      }

      const nextActive = existingRole === 'SUPER_ADMIN' ? true : parsed.active;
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
        active: nextActive,
      };

      const passwordChanged = Boolean(parsed.password && parsed.password.trim().length >= 6);
      if (passwordChanged && parsed.password) {
        updateData.passwordHash = await bcrypt.hash(parsed.password, 10);
        updateData.passwordUpdatedAt = new Date();
      }

      const updated = await prisma.user.update({
        where: { id },
        data: updateData,
        select: userSelect,
      });

      // Invalidar SIEMPRE caché de sesiones del usuario al modificar rol, estación, nombre o estado
      let sessionsRevoked = false;
      if (!updateData.active) {
        await sessionService.revokeAllUserSessions(id, 'USER_DISABLED');
        sessionsRevoked = true;
      } else if (passwordChanged) {
        await sessionService.revokeAllUserSessions(id, 'PASSWORD_CHANGED');
        sessionsRevoked = true;
      } else {
        sessionService.invalidateUserCache(id);
      }

      res.status(200).json({
        success: true,
        data: {
          ...updated,
          role: normalizeRole(updated.role),
          ...(sessionsRevoked ? { activeSessionsCount: 0 } : {}),
        },
      });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando usuario');
    }
  },

  async deleteUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      if (req.user?.id === id) {
        throw new AppHttpError('No puedes eliminar tu propio usuario activo.', 400);
      }

      const existing = await prisma.user.findUnique({
        where: { id },
        select: { id: true, role: true },
      });
      if (!existing) throw new AppHttpError('Usuario no encontrado', 404);

      if (normalizeRole(existing.role) === 'SUPER_ADMIN') {
        throw new AppHttpError('No se puede eliminar la cuenta del Ingeniero (SUPER_ADMIN).', 403);
      }

      accessPolicyService.assertCanManageTargetUser(
        req.user?.role,
        existing.role,
        'No tienes permisos para eliminar este usuario.'
      );

      // Invalidar caché inmediatamente antes de eliminar (evita ventana de 15s de sesión fantasma)
      sessionService.invalidateUserCache(id);
      await prisma.user.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando usuario');
    }
  },
};
