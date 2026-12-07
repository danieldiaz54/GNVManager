import { prisma } from '../../infrastructure/database/prismaClient';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { STANDARD_PRESSURE_BAR } from '../../domain/entities/Thermodynamics';
import { CalculateThermodynamicTransferUseCase } from '../use-cases/CalculateThermodynamicTransfer';
import { accessPolicyService, PolicyActor } from './AccessPolicyService';
import { thermodynamicMetadataService } from './ThermodynamicMetadataService';

const sharedThermo = new CalculateThermodynamicTransferUseCase();

export interface LoadingEventDTO {
  eventType: 'CARGUE_INICIAL' | 'REQUINTE';
  eventDate: Date;
  initialPressureBar: number;
  finalPressureBar: number;
  initialTempC: number;
  finalTempC: number;
  towerMeterInitial?: number | null;
  towerMeterFinal?: number | null;
  towerMeterVolumeSm3?: number | null;
  cvMeterInitial?: number | null;
  cvMeterFinal?: number | null;
  cvMeterVolumeSm3?: number | null;
  notes?: string | null;
}

export interface UnloadingStopDTO {
  stationId: string;
  isFinalStop: boolean;
  arrivalTime: Date;
  departureTime: Date | null;
  uatTempC: number;
  ambientTempC?: number | null;
  massMeterKg?: number | null;
  administratorName?: string | null;
  observations?: string | null;
  cylinders: Array<{
    cylinderNumber: number;
    initialPressureBar: number;
    finalPressureBar: number;
  }>;
  banks: Array<{
    bankId?: string | null;
    bankLabel: string;
    totalCapacityLiters: number;
    initialPressureBar: number;
    finalPressureBar: number;
  }>;
}

export function resolveMeteredVolume(ev: LoadingEventDTO): number {
  if (typeof ev.towerMeterVolumeSm3 === 'number' && ev.towerMeterVolumeSm3 > 0) {
    return ev.towerMeterVolumeSm3;
  }
  if (
    typeof ev.towerMeterFinal === 'number' &&
    typeof ev.towerMeterInitial === 'number' &&
    ev.towerMeterFinal >= ev.towerMeterInitial
  ) {
    return Number((ev.towerMeterFinal - ev.towerMeterInitial).toFixed(2));
  }
  if (typeof ev.cvMeterVolumeSm3 === 'number' && ev.cvMeterVolumeSm3 > 0) {
    return ev.cvMeterVolumeSm3;
  }
  if (
    typeof ev.cvMeterFinal === 'number' &&
    typeof ev.cvMeterInitial === 'number' &&
    ev.cvMeterFinal >= ev.cvMeterInitial
  ) {
    return Number((ev.cvMeterFinal - ev.cvMeterInitial).toFixed(2));
  }
  return 0;
}

/**
 * Servicio desacoplado de Viajes UAT, Cargues/Requintes, Descargues y Balance Consolidado.
 * Elimina bucles redundantes (cargue uniforme en O(1), colchón residual sin recalcular Newton-Raphson),
 * reduce consultas en preview a 1 query estrecha + metadatos cacheados, y usa incrementos atómicos en BD.
 */
export const tripService = {
  /**
   * Calcula un evento de cargue/requinte en O(1) (2 resoluciones Z en lugar de 2*N cilindros idénticos).
   */
  async buildLoadingEventRecord(
    ev: LoadingEventDTO,
    trailerTotalCapacityLiters: number,
    atmosphericPressureBar: number,
    gasProfileId: string | null
  ) {
    const gasComposition = await thermodynamicMetadataService.resolveGasComposition(gasProfileId);
    const uniform = sharedThermo.calculateUniformTransfer(
      ev.initialPressureBar,
      ev.finalPressureBar,
      ev.initialTempC,
      ev.finalTempC,
      trailerTotalCapacityLiters,
      'CARGUE',
      atmosphericPressureBar,
      gasComposition
    );

    const meteredSm3 = resolveMeteredVolume(ev);
    const towerDelta =
      typeof ev.towerMeterFinal === 'number' && typeof ev.towerMeterInitial === 'number'
        ? Number(Math.max(0, ev.towerMeterFinal - ev.towerMeterInitial).toFixed(2))
        : ev.towerMeterVolumeSm3 ?? null;
    const cvDelta =
      typeof ev.cvMeterFinal === 'number' && typeof ev.cvMeterInitial === 'number'
        ? Number(Math.max(0, ev.cvMeterFinal - ev.cvMeterInitial).toFixed(2))
        : ev.cvMeterVolumeSm3 ?? null;

    return {
      meteredSm3,
      calculatedVolumeSm3: uniform.volumeSm3,
      calculatedMassKg: uniform.massKg,
      recordData: {
        eventType: ev.eventType,
        eventDate: ev.eventDate,
        initialPressureBar: ev.initialPressureBar,
        finalPressureBar: ev.finalPressureBar,
        initialTempC: ev.initialTempC,
        finalTempC: ev.finalTempC,
        towerMeterInitial: ev.towerMeterInitial ?? null,
        towerMeterFinal: ev.towerMeterFinal ?? null,
        towerMeterVolumeSm3: towerDelta,
        cvMeterInitial: ev.cvMeterInitial ?? null,
        cvMeterFinal: ev.cvMeterFinal ?? null,
        cvMeterVolumeSm3: cvDelta,
        calculatedVolumeSm3: uniform.volumeSm3,
        calculatedMassKg: uniform.massKg,
        notes: ev.notes ?? null,
      },
    };
  },

  /**
   * Cálculo ligero de preview/commit de parada de descargue:
   * - 1 consulta estrecha de `uatTrip` (sin `loadingEvents` ni `unloadingStops`) + caché de estación.
   * - Retorna `residualHeelSm3` directo de `uatBatch.totalFinalVolumeSm3` (0 Newton-Raphson extra).
   */
  async computeUnloadingCalculations(
    tripId: string,
    payload: UnloadingStopDTO,
    actor: PolicyActor | undefined
  ) {
    const effectiveStationId = accessPolicyService.assertCanOperateUnloading(
      actor,
      payload.stationId
    );

    const [trip, stationMeta] = await Promise.all([
      prisma.uatTrip.findUnique({
        where: { id: tripId },
        select: {
          id: true,
          status: true,
          gasProfileId: true,
          originStation: { select: { defaultGasProfileId: true } },
          trailer: { select: { cylinderCapacityLiters: true } },
        },
      }),
      thermodynamicMetadataService.getStationThermodynamicMeta(effectiveStationId),
    ]);

    if (!trip) throw new AppHttpError('Viaje no encontrado', 404);
    if (trip.status === 'CERRADO') {
      throw new AppHttpError('No se pueden registrar descargues sobre un viaje cerrado.', 400);
    }
    if (!stationMeta) throw new AppHttpError('Estación destino no encontrada', 404);

    const gasProfileId = thermodynamicMetadataService.resolveEffectiveGasProfileId(
      trip.gasProfileId,
      stationMeta,
      trip.originStation.defaultGasProfileId
    );
    const gasComposition = await thermodynamicMetadataService.resolveGasComposition(gasProfileId);
    const atm = stationMeta.atmosphericPressureBar ?? STANDARD_PRESSURE_BAR;

    const uatBatch = sharedThermo.calculateCylinderBatchTransfer(
      payload.cylinders.map((c) => ({
        cylinderNumber: c.cylinderNumber,
        initialPressureBarg: c.initialPressureBar,
        finalPressureBarg: c.finalPressureBar,
        volumeLiters: trip.trailer.cylinderCapacityLiters,
      })),
      payload.uatTempC,
      payload.uatTempC,
      'DESCARGUE',
      atm,
      gasComposition
    );

    const bankTemp = payload.ambientTempC ?? payload.uatTempC;
    const bankBatch =
      payload.banks.length > 0
        ? sharedThermo.calculateCylinderBatchTransfer(
            payload.banks.map((b, idx) => ({
              cylinderNumber: idx + 1,
              initialPressureBarg: b.initialPressureBar,
              finalPressureBarg: b.finalPressureBar,
              volumeLiters: b.totalCapacityLiters,
            })),
            bankTemp,
            bankTemp,
            'CARGUE',
            atm,
            gasComposition
          )
        : null;

    const bankResults = payload.banks.map((b, idx) => {
      const item = bankBatch?.items[idx];
      return {
        bankId: b.bankId ?? null,
        bankLabel: b.bankLabel,
        initialPressureBar: b.initialPressureBar,
        finalPressureBar: b.finalPressureBar,
        calculatedVolumeSm3: item?.volumeSm3 ?? 0,
        calculatedMassKg: item?.massKg ?? 0,
      };
    });

    const totalBankVolumeSm3 = bankBatch?.totalVolumeSm3 ?? 0;
    const totalBankMassKg = bankBatch?.totalMassKg ?? 0;

    let massMeterSm3: number | null = null;
    if (typeof payload.massMeterKg === 'number' && payload.massMeterKg > 0) {
      massMeterSm3 = sharedThermo.convertMassToStandardVolume(
        payload.massMeterKg,
        gasComposition
      ).volumeSm3;
    }

    return {
      effectiveStationId,
      uatBatch,
      bankResults,
      totalBankVolumeSm3,
      totalBankMassKg,
      massMeterSm3,
      // Reutiliza el inventario final ya calculado por `calculateCylinderBatchTransfer` (0 cálculos extra)
      residualHeelSm3: uatBatch.totalFinalVolumeSm3,
    };
  },

  computeTripBalance(trip: {
    totalMeteredVolumeSm3: number;
    totalCalculatedLoadedSm3: number;
    totalUnloadedUatSm3: number;
    totalUnloadedBanksSm3: number;
    residualHeelSm3: number;
    originStation: { tolerancePercent: number };
  }) {
    const baseExpectedSm3 =
      trip.totalMeteredVolumeSm3 > 0
        ? trip.totalMeteredVolumeSm3
        : trip.totalCalculatedLoadedSm3;

    const variation = sharedThermo.evaluateVariation(
      baseExpectedSm3,
      trip.totalUnloadedUatSm3,
      trip.originStation.tolerancePercent,
      3.0
    );

    return {
      meteredLoadedSm3: trip.totalMeteredVolumeSm3,
      calculatedLoadedSm3: trip.totalCalculatedLoadedSm3,
      totalUnloadedUatSm3: trip.totalUnloadedUatSm3,
      totalUnloadedBanksSm3: trip.totalUnloadedBanksSm3,
      residualHeelSm3: trip.residualHeelSm3,
      variation,
    };
  },
};
