import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../infrastructure/webserver/middlewares/auth.middleware';
import { CalculateThermodynamicTransferUseCase } from '../../application/use-cases/CalculateThermodynamicTransfer';
import { accessPolicyService } from '../../application/services/AccessPolicyService';
import { aforoService } from '../../application/services/AforoService';
import { thermodynamicMetadataService } from '../../application/services/ThermodynamicMetadataService';
import { handleControllerError } from './helpers';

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
  items: z
    .array(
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
    )
    .min(1)
    .max(50),
});

export class ThermodynamicController {
  private readonly calculateUseCase = new CalculateThermodynamicTransferUseCase();

  private computeTransferWithAforo(
    initial: { pressureBar: number; temperatureK: number },
    final: { pressureBar: number; temperatureK: number },
    volumeLiters: number,
    composition?: Awaited<ReturnType<typeof thermodynamicMetadataService.resolveGasComposition>>
  ) {
    const result = this.calculateUseCase.execute(initial, final, volumeLiters, composition);
    const deltaP = Math.abs(final.pressureBar - initial.pressureBar);
    const aforo = this.calculateUseCase.certifyAforo(
      result.stabilizedPressureBar,
      result.volumeTransferredSm3,
      deltaP
    );
    return { ...result, aforoCertification: aforo };
  }

  public calculateTransfer = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = thermodynamicInputSchema.parse(req.body);
      const composition = await thermodynamicMetadataService.resolveGasComposition(
        validatedData.gasProfileId
      );

      const data = this.computeTransferWithAforo(
        validatedData.initial,
        validatedData.final,
        validatedData.volumeLiters,
        composition
      );

      res.status(200).json({ success: true, data });
    } catch (error) {
      handleControllerError(res, error, 'Error interno calculando termodinámica');
    }
  };

  public calculateBatch = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = batchThermodynamicInputSchema.parse(req.body);
      const profileMap = await thermodynamicMetadataService.resolveGasCompositionsBatch(
        validatedData.items.map((i) => i.gasProfileId)
      );

      const results = validatedData.items.map((item) => {
        const composition = item.gasProfileId ? profileMap.get(item.gasProfileId) : undefined;
        return {
          id: item.id,
          result: this.computeTransferWithAforo(
            item.initial,
            item.final,
            item.volumeLiters,
            composition
          ),
        };
      });

      res.status(200).json({ success: true, data: results });
    } catch (error) {
      handleControllerError(res, error, 'Error interno calculando lote termodinámico');
    }
  };

  public calculateInstantAforo = async (
    req: AuthenticatedRequest,
    res: Response
  ): Promise<void> => {
    try {
      const payload = aforoInstantSchema.parse(req.body);
      const effectiveStationId = accessPolicyService.resolveAforoStationId(
        req.user,
        payload.stationId,
        payload.saveSnapshot
      );

      const data = await aforoService.calculateInstantAforo({
        stationId: effectiveStationId,
        gasProfileId: payload.gasProfileId,
        temperatureC: payload.temperatureC,
        atmosphericPressureBar: payload.atmosphericPressureBar,
        snapshotType: payload.snapshotType,
        saveSnapshot: payload.saveSnapshot,
        notes: payload.notes,
        banks: payload.banks,
      });

      res.status(payload.saveSnapshot ? 201 : 200).json({ success: true, data });
    } catch (error) {
      handleControllerError(res, error, 'Error calculando aforo instantáneo');
    }
  };
}
