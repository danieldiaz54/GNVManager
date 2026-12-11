import {
  IReconciliationRepository,
  ReconciliationRecordEntity,
} from '../../domain/repositories/IReconciliationRepository';
import { InvalidReconciliationDataError } from '../../domain/exceptions/InvalidReconciliationDataError';
import { RecordNotFoundError } from '../../domain/exceptions/RecordNotFoundError';

export class UpdateSaleVolumeUseCase {
  constructor(private readonly repository: IReconciliationRepository) {}

  public async execute(id: string, saleVolumeSm3: number): Promise<ReconciliationRecordEntity> {
    if (saleVolumeSm3 < 0) {
      throw new InvalidReconciliationDataError('El volumen de venta no puede ser negativo.');
    }

    const exists = this.repository.exists
      ? await this.repository.exists(id)
      : Boolean(await this.repository.findById(id));

    if (!exists) {
      throw new RecordNotFoundError(`Registro con ID ${id} no encontrado.`);
    }

    return await this.repository.updateSaleVolume(id, saleVolumeSm3);
  }
}
