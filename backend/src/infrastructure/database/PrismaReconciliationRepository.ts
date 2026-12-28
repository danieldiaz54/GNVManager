import { prisma } from './prismaClient';
import type {
  IReconciliationRepository,
  ReconciliationListOptions,
  ReconciliationRecordEntity,
  SaveRackDTO,
} from '../../domain/repositories/IReconciliationRepository';

export class PrismaReconciliationRepository implements IReconciliationRepository {
  async save(record: ReconciliationRecordEntity): Promise<ReconciliationRecordEntity> {
    const saved = await prisma.reconciliationRecord.create({
      data: {
        recordType: record.recordType || 'INDIVIDUAL',
        moduleIdentifier: record.moduleIdentifier ?? null,
        positionNumber: record.positionNumber ?? null,
        parentId: record.parentId ?? null,
        operationType: record.operationType || 'DESCARGUE',
        moduleCapacityLiters: record.moduleCapacityLiters,
        initialPressureBar: record.initialPressureBar,
        initialTempK: record.initialTempK,
        finalPressureBar: record.finalPressureBar,
        finalTempK: record.finalTempK,
        calculatedMassKg: record.calculatedMassKg,
        calculatedVolumeSm3: record.calculatedVolumeSm3,
      },
    });

    return { ...(saved as ReconciliationRecordEntity), events: [] };
  }

  /**
   * Creación atómica padre + hijos en 1 sola operación nested create (elimina N+1 writes en bucle).
   */
  async saveRack(dto: SaveRackDTO): Promise<ReconciliationRecordEntity> {
    const moduleIdentifier = dto.parent.moduleIdentifier || 'RACK-11P';
    const created = await prisma.reconciliationRecord.create({
      data: {
        recordType: dto.parent.recordType || 'RACK_PARENT',
        moduleIdentifier,
        operationType: dto.parent.operationType || 'DESCARGUE',
        moduleCapacityLiters: dto.parent.moduleCapacityLiters,
        initialPressureBar: dto.parent.initialPressureBar,
        initialTempK: dto.parent.initialTempK,
        finalPressureBar: dto.parent.finalPressureBar,
        finalTempK: dto.parent.finalTempK,
        calculatedMassKg: dto.parent.calculatedMassKg,
        calculatedVolumeSm3: dto.parent.calculatedVolumeSm3,
        children: {
          create: dto.positions.map((pos) => ({
            recordType: 'RACK_CHILD',
            moduleIdentifier,
            positionNumber: pos.positionNumber ?? null,
            operationType: pos.operationType || 'DESCARGUE',
            moduleCapacityLiters: pos.moduleCapacityLiters,
            initialPressureBar: pos.initialPressureBar,
            initialTempK: pos.initialTempK,
            finalPressureBar: pos.finalPressureBar,
            finalTempK: pos.finalTempK,
            calculatedMassKg: pos.calculatedMassKg,
            calculatedVolumeSm3: pos.calculatedVolumeSm3,
          })),
        },
      },
      include: {
        children: { orderBy: { positionNumber: 'asc' } },
      },
    });

    return { ...(created as ReconciliationRecordEntity), events: [] };
  }

  async saveManifold(dto: SaveRackDTO): Promise<ReconciliationRecordEntity> {
    return this.saveRack(dto);
  }

  async exists(id: string): Promise<boolean> {
    const row = await prisma.reconciliationRecord.findUnique({
      where: { id },
      select: { id: true },
    });
    return Boolean(row);
  }

  async findById(id: string): Promise<ReconciliationRecordEntity | null> {
    const record = await prisma.reconciliationRecord.findUnique({
      where: { id },
      include: {
        children: { orderBy: { positionNumber: 'asc' } },
        events: { orderBy: { createdAt: 'desc' } },
      },
    });
    return record ? (record as ReconciliationRecordEntity) : null;
  }

  async findAll(options?: ReconciliationListOptions): Promise<ReconciliationRecordEntity[]> {
    const take = Math.min(Math.max(options?.limit ?? 100, 1), 300);

    if (options?.summary) {
      const records = await prisma.reconciliationRecord.findMany({
        where: { parentId: null },
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          events: { orderBy: { createdAt: 'desc' } },
          _count: { select: { children: true } },
        },
      });
      return records as unknown as ReconciliationRecordEntity[];
    }

    const records = await prisma.reconciliationRecord.findMany({
      where: { parentId: null },
      take,
      include: {
        children: { orderBy: { positionNumber: 'asc' } },
        events: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return records as ReconciliationRecordEntity[];
  }

  async updateSaleVolume(id: string, saleVolumeSm3: number): Promise<ReconciliationRecordEntity> {
    await prisma.reconciliationEvent.create({
      data: {
        recordId: id,
        eventType: 'SALE_DISPENSED',
        saleVolumeSm3,
      },
    });

    const updated = await prisma.reconciliationRecord.findUnique({
      where: { id },
      include: {
        children: { orderBy: { positionNumber: 'asc' } },
        events: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (!updated) {
      throw new Error(`Record with ID ${id} not found after adding event`);
    }

    return updated as unknown as ReconciliationRecordEntity;
  }
}
