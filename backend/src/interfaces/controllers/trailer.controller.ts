import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { getParamId, handleControllerError, parseBoundedLimit, prisma } from './helpers';

const trailerSchema = z.object({
  plate: z.string().trim().min(1),
  code: z.string().trim().optional().nullable(),
  storageModuleId: z.string().optional().nullable(),
  cylinderCount: z.number().int().positive().max(24),
  cylinderCapacityLiters: z.number().positive(),
  totalCapacityLiters: z.number().positive().optional(),
  defaultValveGroups: z.number().int().positive().max(12).optional().default(4),
  workingPressureBar: z.number().positive().optional().default(250.0),
  active: z.boolean().optional().default(true),
});

export const trailerController = {
  async getTrailers(req: Request, res: Response): Promise<void> {
    try {
      const activeOnly = req.query.activeOnly === 'true';
      const take = parseBoundedLimit(req.query.limit, 200, 500);
      const trailers = await prisma.trailerUnit.findMany({
        where: activeOnly ? { active: true } : {},
        take,
        orderBy: { plate: 'asc' },
      });
      res.status(200).json({ success: true, data: trailers });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando flota de tráileres');
    }
  },

  async createTrailer(req: Request, res: Response): Promise<void> {
    try {
      const parsed = trailerSchema.parse(req.body);
      const existing = await prisma.trailerUnit.findUnique({
        where: { plate: parsed.plate },
        select: { id: true },
      });
      if (existing) throw new AppHttpError('Ya existe un tráiler con esa placa', 400);

      const totalCapacityLiters =
        parsed.totalCapacityLiters ?? parsed.cylinderCount * parsed.cylinderCapacityLiters;

      const created = await prisma.trailerUnit.create({
        data: { ...parsed, totalCapacityLiters },
      });
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      handleControllerError(res, error, 'Error creando tráiler');
    }
  },

  async updateTrailer(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.trailerUnit.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Tráiler no encontrado', 404);

      const parsed = trailerSchema.parse(req.body);
      const totalCapacityLiters =
        parsed.totalCapacityLiters ?? parsed.cylinderCount * parsed.cylinderCapacityLiters;

      const updated = await prisma.trailerUnit.update({
        where: { id },
        data: { ...parsed, totalCapacityLiters },
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando tráiler');
    }
  },

  async deleteTrailer(req: Request, res: Response): Promise<void> {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID inválido', 400);

      const existing = await prisma.trailerUnit.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!existing) throw new AppHttpError('Tráiler no encontrado', 404);

      await prisma.trailerUnit.delete({ where: { id } });
      res.status(204).send();
    } catch (error) {
      handleControllerError(res, error, 'Error eliminando tráiler');
    }
  },
};
