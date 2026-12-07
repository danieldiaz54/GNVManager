import { prisma } from '../../infrastructure/database/prismaClient';
import { TtlCache } from '../../infrastructure/cache/TtlCache';
import {
  GasComposition,
  STANDARD_GAS_COMPOSITION,
} from '../../domain/entities/Thermodynamics';

const METADATA_TTL_MS = 60 * 1000; // <= 60s para consistencia en réplicas horizontales

export interface StationThermoMeta {
  id: string;
  atmosphericPressureBar: number;
  defaultGasProfileId: string | null;
  motherGasProfileId: string | null;
}

const gasCompositionCache = new TtlCache<string, GasComposition>({
  ttlMs: METADATA_TTL_MS,
  maxEntries: 200,
});

const stationMetaCache = new TtlCache<string, StationThermoMeta>({
  ttlMs: METADATA_TTL_MS,
  maxEntries: 500,
});

/**
 * Servicio centralizado y cacheado para resolver composición de gas y metadatos termodinámicos
 * de estaciones con TTL <= 60s e invalidación selectiva por ID.
 */
export const thermodynamicMetadataService = {
  invalidateGasProfile(gasProfileId?: string): void {
    if (gasProfileId) {
      gasCompositionCache.delete(gasProfileId);
    } else {
      gasCompositionCache.clear();
    }
  },

  invalidateStationMeta(stationIds?: string | string[]): void {
    if (!stationIds) {
      stationMetaCache.clear();
      return;
    }
    if (Array.isArray(stationIds)) {
      stationMetaCache.deleteMany(stationIds);
    } else {
      stationMetaCache.delete(stationIds);
    }
  },

  async resolveGasComposition(gasProfileId?: string | null): Promise<GasComposition> {
    if (!gasProfileId) return STANDARD_GAS_COMPOSITION;

    const cached = gasCompositionCache.get(gasProfileId);
    if (cached) return cached;

    try {
      const profile = await prisma.gasProfile.findUnique({
        where: { id: gasProfileId },
        select: {
          molarMass: true,
          criticalPressure: true,
          criticalTemperature: true,
          compressibilityFactor: true,
        },
      });
      if (profile) {
        const composition: GasComposition = {
          molarMass: profile.molarMass,
          criticalPressure: profile.criticalPressure,
          criticalTemperature: profile.criticalTemperature,
          standardZFactor: profile.compressibilityFactor ?? undefined,
        };
        gasCompositionCache.set(gasProfileId, composition);
        return composition;
      }
    } catch (err) {
      console.warn('No se pudo cargar la fuente de gas, usando estándar:', err);
    }
    return STANDARD_GAS_COMPOSITION;
  },

  async resolveGasCompositionsBatch(
    gasProfileIds: Array<string | null | undefined>
  ): Promise<Map<string, GasComposition>> {
    const result = new Map<string, GasComposition>();
    const missingIds: string[] = [];

    for (const id of new Set(gasProfileIds.filter((v): v is string => Boolean(v)))) {
      const cached = gasCompositionCache.get(id);
      if (cached) {
        result.set(id, cached);
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length > 0) {
      const profiles = await prisma.gasProfile.findMany({
        where: { id: { in: missingIds } },
        select: {
          id: true,
          molarMass: true,
          criticalPressure: true,
          criticalTemperature: true,
          compressibilityFactor: true,
        },
      });
      for (const p of profiles) {
        const composition: GasComposition = {
          molarMass: p.molarMass,
          criticalPressure: p.criticalPressure,
          criticalTemperature: p.criticalTemperature,
          standardZFactor: p.compressibilityFactor ?? undefined,
        };
        gasCompositionCache.set(p.id, composition);
        result.set(p.id, composition);
      }
    }

    return result;
  },

  async getStationThermodynamicMeta(stationId?: string | null): Promise<StationThermoMeta | null> {
    if (!stationId) return null;

    const cached = stationMetaCache.get(stationId);
    if (cached) return cached;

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

    // No cachear `null` para evitar llenado malicioso de caché con IDs inexistentes
    if (!station) return null;

    const value: StationThermoMeta = {
      id: station.id,
      atmosphericPressureBar: station.atmosphericPressureBar,
      defaultGasProfileId: station.defaultGasProfileId,
      motherGasProfileId: station.motherStation?.defaultGasProfileId ?? null,
    };
    stationMetaCache.set(stationId, value);
    return value;
  },

  resolveEffectiveGasProfileId(
    explicitGasProfileId?: string | null,
    stationMeta?: StationThermoMeta | null,
    fallbackGasProfileId?: string | null
  ): string | null {
    return (
      explicitGasProfileId ??
      stationMeta?.motherGasProfileId ??
      stationMeta?.defaultGasProfileId ??
      fallbackGasProfileId ??
      null
    );
  },
};
