import { prisma } from '../../infrastructure/database/prismaClient';
import { STANDARD_PRESSURE_BAR } from '../../domain/entities/Thermodynamics';
import { CalculateThermodynamicTransferUseCase } from '../use-cases/CalculateThermodynamicTransfer';
import { thermodynamicMetadataService } from './ThermodynamicMetadataService';

const sharedThermo = new CalculateThermodynamicTransferUseCase();

export interface AforoBankCalculationInput {
  bankId?: string | null;
  label: string;
  pressureBar: number;
  totalCapacityLiters: number;
}

export interface CalculateInstantAforoInput {
  stationId: string | null;
  gasProfileId?: string | null;
  temperatureC: number;
  atmosphericPressureBar?: number;
  snapshotType: 'MIDNIGHT_CUTOFF' | 'ADHOC';
  saveSnapshot: boolean;
  notes?: string | null;
  banks: AforoBankCalculationInput[];
}

/**
 * Servicio desacoplado de Cálculo de Aforo ("La Vara de Aforo").
 * Optimizado con factor de referencia a 250 bar en O(1) y zStd precalculado una sola vez,
 * listo para reutilizarse tanto en la calculadora en vivo como en cierres diarios de Fase 2.
 */
export const aforoService = {
  async calculateInstantAforo(input: CalculateInstantAforoInput) {
    const station = await thermodynamicMetadataService.getStationThermodynamicMeta(input.stationId);

    const gasProfileId = thermodynamicMetadataService.resolveEffectiveGasProfileId(
      input.gasProfileId,
      station
    );
    const composition = await thermodynamicMetadataService.resolveGasComposition(gasProfileId);
    const atmosphericPressureBar =
      input.atmosphericPressureBar ?? station?.atmosphericPressureBar ?? STANDARD_PRESSURE_BAR;

    const zStd = sharedThermo.resolveStandardZ(composition);
    // O(1): resuelve Newton-Raphson a 250 bar UNA sola vez para toda la estación
    const sm3PerLiterAt250 = sharedThermo.calculateVolumeFactorSm3PerLiter(
      250,
      input.temperatureC,
      atmosphericPressureBar,
      composition,
      zStd
    );

    let totalVolumeSm3 = 0;
    let totalMassKg = 0;
    let totalWaterLiters = 0;

    const bankResults = input.banks.map((b) => {
      const inv = sharedThermo.calculateInstantInventory(
        b.pressureBar,
        input.temperatureC,
        b.totalCapacityLiters,
        atmosphericPressureBar,
        composition,
        zStd
      );

      totalVolumeSm3 += inv.volumeSm3;
      totalMassKg += inv.massKg;
      totalWaterLiters += b.totalCapacityLiters;

      return {
        bankId: b.bankId ?? null,
        label: b.label,
        pressureBar: b.pressureBar,
        totalCapacityLiters: b.totalCapacityLiters,
        ...inv,
      };
    });

    const roundedTotalVolume = Number(totalVolumeSm3.toFixed(2));
    const roundedTotalMass = Number(totalMassKg.toFixed(2));
    const roundedMaxCapacity = Number((sm3PerLiterAt250 * totalWaterLiters).toFixed(2));

    let savedSnapshot = null;
    if (input.saveSnapshot && input.stationId && station) {
      savedSnapshot = await prisma.stationInventorySnapshot.create({
        data: {
          stationId: input.stationId,
          snapshotType: input.snapshotType,
          temperatureC: input.temperatureC,
          gasProfileId,
          totalVolumeSm3: roundedTotalVolume,
          totalMassKg: roundedTotalMass,
          notes: input.notes ?? null,
          bankReadings: {
            create: bankResults.map((b) => ({
              bankId: b.bankId,
              bankLabel: b.label,
              pressureBar: b.pressureBar,
              volumeSm3: b.volumeSm3,
              massKg: b.massKg,
            })),
          },
        },
        include: { bankReadings: true },
      });
    }

    return {
      atmosphericPressureBar,
      temperatureC: input.temperatureC,
      totalVolumeSm3: roundedTotalVolume,
      totalMassKg: roundedTotalMass,
      maxCapacitySm3At250Bar: roundedMaxCapacity,
      occupancyPercent:
        roundedMaxCapacity > 0
          ? Number(((roundedTotalVolume / roundedMaxCapacity) * 100).toFixed(1))
          : 0,
      banks: bankResults,
      snapshot: savedSnapshot,
    };
  },
};
