import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import {
  getParamId,
  handleControllerError,
  invalidateGasProfileCache,
  parseBoundedLimit,
  prisma,
} from './helpers';

const gasProfileSchema = z.object({
  name: z.string().trim().min(1),
  reportDate: z.string().optional().nullable().transform((str) => (str ? new Date(str) : null)),
  reportNumber: z.string().optional().nullable(),
  methanePercentage: z.number().min(0).max(100).optional().nullable(),
  ethanePercentage: z.number().min(0).max(100).optional().nullable(),
  propanePercentage: z.number().min(0).max(100).optional().nullable(),
  isoButanePercentage: z.number().min(0).max(100).optional().nullable(),
  normalButanePercentage: z.number().min(0).max(100).optional().nullable(),
  isoPentanePercentage: z.number().min(0).max(100).optional().nullable(),
  normalPentanePercentage: z.number().min(0).max(100).optional().nullable(),
  hexanesPlusPercentage: z.number().min(0).max(100).optional().nullable(),
  nitrogenPercentage: z.number().min(0).max(100).optional().nullable(),
  carbonDioxidePercentage: z.number().min(0).max(100).optional().nullable(),
  oxygenPercentage: z.number().min(0).max(100).optional().nullable(),
  grossCalorificValue: z.number().optional().nullable(),
  specificGravity: z.number().positive().optional().nullable(),
  molarMass: z.number().positive(),
  compressibilityFactor: z.number().positive().max(2).optional().nullable(),
  wobbeIndex: z.number().optional().nullable(),
  criticalPressure: z.number().positive(),
  criticalTemperature: z.number().positive(),
});

export const gasProfileController = {
  async getProfiles(req: Request, res: Response): Promise<void> {
    try {
      const take = parseBoundedLimit(req.query.limit, 100, 300);
      const summaryOnly = req.query.summary === 'true';

      if (summaryOnly) {
        const profiles = await prisma.gasProfile.findMany({
          take,
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            molarMass: true,
            criticalPressure: true,
            criticalTemperature: true,
            compressibilityFactor: true,
          },
        });
        res.status(200).json(profiles);
        return;
      }

      const profiles = await prisma.gasProfile.findMany({
        take,
        orderBy: { name: 'asc' },
      });
      res.status(200).json(profiles);
    } catch (error) {
      handleControllerError(res, error, 'Error interno consultando fuentes de gas');
    }
  },

  async getProfileById(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const profile = await prisma.gasProfile.findUnique({ where: { id } });
      if (!profile) throw new AppHttpError('Perfil no encontrado', 404);

      res.status(200).json(profile);
    } catch (error) {
      handleControllerError(res, error, 'Error interno obteniendo perfil');
    }
  },

  async createProfile(req: Request, res: Response): Promise<void> {
    try {
      const data = gasProfileSchema.parse(req.body);

      const existing = await prisma.gasProfile.findUnique({
        where: { name: data.name },
        select: { id: true },
      });
      if (existing) throw new AppHttpError('Ya existe un perfil con este nombre', 400);

      const newProfile = await prisma.gasProfile.create({ data });
      invalidateGasProfileCache(newProfile.id);
      res.status(201).json(newProfile);
    } catch (error) {
      handleControllerError(res, error, 'Error interno creando perfil');
    }
  },

  async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const data = gasProfileSchema.parse(req.body);
      const existing = await prisma.gasProfile.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Perfil no encontrado', 404);

      const updated = await prisma.gasProfile.update({
        where: { id },
        data,
      });
      invalidateGasProfileCache(id);
      res.status(200).json(updated);
    } catch (error) {
      handleControllerError(res, error, 'Error interno actualizando perfil');
    }
  },

  async deleteProfile(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.gasProfile.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Perfil no encontrado', 404);

      await prisma.gasProfile.delete({ where: { id } });
      invalidateGasProfileCache(id);
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error interno eliminando perfil');
    }
  },
};
