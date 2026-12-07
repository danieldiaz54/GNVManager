import type { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../infrastructure/webserver/middlewares/auth.middleware';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { accessPolicyService } from '../../application/services/AccessPolicyService';
import {
  getParamId,
  handleControllerError,
  invalidateStationMetaCache,
  parseBoundedLimit,
  prisma,
} from './helpers';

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

async function resolveStationGasLinkage(
  stationType: 'MADRE' | 'HIJA',
  requestedMotherId: string | null | undefined,
  requestedGasProfileId: string | null | undefined,
  selfId?: string
): Promise<{ motherStationId: string | null; defaultGasProfileId: string | null }> {
  if (stationType === 'MADRE') {
    return {
      motherStationId: null,
      defaultGasProfileId: requestedGasProfileId ?? null,
    };
  }
  if (!requestedMotherId) {
    return { motherStationId: null, defaultGasProfileId: null };
  }
  if (selfId && requestedMotherId === selfId) {
    throw new AppHttpError('Una estación no puede ser madre de sí misma', 400);
  }
  const mother = await prisma.station.findUnique({
    where: { id: requestedMotherId },
    select: { id: true, stationType: true, defaultGasProfileId: true },
  });
  if (!mother || mother.stationType !== 'MADRE') {
    throw new AppHttpError('La estación madre seleccionada no es válida', 400);
  }
  return {
    motherStationId: mother.id,
    defaultGasProfileId: mother.defaultGasProfileId ?? null,
  };
}

export const stationController = {
  async getStations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const scopeFilter = accessPolicyService.resolveStationListFilter(req.user);
      if (scopeFilter === null) {
        res.status(200).json({ success: true, data: [] });
        return;
      }

      const summaryOnly = req.query.summary === 'true';
      const activeOnly = req.query.activeOnly === 'true';
      const where = {
        ...scopeFilter,
        ...(activeOnly ? { active: true } : {}),
      };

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
          banks: {
            ...(activeOnly ? { where: { active: true } } : {}),
            orderBy: { displayOrder: 'asc' },
          },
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
      if (!id) throw new AppHttpError('ID inválido', 400);

      accessPolicyService.assertCanReadStation(req.user, id);

      const includeSnapshots = req.query.includeSnapshots === 'true';
      const activeBanksOnly = req.query.activeBanksOnly === 'true';

      const station = await prisma.station.findUnique({
        where: { id },
        include: {
          motherStation: {
            select: { id: true, name: true, defaultGasProfileId: true },
          },
          banks: {
            ...(activeBanksOnly ? { where: { active: true } } : {}),
            orderBy: { displayOrder: 'asc' },
          },
          ...(includeSnapshots
            ? {
                inventorySnapshots: {
                  orderBy: { recordedAt: 'desc' },
                  take: 20,
                  include: { _count: { select: { bankReadings: true } } },
                },
              }
            : {}),
        },
      });
      if (!station) throw new AppHttpError('Estación no encontrada', 404);
      res.status(200).json({ success: true, data: station });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando estación');
    }
  },

  async createStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const data = stationSchema.parse(req.body);
      const existing = await prisma.station.findUnique({
        where: { name: data.name },
        select: { id: true },
      });
      if (existing) {
        throw new AppHttpError('Ya existe una estación con este nombre', 400);
      }

      const linkage = await resolveStationGasLinkage(
        data.stationType,
        data.motherStationId,
        data.defaultGasProfileId
      );

      const created = await prisma.station.create({
        data: { ...data, ...linkage },
        include: {
          motherStation: {
            select: { id: true, name: true, defaultGasProfileId: true },
          },
          banks: { orderBy: { displayOrder: 'asc' } },
        },
      });
      invalidateStationMetaCache(created.id);
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      handleControllerError(res, error, 'Error creando estación');
    }
  },

  async updateStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const data = stationSchema.parse(req.body);
      const existing = await prisma.station.findUnique({
        where: { id },
        select: { id: true, stationType: true, daughterStations: { select: { id: true } } },
      });
      if (!existing) throw new AppHttpError('Estación no encontrada', 404);

      const linkage = await resolveStationGasLinkage(
        data.stationType,
        data.motherStationId,
        data.defaultGasProfileId,
        id
      );

      const updated = await prisma.$transaction(async (tx) => {
        const st = await tx.station.update({
          where: { id },
          data: { ...data, ...linkage },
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

      const affectedIds = [id, ...existing.daughterStations.map((d) => d.id)];
      invalidateStationMetaCache(affectedIds);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando estación');
    }
  },

  async deleteStation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.station.findUnique({
        where: { id },
        select: { id: true, daughterStations: { select: { id: true } } },
      });
      if (!existing) throw new AppHttpError('Estación no encontrada', 404);

      await prisma.station.delete({ where: { id } });
      invalidateStationMetaCache([id, ...existing.daughterStations.map((d) => d.id)]);
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando estación');
    }
  },

  async createBank(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req);
      if (!stationId) throw new AppHttpError('ID de estación inválido', 400);

      const station = await prisma.station.findUnique({
        where: { id: stationId },
        select: { id: true },
      });
      if (!station) throw new AppHttpError('Estación no encontrada', 404);

      const parsed = bankSchema.parse(req.body);
      const totalCapacityLiters =
        parsed.totalCapacityLiters ?? parsed.cylinderCount * parsed.cylinderCapacityLiters;

      const bank = await prisma.stationStorageBank.create({
        data: {
          stationId,
          ...parsed,
          totalCapacityLiters,
        },
      });
      res.status(201).json({ success: true, data: bank });
    } catch (error) {
      handleControllerError(res, error, 'Error creando batería en la estación');
    }
  },

  async updateBank(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req, 'id');
      const bankId = getParamId(req, 'bankId');
      if (!stationId || !bankId) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.stationStorageBank.findFirst({
        where: { id: bankId, stationId },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Batería no encontrada en esta estación', 404);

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
      if (!stationId || !bankId) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.stationStorageBank.findFirst({
        where: { id: bankId, stationId },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Batería no encontrada en esta estación', 404);

      await prisma.stationStorageBank.delete({ where: { id: bankId } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando batería');
    }
  },

  async getSnapshots(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req);
      if (!stationId) throw new AppHttpError('ID de estación inválido', 400);

      accessPolicyService.assertCanReadStation(req.user, stationId);

      const summaryOnly = req.query.summary === 'true';
      const take = parseBoundedLimit(req.query.limit, 30, 100);

      if (summaryOnly) {
        const snapshots = await prisma.stationInventorySnapshot.findMany({
          where: { stationId },
          orderBy: { recordedAt: 'desc' },
          take,
          select: {
            id: true,
            stationId: true,
            recordedAt: true,
            snapshotType: true,
            temperatureC: true,
            gasProfileId: true,
            totalVolumeSm3: true,
            totalMassKg: true,
            notes: true,
            _count: { select: { bankReadings: true } },
          },
        });
        res.status(200).json({
          success: true,
          data: snapshots.map((s) => ({
            id: s.id,
            stationId: s.stationId,
            recordedAt: s.recordedAt,
            snapshotType: s.snapshotType,
            temperatureC: s.temperatureC,
            gasProfileId: s.gasProfileId,
            totalVolumeSm3: s.totalVolumeSm3,
            totalMassKg: s.totalMassKg,
            notes: s.notes,
            bankReadingsCount: s._count.bankReadings,
          })),
        });
        return;
      }

      const snapshots = await prisma.stationInventorySnapshot.findMany({
        where: { stationId },
        orderBy: { recordedAt: 'desc' },
        take,
        include: { bankReadings: true },
      });
      res.status(200).json({ success: true, data: snapshots });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando cortes de manómetros');
    }
  },

  async getSnapshotById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stationId = getParamId(req, 'id');
      const snapshotId = getParamId(req, 'snapshotId');
      if (!stationId || !snapshotId) throw new AppHttpError('Parámetros inválidos', 400);

      accessPolicyService.assertCanReadStation(req.user, stationId);

      const snapshot = await prisma.stationInventorySnapshot.findFirst({
        where: { id: snapshotId, stationId },
        include: { bankReadings: true },
      });
      if (!snapshot) throw new AppHttpError('Corte de inventario no encontrado', 404);

      res.status(200).json({ success: true, data: snapshot });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando detalle del corte');
    }
  },
};
