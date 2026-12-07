import axios from 'axios';
import { API_BASE_URL } from './config';
import { getReconciliationSaleVolume } from '../utils/formatters';

export interface ReconciliationRecord {
  id: string;
  createdAt: string;
  recordType?: string;
  operationType?: 'CARGUE' | 'DESCARGUE';
  gasProfileId?: string;
  moduleIdentifier?: string | null;
  positionNumber?: number | null;
  parentId?: string | null;
  children?: ReconciliationRecord[];
  moduleCapacityLiters: number;
  initialPressureBar: number;
  initialTempK: number;
  finalPressureBar: number;
  finalTempK: number;
  calculatedMassKg: number;
  calculatedVolumeSm3: number;
  events?: ReconciliationEvent[];
  saleVolumeSm3?: number | null;
  _count?: { children: number };
}

export interface ReconciliationEvent {
  id: string;
  recordId: string;
  eventType: string;
  saleVolumeSm3?: number | null;
  createdAt: string;
}

export interface CreateReconciliationDTO {
  recordType?: string;
  operationType?: 'CARGUE' | 'DESCARGUE';
  gasProfileId?: string;
  moduleIdentifier?: string | null;
  positionNumber?: number | null;
  moduleCapacityLiters: number;
  initialPressureBar: number;
  initialTempK: number;
  finalPressureBar: number;
  finalTempK: number;
  calculatedMassKg: number;
  calculatedVolumeSm3: number;
}

export interface SaveRackDTO {
  parent: CreateReconciliationDTO;
  positions: CreateReconciliationDTO[];
}

export class AxiosReconciliationService {
  private baseURL = API_BASE_URL;

  async saveRackRecord(data: SaveRackDTO): Promise<ReconciliationRecord> {
    const response = await axios.post(`${this.baseURL}/reconciliation/rack`, data);
    return response.data.data;
  }

  async getHistory(options?: {
    summary?: boolean;
    limit?: number;
    signal?: AbortSignal;
  }): Promise<ReconciliationRecord[]> {
    const response = await axios.get(`${this.baseURL}/reconciliation`, {
      params: {
        ...(options?.summary ? { summary: true } : {}),
        ...(options?.limit ? { limit: options.limit } : {}),
      },
      signal: options?.signal,
    });
    const records = response.data.data as ReconciliationRecord[];
    return records.map((record) => ({
      ...record,
      saleVolumeSm3: record.saleVolumeSm3 ?? getReconciliationSaleVolume(record) ?? 0,
    }));
  }

  async getRecordById(id: string, signal?: AbortSignal): Promise<ReconciliationRecord> {
    const response = await axios.get(`${this.baseURL}/reconciliation/${id}`, { signal });
    const record = response.data.data as ReconciliationRecord;
    return {
      ...record,
      saleVolumeSm3: record.saleVolumeSm3 ?? getReconciliationSaleVolume(record) ?? 0,
    };
  }

  async updateSaleVolume(id: string, saleVolumeSm3: number): Promise<ReconciliationRecord> {
    const response = await axios.patch(`${this.baseURL}/reconciliation/${id}/sale`, {
      saleVolumeSm3,
    });
    return response.data.data;
  }

  async exportLedgerReport(id: string, format: 'pdf' | 'csv'): Promise<void> {
    const response = await axios.get(`${this.baseURL}/reconciliation/${id}/export`, {
      params: { format },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `reconciliation_ledger_${id}_${dateStr}.${format}`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }
}

export const reconciliationService = new AxiosReconciliationService();
