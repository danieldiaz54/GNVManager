import type { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  DivergenceException,
  GasComposition,
  PressureExceededException,
  STANDARD_GAS_COMPOSITION,
} from '../../domain/entities/Thermodynamics';

export const prisma = new PrismaClient();

export const getParamId = (req: Request, paramName = 'id'): string | null => {
  const raw = req.params[paramName];
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string' && raw[0].length > 0) return raw[0];
  return null;
};

export async function resolveGasComposition(gasProfileId?: string | null): Promise<GasComposition> {
  if (!gasProfileId) return STANDARD_GAS_COMPOSITION;
  try {
    const profile = await prisma.gasProfile.findUnique({ where: { id: gasProfileId } });
    if (profile) {
      return {
        molarMass: profile.molarMass,
        criticalPressure: profile.criticalPressure,
        criticalTemperature: profile.criticalTemperature,
        standardZFactor: profile.compressibilityFactor ?? undefined,
      };
    }
  } catch (err) {
    console.warn('No se pudo cargar la fuente de gas, usando estándar:', err);
  }
  return STANDARD_GAS_COMPOSITION;
}

export function handleControllerError(
  res: Response,
  error: unknown,
  fallbackMessage: string
): void {
  if (error instanceof z.ZodError) {
    res.status(400).json({ success: false, error: 'Datos inválidos', details: error.issues });
    return;
  }
  if (error instanceof DivergenceException || error instanceof PressureExceededException) {
    res.status(422).json({ success: false, error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ success: false, error: fallbackMessage });
}
