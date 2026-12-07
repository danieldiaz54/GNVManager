import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../infrastructure/database/prismaClient';
import {
  DivergenceException,
  GasComposition,
  PressureExceededException,
  STANDARD_GAS_COMPOSITION,
} from '../../domain/entities/Thermodynamics';

export { prisma };

const METADATA_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutos

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const gasCompositionCache = new Map<string, CacheEntry<GasComposition>>();

export interface StationThermoMeta {
  id: string;
  atmosphericPressureBar: number;
  defaultGasProfileId: string | null;
  motherGasProfileId: string | null;
}

const stationMetaCache = new Map<string, CacheEntry<StationThermoMeta | null>>();

export function invalidateGasProfileCache(gasProfileId?: string): void {
  if (gasProfileId) {
    gasCompositionCache.delete(gasProfileId);
  } else {
    gasCompositionCache.clear();
  }
}

export function invalidateStationMetaCache(stationId?: string): void {
  if (stationId) {
    stationMetaCache.delete(stationId);
  } else {
    stationMetaCache.clear();
  }
}

export const getParamId = (req: Request, paramName = 'id'): string | null => {
  const raw = req.params[paramName];
  if (typeof raw === 'string' && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string' && raw[0].length > 0) return raw[0];
  return null;
};

export async function resolveGasComposition(gasProfileId?: string | null): Promise<GasComposition> {
  if (!gasProfileId) return STANDARD_GAS_COMPOSITION;

  const now = Date.now();
  const cached = gasCompositionCache.get(gasProfileId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const profile = await prisma.gasProfile.findUnique({ where: { id: gasProfileId } });
    if (profile) {
      const composition: GasComposition = {
        molarMass: profile.molarMass,
        criticalPressure: profile.criticalPressure,
        criticalTemperature: profile.criticalTemperature,
        standardZFactor: profile.compressibilityFactor ?? undefined,
      };
      gasCompositionCache.set(gasProfileId, {
        value: composition,
        expiresAt: now + METADATA_CACHE_TTL_MS,
      });
      return composition;
    }
  } catch (err) {
    console.warn('No se pudo cargar la fuente de gas, usando estándar:', err);
  }
  return STANDARD_GAS_COMPOSITION;
}

export async function getStationThermodynamicMeta(
  stationId?: string | null
): Promise<StationThermoMeta | null> {
  if (!stationId) return null;

  const now = Date.now();
  const cached = stationMetaCache.get(stationId);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const station = await prisma.station.findUnique({
    where: { id: stationId },
    select: {
      id: true,
      atmosphericPressureBar: true,
      defaultGasProfileId: true,
      motherStation: {
        select: { defaultGasProfileId: true },
      },
    },
  });

  const value: StationThermoMeta | null = station
    ? {
        id: station.id,
        atmosphericPressureBar: station.atmosphericPressureBar,
        defaultGasProfileId: station.defaultGasProfileId,
        motherGasProfileId: station.motherStation?.defaultGasProfileId ?? null,
      }
    : null;

  stationMetaCache.set(stationId, {
    value,
    expiresAt: now + METADATA_CACHE_TTL_MS,
  });
  return value;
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
