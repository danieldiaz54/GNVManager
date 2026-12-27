import type { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../infrastructure/database/prismaClient';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { InvalidReconciliationDataError } from '../../domain/exceptions/InvalidReconciliationDataError';
import { RecordNotFoundError } from '../../domain/exceptions/RecordNotFoundError';
import {
  DivergenceException,
  PressureExceededException,
} from '../../domain/entities/Thermodynamics';
import { SessionAuthError } from '../../application/services/SessionService';
import {
  StationThermoMeta,
  thermodynamicMetadataService,
} from '../../application/services/ThermodynamicMetadataService';

export { prisma };
export type { StationThermoMeta };

export const invalidateGasProfileCache = (gasProfileId?: string): void =>
  thermodynamicMetadataService.invalidateGasProfile(gasProfileId);

export const invalidateStationMetaCache = (stationIds?: string | string[]): void =>
  thermodynamicMetadataService.invalidateStationMeta(stationIds);

export const resolveGasComposition = (gasProfileId?: string | null) =>
  thermodynamicMetadataService.resolveGasComposition(gasProfileId);

export const getStationThermodynamicMeta = (stationId?: string | null) =>
  thermodynamicMetadataService.getStationThermodynamicMeta(stationId);

export const getParamId = (req: Request, paramName = 'id'): string | null => {
  const raw = req.params[paramName];
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string' && raw[0].length > 0) return raw[0];
  return null;
};

export const parseBoundedLimit = (
  raw: unknown,
  defaultLimit = 100,
  maxLimit = 300
): number => {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return defaultLimit;
  return Math.min(Math.floor(n), maxLimit);
};

export function handleControllerError(
  res: Response,
  error: unknown,
  fallbackMessage: string
): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ success: false, error: 'Datos inválidos', details: error.issues });
    return;
  }
  if (error instanceof AppHttpError) {
    res.status(error.statusCode).json({
      success: false,
      error: error.message,
      ...(error.code ? { code: error.code } : {}),
    });
    return;
  }
  if (error instanceof SessionAuthError) {
    res.status(error.statusCode).json({
      success: false,
      error: error.message,
      code: error.reason,
    });
    return;
  }
  if (error instanceof RecordNotFoundError) {
    res.status(404).json({ success: false, error: error.message });
    return;
  }
  if (error instanceof InvalidReconciliationDataError) {
    res.status(400).json({ success: false, error: error.message });
    return;
  }
  if (error instanceof DivergenceException || error instanceof PressureExceededException) {
    res.status(422).json({ success: false, error: error.message });
    return;
  }
  if (error instanceof Prisma.PrismaClientInitializationError) {
    console.error('[DB Unavailable]:', error.message);
    res.status(503).json({
      success: false,
      error: 'No hay conexión con la base de datos. Intenta nuevamente en unos segundos.',
      code: 'DB_UNAVAILABLE',
    });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (
      error.code === 'P1001' ||
      error.code === 'P1002' ||
      error.code === 'P1008' ||
      error.code === 'P1017' ||
      error.code === 'P2024'
    ) {
      console.error(`[DB Unavailable ${error.code}]:`, error.message);
      res.status(503).json({
        success: false,
        error: 'No hay conexión con la base de datos. Intenta nuevamente en unos segundos.',
        code: 'DB_UNAVAILABLE',
      });
      return;
    }
    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: 'Ya existe un registro con ese identificador único.',
      });
      return;
    }
    if (error.code === 'P2003') {
      res.status(409).json({
        success: false,
        error: 'No se puede completar la operación porque el registro está vinculado a otros datos.',
      });
      return;
    }
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Registro no encontrado.' });
      return;
    }
  }
  console.error(error);
  res.status(500).json({ success: false, error: fallbackMessage });
}
