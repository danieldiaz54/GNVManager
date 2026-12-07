import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  AuthenticatedRequest,
  isAdminOrSuperRole,
  isAdminRole,
} from '../../infrastructure/webserver/middlewares/auth.middleware';
import { CalculateThermodynamicTransferUseCase } from '../../application/use-cases/CalculateThermodynamicTransfer';
import {
  DivergenceException,
  PressureExceededException,
  STANDARD_PRESSURE_BAR,
} from '../../domain/entities/Thermodynamics';
import { prisma, resolveGasComposition } from './helpers';

// Capa 3: Interface Adapters (Controllers)
// Valida entradas del mundo exterior (HTTP/JSON) y las traduce para la Capa de Aplicación.

const aforoInstantSchema = z.object({
  stationId: z.string().optional().nullable(),
  gasProfileId: z.string().optional().nullable(),
  temperatureC: z.number().min(-20).max(80),
  atmosphericPressureBar: z.number().positive().max(1.5).optional(),
  snapshotType: z.enum(['MIDNIGHT_CUTOFF', 'ADHOC']).optional().default('ADHOC'),
  saveSnapshot: z.boolean().optional().default(false),
  notes: z.string().optional().nullable(),
  banks: z
    .array(
      z.object({
        bankId: z.string().optional().nullable(),
        label: z.string().trim().min(1),
        pressureBar: z.number().nonnegative().max(260),
        totalCapacityLiters: z.number().positive(),
      })
    )
    .min(1),
});

const thermodynamicInputSchema = z.object({
  operationType: z.enum(['CARGUE', 'DESCARGUE']).optional(),
  gasProfileId: z.string().optional(),
  initial: z.object({
    pressureBar: z.number().nonnegative(),
    temperatureK: z.number().positive(),
  }),
  final: z.object({
    pressureBar: z.number().nonnegative(),
    temperatureK: z.number().positive(),
  }),
  volumeLiters: z.number().positive(),
});

const batchThermodynamicInputSchema = z.object({
  items: z.array(
    z.object({
      id: z.union([z.number(), z.string()]),
      operationType: z.enum(['CARGUE', 'DESCARGUE']).optional(),
      gasProfileId: z.string().optional(),
      initial: z.object({
        pressureBar: z.number().nonnegative(),
        temperatureK: z.number().positive(),
      }),
      final: z.object({
        pressureBar: z.number().nonnegative(),
        temperatureK: z.number().positive(),
      }),
      volumeLiters: z.number().positive(),
    })
  ).min(1).max(50),
});

// Usa helpers compartidos de prisma y resolveGasComposition

export class ThermodynamicController {
  private calculateUseCase: CalculateThermodynamicTransferUseCase;

  constructor() {
    this.calculateUseCase = new CalculateThermodynamicTransferUseCase();
  }

  private async getGasComposition(gasProfileId?: string) {
    if (!gasProfileId) return undefined;
    try {
      const profile = await prisma.gasProfile.findUnique({ where: { id: gasProfileId } });
      if (profile) {
        return {
          molarMass: profile.molarMass,
          criticalPressure: profile.criticalPressure,
          criticalTemperature: profile.criticalTemperature,
          standardZFactor: profile.compressibilityFactor ?? undefined
        };
      }
    } catch (e) {
      console.warn('Could not fetch gas profile, falling back to default:', e);
    }
    return undefined;
  }

  public calculateTransfer = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = thermodynamicInputSchema.parse(req.body);
      const composition = await this.getGasComposition(validatedData.gasProfileId);

      const result = this.calculateUseCase.execute(
        validatedData.initial,
        validatedData.final,
        validatedData.volumeLiters,
        composition
      );

      const deltaP = Math.abs(validatedData.final.pressureBar - validatedData.initial.pressureBar);
      const aforo = this.calculateUseCase.certifyAforo(
        result.stabilizedPressureBar,
        result.volumeTransferredSm3,
        deltaP
      );

      res.status(200).json({
        success: true,
        data: {
          ...result,
          aforoCertification: aforo
        }
      });
      
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, error: 'Datos de entrada inválidos', details: error.issues });
        return;
      }
      if (error instanceof DivergenceException || error instanceof PressureExceededException) {
        res.status(422).json({ success: false, error: error.message });
        return;
      }
      console.error(error);
      res.status(500).json({ success: false, error: 'Error interno calculando termodinámica' });
    }
  };

  public calculateBatch = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = batchThermodynamicInputSchema.parse(req.body);

      // Pre-cargar perfiles únicos solicitados para eficiencia
      const uniqueProfileIds = Array.from(new Set(validatedData.items.map(i => i.gasProfileId).filter(Boolean))) as string[];
      const profileMap = new Map<string, any>();
      if (uniqueProfileIds.length > 0) {
        const profiles = await prisma.gasProfile.findMany({ where: { id: { in: uniqueProfileIds } } });
        for (const p of profiles) {
          profileMap.set(p.id, {
            molarMass: p.molarMass,
            criticalPressure: p.criticalPressure,
            criticalTemperature: p.criticalTemperature,
            standardZFactor: p.compressibilityFactor ?? undefined
          });
        }
      }

      const results = validatedData.items.map(item => {
        const composition = item.gasProfileId ? profileMap.get(item.gasProfileId) : undefined;
        const res = this.calculateUseCase.execute(
          item.initial,
          item.final,
          item.volumeLiters,
          composition
        );
        const deltaP = Math.abs(item.final.pressureBar - item.initial.pressureBar);
        const aforo = this.calculateUseCase.certifyAforo(
          res.stabilizedPressureBar,
          res.volumeTransferredSm3,
          deltaP
        );

        return {
          id: item.id,
          result: {
            ...res,
            aforoCertification: aforo
          }
        };
      });

      res.status(200).json({
        success: true,
        data: results
      });
      
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, error: 'Datos de entrada por lote inválidos', details: error.issues });
        return;
      }
      if (error instanceof DivergenceException || error instanceof PressureExceededException) {
        res.status(422).json({ success: false, error: error.message });
        return;
      }
      console.error(error);
      res.status(500).json({ success: false, error: 'Error interno calculando lote termodinámico' });
    }
  };

  public calculateInstantAforo = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const payload = aforoInstantSchema.parse(req.body);
      const canViewAllStations = isAdminOrSuperRole(req.user?.role);

      if (isAdminRole(req.user?.role) && payload.saveSnapshot) {
        res.status(403).json({
          success: false,
          error: 'Los administradores operan en modo solo consulta y no pueden guardar cortes de aforo.',
        });
        return;
      }

      if (!canViewAllStations) {
        if (!req.user?.stationId) {
          res.status(403).json({ success: false, error: 'Tu usuario no tiene una estación asignada.' });
          return;
        }
        if (payload.stationId && payload.stationId !== req.user.stationId) {
          res.status(403).json({ success: false, error: 'Solo puedes calcular o guardar aforo de tu propia estación.' });
          return;
        }
      }

      const effectiveStationId = !canViewAllStations
        ? req.user?.stationId ?? null
        : payload.stationId ?? null;
      const station = effectiveStationId
        ? await prisma.station.findUnique({
            where: { id: effectiveStationId },
            include: { motherStation: { select: { defaultGasProfileId: true } } },
          })
        : null;

      const gasProfileId =
        payload.gasProfileId ??
        station?.motherStation?.defaultGasProfileId ??
        station?.defaultGasProfileId ??
        null;
      const composition = await resolveGasComposition(gasProfileId);
      const atmosphericPressureBar =
        payload.atmosphericPressureBar ??
        station?.atmosphericPressureBar ??
        STANDARD_PRESSURE_BAR;

      let totalVolumeSm3 = 0;
      let totalMassKg = 0;
      let maxCapacitySm3At250Bar = 0;

      const bankResults = payload.banks.map((b) => {
        const inv = this.calculateUseCase.calculateInstantInventory(
          b.pressureBar,
          payload.temperatureC,
          b.totalCapacityLiters,
          atmosphericPressureBar,
          composition
        );
        const maxAt250 = this.calculateUseCase.calculateInstantInventory(
          250,
          payload.temperatureC,
          b.totalCapacityLiters,
          atmosphericPressureBar,
          composition
        );

        totalVolumeSm3 += inv.volumeSm3;
        totalMassKg += inv.massKg;
        maxCapacitySm3At250Bar += maxAt250.volumeSm3;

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
      const roundedMaxCapacity = Number(maxCapacitySm3At250Bar.toFixed(2));

      let savedSnapshot = null;
      if (payload.saveSnapshot && effectiveStationId && station) {
        savedSnapshot = await prisma.stationInventorySnapshot.create({
          data: {
            stationId: effectiveStationId,
            snapshotType: payload.snapshotType,
            temperatureC: payload.temperatureC,
            gasProfileId,
            totalVolumeSm3: roundedTotalVolume,
            totalMassKg: roundedTotalMass,
            notes: payload.notes ?? null,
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

      res.status(payload.saveSnapshot ? 201 : 200).json({
        success: true,
        data: {
          atmosphericPressureBar,
          temperatureC: payload.temperatureC,
          totalVolumeSm3: roundedTotalVolume,
          totalMassKg: roundedTotalMass,
          maxCapacitySm3At250Bar: roundedMaxCapacity,
          occupancyPercent:
            roundedMaxCapacity > 0
              ? Number(((roundedTotalVolume / roundedMaxCapacity) * 100).toFixed(1))
              : 0,
          banks: bankResults,
          snapshot: savedSnapshot,
        },
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, error: 'Datos de aforo inválidos', details: error.issues });
        return;
      }
      if (error instanceof DivergenceException || error instanceof PressureExceededException) {
        res.status(422).json({ success: false, error: error.message });
        return;
      }
      console.error(error);
      res.status(500).json({ success: false, error: 'Error calculando aforo instantáneo' });
    }
  };
}
