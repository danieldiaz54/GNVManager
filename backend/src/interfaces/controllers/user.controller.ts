import type { Response } from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../infrastructure/webserver/middlewares/auth.middleware';
import { getParamId, handleControllerError, prisma } from './helpers';

const createUserSchema = z.object({
  username: z.string().trim().min(3, 'El usuario debe tener al menos 3 caracteres').max(50),
  fullName: z.string().trim().min(1, 'El nombre completo es obligatorio').max(120),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(100),
  role: z.enum(['ADMIN', 'STATION_USER']),
  stationId: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  password: z.string().min(6).max(100).optional().or(z.literal('')),
  role: z.enum(['ADMIN', 'STATION_USER']),
  stationId: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  role: true,
  stationId: true,
  active: true,
  createdAt: true,
  station: {
    select: { id: true, name: true, city: true, stationType: true },
  },
};

export const userController = {
  async getUsers(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const users = await prisma.user.findMany({
        orderBy: [{ role: 'asc' }, { username: 'asc' }],
        select: userSelect,
      });
      res.status(200).json({ success: true, data: users });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando usuarios');
    }
  },

  async createUser(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const parsed = createUserSchema.parse(req.body);

      if (parsed.role === 'STATION_USER' && !parsed.stationId) {
        res.status(400).json({
          success: false,
          error: 'Debes asignar una estación a los usuarios de estación.',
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
          role: parsed.role,
          stationId: parsed.role === 'ADMIN' ? null : parsed.stationId ?? null,
          active: parsed.active,
        },
        select: userSelect,
      });

      res.status(201).json({ success: true, data: created });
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

      const parsed = updateUserSchema.parse(req.body);
      if (parsed.role === 'STATION_USER' && !parsed.stationId) {
        res.status(400).json({
          success: false,
          error: 'Debes asignar una estación a los usuarios de estación.',
        });
        return;
      }

      const updateData: {
        fullName: string;
        role: string;
        stationId: string | null;
        active: boolean;
        passwordHash?: string;
      } = {
        fullName: parsed.fullName,
        role: parsed.role,
        stationId: parsed.role === 'ADMIN' ? null : parsed.stationId ?? null,
        active: parsed.active,
      };

      if (parsed.password && parsed.password.length >= 6) {
        updateData.passwordHash = await bcrypt.hash(parsed.password, 10);
      }

      const updated = await prisma.user.update({
        where: { id },
        data: updateData,
        select: userSelect,
      });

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
      await prisma.user.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando usuario');
    }
  },
};
