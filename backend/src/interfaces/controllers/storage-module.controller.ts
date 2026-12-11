import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { getParamId, handleControllerError, parseBoundedLimit, prisma } from './helpers';

const storageModuleSchema = z.object({
  name: z.string().trim().min(1),
  type: z.enum(['ESTACIONARIA', 'TRANSPORTE']),
  cylinderCount: z.number().int().positive(),
  cylinderCapacityLiters: z.number().positive(),
  workingPressureBar: z.number().positive().default(250.0),
  testPressureBar: z.number().positive().default(375.0),
  safetyReliefPressureBar: z.number().positive().default(273.0),
  minOperatingTempC: z.number().default(-50.0),
  maxOperatingTempC: z.number().default(60.0),
  tareWeightKg: z.number().positive().optional().nullable(),
  maxPayloadKg: z.number().positive().optional().nullable(),
  grossWeightKg: z.number().positive().optional().nullable(),
  chassisType: z.string().optional().nullable(),
  tubeMaterial: z.string().optional().nullable(),
  tubeOuterDiameterMm: z.number().positive().optional().nullable(),
  tubeLengthMm: z.number().positive().optional().nullable(),
  plugConfiguration: z.string().optional().nullable(),
  valveManufacturer: z.string().optional().nullable(),
  manufacturingStandard: z.string().optional().nullable(),
  certificationAgency: z.string().optional().nullable(),
  designLifeYears: z.number().int().positive().optional().default(15),
});

export const storageModuleController = {
  async getStorageModules(req: Request, res: Response): Promise<void> {
    try {
      const take = parseBoundedLimit(req.query.limit, 200, 500);
      const summaryOnly = req.query.summary === 'true';
      const typeParam = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : undefined;
      const where =
        typeParam === 'ESTACIONARIA' || typeParam === 'TRANSPORTE' ? { type: typeParam } : {};

      if (summaryOnly) {
        const modules = await prisma.storageModule.findMany({
          where,
          take,
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            name: true,
            type: true,
            cylinderCount: true,
            cylinderCapacityLiters: true,
            totalCapacityLiters: true,
            workingPressureBar: true,
          },
        });
        res.status(200).json(modules);
        return;
      }

      const modules = await prisma.storageModule.findMany({
        where,
        take,
        orderBy: { createdAt: 'desc' },
      });
      res.status(200).json(modules);
    } catch (error) {
      handleControllerError(res, error, 'Error consultando módulos de almacenamiento');
    }
  },

  async getStorageModuleById(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const mod = await prisma.storageModule.findUnique({ where: { id } });
      if (!mod) throw new AppHttpError('Módulo de almacenamiento no encontrado', 404);

      res.status(200).json(mod);
    } catch (error) {
      handleControllerError(res, error, 'Error consultando módulo de almacenamiento');
    }
  },

  async createStorageModule(req: Request, res: Response): Promise<void> {
    try {
      const data = storageModuleSchema.parse(req.body);
      const existing = await prisma.storageModule.findUnique({
        where: { name: data.name },
        select: { id: true },
      });
      if (existing) {
        throw new AppHttpError('Ya existe un almacenamiento con este nombre', 400);
      }

      const totalCapacityLiters = data.cylinderCount * data.cylinderCapacityLiters;
      const newModule = await prisma.storageModule.create({
        data: { ...data, totalCapacityLiters },
      });
      res.status(201).json(newModule);
    } catch (error) {
      handleControllerError(res, error, 'Error creando módulo de almacenamiento');
    }
  },

  async updateStorageModule(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.storageModule.findUnique({
        where: { id },
        select: { id: true, cylinderCount: true, cylinderCapacityLiters: true },
      });
      if (!existing) throw new AppHttpError('Módulo de almacenamiento no encontrado', 404);

      const data = storageModuleSchema.partial().parse(req.body);
      const nextCylinderCount = data.cylinderCount ?? existing.cylinderCount;
      const nextCylinderCap = data.cylinderCapacityLiters ?? existing.cylinderCapacityLiters;
      const totalCapacityLiters = nextCylinderCount * nextCylinderCap;

      const updated = await prisma.storageModule.update({
        where: { id },
        data: { ...data, totalCapacityLiters },
      });
      res.status(200).json(updated);
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando módulo de almacenamiento');
    }
  },

  async deleteStorageModule(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.storageModule.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Módulo de almacenamiento no encontrado', 404);

      await prisma.storageModule.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando módulo de almacenamiento');
    }
  },
};
