import type { Response } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isAdminOrSuperRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import { getParamId, handleControllerError, invalidateStationMetaCache, prisma } from './helpers';

const stationSchema = z.object({
  name: z.string().trim().min(1),
  ceco: z.string().trim().optional().nullable(),
  city: z.string().trim().min(1),
  stationType: z.enum(['MADRE', 'HIJA']).default('HIJA'),
  atmosphericPressureBar: z.number().positive().max(1.5).default(1.01325),
  defaultTempC: z.number().min(-20).max(70).default(30.0),
  dispenserDensity: z.number().positive().max(1.5).default(0.703),
  tolerancePercent: z.number().positive().max(20).default(2.0),
  defaultGasProfileId: z.string().optional().nullable(),
  motherStationId: z.string().optional().nullable(),
  active: z.boolean().optional().default(true),
});

const bankSchema = z.object({
  label: z.string().trim().min(1),
  displayOrder: z.number().int().nonnegative(),
  storageModuleId: z.string().optional().nullable(),
  cylinderCount: z.number().int().positive(),
  cylinderCapacityLiters: z.number().positive(),
  totalCapacityLiters: z.number().positive().optional(),
  workingPressureBar: z.number().positive().optional().default(250.0),
  active: z.boolean().optional().default(true),
});

export const stationController = {
  async getStations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const admin = isAdminOrSuperRole(req.user?.role);
      const where = !admin && req.user?.stationId ? { id: req.user.stationId } : {};
      const summaryOnly = req.query.summary === 'true';

      if (summaryOnly) {
        const stations = await prisma.station.findMany({
          where,
          orderBy: [{ stationType: 'desc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            city: true,
            stationType: true,
            defaultGasProfileId: true,
            motherStationId: true,
            active: true,
          },
        });
        res.status(200).json({ success: true, data: stations });
        return;
      }

      const stations = await prisma.station.findMany({
        where,
        orderBy: [{ stationType: 'desc' }, { name: 'asc' }],
        include: {
          motherStation: {
            select: { id: true, name: true, defaultGasProfileId: true },
          },
          banks: { orderBy: { displayOrder: 'asc' } },
        },
      });
      res.status(200).json({ success: true, data: stations });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando estaciones');
    }
  },

  async getStationById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      if (!isAdminOrSuperRole(req.user?.role) && req.user?.stationId !== id) {
        res.status(403).json({ success: false, error: 'Solo puedes consultar tu propia estación.' });
        return;
      }
      const includeSnapshots = req.query.includeSnapshots === 'true';
      const station = await prisma.station.findUnique({
        where: { id },
        include: {
          motherStation: {
            select: { id: true, name: true, defaultGasProfileId: true },
          },
          banks: { orderBy: { displayOrder: 'asc' } },
          ...(includeSnapshots
            ? {
                inventorySnapshots: {
                  orderBy: { recordedAt: 'desc' },
                  take: 20,
                  include: { bankReadings: true },
                },
              }
            : {}),
        },
      });
      if (!station) {
        res.status(404).json({ success: false, error: 'Estación no encontrada' });
        return;
      }
      res.status(200).json({ success: true, data: station });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando estación');
    }
  },

  async createStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = stationSchema.parse(req.body);
      const existing = await prisma.station.findUnique({ where: { name: data.name } });
      if (existing) {
        res.status(400).json({ success: false, error: 'Ya existe una estación con este nombre' });
        return;
      }

      let motherStationId: string | null = null;
      let defaultGasProfileId: string | null = data.defaultGasProfileId ?? null;

      if (data.stationType === 'HIJA') {
        if (data.motherStationId) {
          const mother = await prisma.station.findUnique({ where: { id: data.motherStationId } });
          if (!mother || mother.stationType !== 'MADRE') {
            res.status(400).json({ success: false, error: 'La estación madre seleccionada no es válida' });
            return;
          }
          motherStationId = mother.id;
          defaultGasProfileId = mother.defaultGasProfileId ?? null;
        } else {
          defaultGasProfileId = null;
        }
      }

      const created = await prisma.station.create({
        data: {
          ...data,
          motherStationId,
          defaultGasProfileId,
        },
        include: {
          motherStation: {
            select: { id: true, name: true, defaultGasProfileId: true },
          },
          banks: { orderBy: { displayOrder: 'asc' } },
        },
      });
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      handleControllerError(res, error, 'Error creando estación');
    }
  },

  async updateStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const data = stationSchema.parse(req.body);
      const existing = await prisma.station.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Estación no encontrada' });
        return;
      }

      let motherStationId: string | null = null;
      let defaultGasProfileId: string | null = data.defaultGasProfileId ?? null;

      if (data.stationType === 'HIJA') {
        if (data.motherStationId) {
          if (data.motherStationId === id) {
            res.status(400).json({ success: false, error: 'Una estación no puede ser madre de sí misma' });
            return;
          }
          const mother = await prisma.station.findUnique({ where: { id: data.motherStationId } });
          if (!mother || mother.stationType !== 'MADRE') {
            res.status(400).json({ success: false, error: 'La estación madre seleccionada no es válida' });
            return;
          }
          motherStationId = mother.id;
          defaultGasProfileId = mother.defaultGasProfileId ?? null;
        } else {
          defaultGasProfileId = null;
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const st = await tx.station.update({
          where: { id },
          data: {
            ...data,
            motherStationId,
            defaultGasProfileId,
          },
          include: {
            motherStation: {
              select: { id: true, name: true, defaultGasProfileId: true },
            },
            banks: { orderBy: { displayOrder: 'asc' } },
          },
        });

        if (st.stationType === 'MADRE') {
          await tx.station.updateMany({
            where: { motherStationId: st.id },
            data: { defaultGasProfileId: st.defaultGasProfileId },
          });
        }

        return st;
      });
      invalidateStationMetaCache();
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando estación');
    }
  },

  async deleteStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const existing = await prisma.station.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Estación no encontrada' });
        return;
      }
      await prisma.station.delete({ where: { id } });
      invalidateStationMetaCache();
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando estación');
    }
  },

  async createBank(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req);
      if (!stationId) {
        res.status(400).json({ success: false, error: 'ID de estación inválido' });
        return;
      }
      const station = await prisma.station.findUnique({ where: { id: stationId } });
      if (!station) {
        res.status(404).json({ success: false, error: 'Estación no encontrada' });
        return;
      }
      const parsed = bankSchema.parse(req.body);
      const totalCapacityLiters =
        parsed.totalCapacityLiters ?? parsed.cylinderCount * parsed.cylinderCapacityLiters;

      const bank = await prisma.stationStorageBank.create({
        data: {
          ...parsed,
          totalCapacityLiters,
          stationId,
        },
      });
      res.status(201).json({ success: true, data: bank });
    } catch (error) {
      handleControllerError(res, error, 'Error agregando batería de almacenamiento');
    }
  },

  async updateBank(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req, 'id');
      const bankId = getParamId(req, 'bankId');
      if (!stationId || !bankId) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const existing = await prisma.stationStorageBank.findFirst({
        where: { id: bankId, stationId },
      });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Batería no encontrada en esta estación' });
        return;
      }
      const parsed = bankSchema.parse(req.body);
      const totalCapacityLiters =
        parsed.totalCapacityLiters ?? parsed.cylinderCount * parsed.cylinderCapacityLiters;

      const updated = await prisma.stationStorageBank.update({
        where: { id: bankId },
        data: { ...parsed, totalCapacityLiters },
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando batería');
    }
  },

  async deleteBank(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req, 'id');
      const bankId = getParamId(req, 'bankId');
      if (!stationId || !bankId) {
        res.status(400).json({ success: false, error: 'ID inválido' });
        return;
      }
      const existing = await prisma.stationStorageBank.findFirst({
        where: { id: bankId, stationId },
      });
      if (!existing) {
        res.status(404).json({ success: false, error: 'Batería no encontrada en esta estación' });
        return;
      }
      await prisma.stationStorageBank.delete({ where: { id: bankId } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando batería');
    }
  },

  async getSnapshots(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req);
      if (!stationId) {
        res.status(400).json({ success: false, error: 'ID de estación inválido' });
        return;
      }
      if (!isAdminOrSuperRole(req.user?.role) && req.user?.stationId !== stationId) {
        res.status(403).json({ success: false, error: 'Solo puedes consultar cortes de tu estación.' });
        return;
      }
      const snapshots = await prisma.stationInventorySnapshot.findMany({
        where: { stationId },
        orderBy: { recordedAt: 'desc' },
        take: 30,
        include: { bankReadings: true },
      });
      res.status(200).json({ success: true, data: snapshots });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando cortes de manómetros');
    }
  },
};
