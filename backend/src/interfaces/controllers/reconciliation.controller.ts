import type { Request, Response } from 'express';
import { z } from 'zod';
import { SaveReconciliationRecordUseCase } from '../../application/use-cases/SaveReconciliationRecord';
import { SaveRackReconciliationUseCase } from '../../application/use-cases/SaveRackReconciliation';
import { UpdateSaleVolumeUseCase } from '../../application/use-cases/UpdateSaleVolume';
import { GenerateReconciliationReport } from '../../application/use-cases/GenerateReconciliationReport';
import { PrismaReconciliationRepository } from '../../infrastructure/database/PrismaReconciliationRepository';
import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { getParamId, handleControllerError, parseBoundedLimit } from './helpers';

const reconciliationSchema = z.object({
  recordType: z.string().optional(),
  operationType: z.enum(['CARGUE', 'DESCARGUE']).optional(),
  gasProfileId: z.string().optional(),
  moduleIdentifier: z.string().optional().nullable(),
  positionNumber: z.number().optional().nullable(),
  moduleCapacityLiters: z.number().positive(),
  initialPressureBar: z.number().nonnegative(),
  initialTempK: z.number().positive(),
  finalPressureBar: z.number().nonnegative(),
  finalTempK: z.number().positive(),
  calculatedMassKg: z.number().nonnegative(),
  calculatedVolumeSm3: z.number().nonnegative(),
});

const rackSaveSchema = z.object({
  parent: reconciliationSchema,
  positions: z.array(reconciliationSchema).min(1),
});

export class ReconciliationController {
  private readonly repository = new PrismaReconciliationRepository();
  private readonly saveUseCase = new SaveReconciliationRecordUseCase(this.repository);
  private readonly saveRackUseCase = new SaveRackReconciliationUseCase(this.repository);
  private readonly updateSaleUseCase = new UpdateSaleVolumeUseCase(this.repository);
  private readonly generateReportUseCase = new GenerateReconciliationReport(this.repository);

  public saveRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = reconciliationSchema.parse(req.body);
      const savedRecord = await this.saveUseCase.execute(validatedData);
      res.status(201).json({ success: true, data: savedRecord });
    } catch (error) {
      handleControllerError(res, error, 'Error interno guardando la conciliación');
    }
  };

  public saveRackRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const validatedData = rackSaveSchema.parse(req.body);
      const savedRecord = await this.saveRackUseCase.execute(validatedData);
      res.status(201).json({ success: true, data: savedRecord });
    } catch (error) {
      handleControllerError(res, error, 'Error interno guardando la carga de rack');
    }
  };

  public getHistory = async (req: Request, res: Response): Promise<void> => {
    try {
      const limit = parseBoundedLimit(req.query.limit, 100, 300);
      const summary = req.query.summary === 'true';
      const records = await this.repository.findAll({ limit, summary });
      res.status(200).json({ success: true, data: records });
    } catch (error) {
      handleControllerError(res, error, 'Error obteniendo historial');
    }
  };

  public getRecordById = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID de registro requerido', 400);

      const record = await this.repository.findById(id);
      if (!record) throw new AppHttpError('Registro de conciliación no encontrado', 404);

      res.status(200).json({ success: true, data: record });
    } catch (error) {
      handleControllerError(res, error, 'Error consultando registro de conciliación');
    }
  };

  public updateSale = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = getParamId(req);
      if (!id) throw new AppHttpError('ID de registro requerido', 400);

      const { saleVolumeSm3 } = z
        .object({ saleVolumeSm3: z.number().nonnegative() })
        .parse(req.body);

      const updatedRecord = await this.updateSaleUseCase.execute(id, saleVolumeSm3);
      res.status(200).json({ success: true, data: updatedRecord });
    } catch (error) {
      handleControllerError(res, error, 'Error actualizando venta');
    }
  };

  public exportRecord = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = getParamId(req);
      const { format } = req.query;

      if (!id) throw new AppHttpError('ID de registro requerido', 400);
      if (format !== 'csv' && format !== 'pdf') {
        throw new AppHttpError('Formato inválido. Use csv o pdf.', 400);
      }

      const reportData = await this.generateReportUseCase.execute(id, format);

      if (format === 'pdf') {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="report.pdf"');
      } else {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="report.csv"');
      }
      res.status(200).send(reportData);
    } catch (error) {
      handleControllerError(res, error, 'Error interno exportando registro');
    }
  };
}
