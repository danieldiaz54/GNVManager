import axios from 'axios';
import { API_BASE_URL } from './config';
import { cachedFetch, invalidateApiCache } from './cache';
import { StationInventorySnapshotDTO } from './station.service';

export interface AforoInstantBankInput {
  bankId?: string | null;
  label: string;
  pressureBar: number;
  totalCapacityLiters: number;
}

export interface AforoInstantRequest {
  stationId?: string | null;
  gasProfileId?: string | null;
  temperatureC: number;
  atmosphericPressureBar?: number;
  snapshotType?: 'MIDNIGHT_CUTOFF' | 'ADHOC';
  saveSnapshot?: boolean;
  notes?: string | null;
  banks: AforoInstantBankInput[];
}

export interface AforoInstantBankResult {
  bankId: string | null;
  label: string;
  pressureBar: number;
  totalCapacityLiters: number;
  absolutePressureBar: number;
  gaugePressureBar: number;
  temperatureC: number;
  zFactor: number;
  massKg: number;
  volumeSm3: number;
}

export interface AforoInstantResult {
  atmosphericPressureBar: number;
  temperatureC: number;
  totalVolumeSm3: number;
  totalMassKg: number;
  maxCapacitySm3At250Bar: number;
  occupancyPercent: number;
  banks: AforoInstantBankResult[];
  snapshot: StationInventorySnapshotDTO | null;
}

export interface AforoCertificationDTO {
  certified: boolean;
  aforoSm3PerBar: number;
}

export interface TransferResult {
  massTransferredKg: number;
  volumeTransferredSm3: number;
  initialMassKg: number;
  finalMassKg: number;
  zInitial: number;
  zFinal: number;
  stabilizedPressureBar: number;
  stabilizedTempCelsius: number;
  thermalPressureLossBar: number;
  aforoCertification?: AforoCertificationDTO;
}

export interface BatchCalculationItem {
  id: number | string;
  operationType?: 'CARGUE' | 'DESCARGUE';
  gasProfileId?: string;
  initialPressureBar: number;
  initialTempK: number;
  finalPressureBar: number;
  finalTempK: number;
  volumeLiters: number;
}

export interface GasProfileDTO {
  id: string;
  name: string;
  reportDate?: string | null;
  reportNumber?: string | null;
  methanePercentage?: number | null;
  ethanePercentage?: number | null;
  propanePercentage?: number | null;
  isoButanePercentage?: number | null;
  normalButanePercentage?: number | null;
  isoPentanePercentage?: number | null;
  normalPentanePercentage?: number | null;
  hexanesPlusPercentage?: number | null;
  nitrogenPercentage?: number | null;
  carbonDioxidePercentage?: number | null;
  oxygenPercentage?: number | null;
  grossCalorificValue?: number | null;
  specificGravity?: number | null;
  molarMass: number;
  compressibilityFactor?: number | null;
  wobbeIndex?: number | null;
  criticalPressure: number;
  criticalTemperature: number;
}

export interface IThermodynamicsService {
  getGasProfiles(): Promise<GasProfileDTO[]>;
  getGasProfileById(id: string): Promise<GasProfileDTO>;
  createGasProfile(data: Omit<GasProfileDTO, 'id'>): Promise<GasProfileDTO>;
  updateGasProfile(id: string, data: Omit<GasProfileDTO, 'id'>): Promise<GasProfileDTO>;
  deleteGasProfile(id: string): Promise<void>;
  
  calculateTransfer(
    initialPressureBar: number,
    initialTempK: number,
    finalPressureBar: number,
    finalTempK: number,
    volumeLiters: number,
    operationType?: 'CARGUE' | 'DESCARGUE',
    gasProfileId?: string
  ): Promise<TransferResult>;

  calculateBatch(
    items: BatchCalculationItem[],
    signal?: AbortSignal
  ): Promise<Array<{ id: number | string; result: TransferResult }>>;

  calculateInstantAforo(
    payload: AforoInstantRequest,
    signal?: AbortSignal
  ): Promise<AforoInstantResult>;
}

export class AxiosThermodynamicsService implements IThermodynamicsService {
  private baseURL = API_BASE_URL;

  async getGasProfiles(forceRefresh = false): Promise<GasProfileDTO[]> {
    return cachedFetch(
      'gas-profiles:list',
      async () => {
        const response = await axios.get(`${this.baseURL}/gas-profiles`);
        return response.data;
      },
      60_000,
      forceRefresh
    );
  }

  async getGasProfileById(id: string): Promise<GasProfileDTO> {
    const response = await axios.get(`${this.baseURL}/gas-profiles/${id}`);
    return response.data;
  }

  async createGasProfile(data: Omit<GasProfileDTO, 'id'>): Promise<GasProfileDTO> {
    const response = await axios.post(`${this.baseURL}/gas-profiles`, data);
    invalidateApiCache('gas-profiles');
    return response.data;
  }

  async updateGasProfile(id: string, data: Omit<GasProfileDTO, 'id'>): Promise<GasProfileDTO> {
    const response = await axios.put(`${this.baseURL}/gas-profiles/${id}`, data);
    invalidateApiCache('gas-profiles');
    return response.data;
  }

  async deleteGasProfile(id: string): Promise<void> {
    await axios.delete(`${this.baseURL}/gas-profiles/${id}`);
    invalidateApiCache('gas-profiles');
  }

  async calculateTransfer(
    initialPressureBar: number,
    initialTempK: number,
    finalPressureBar: number,
    finalTempK: number,
    volumeLiters: number,
    operationType?: 'CARGUE' | 'DESCARGUE',
    gasProfileId?: string
  ): Promise<TransferResult> {
    const response = await axios.post(`${this.baseURL}/thermodynamics/calculate`, {
      operationType,
      gasProfileId,
      initial: {
        pressureBar: initialPressureBar,
        temperatureK: initialTempK
      },
      final: {
        pressureBar: finalPressureBar,
        temperatureK: finalTempK
      },
      volumeLiters
    });

    return response.data.data;
  }

  async calculateBatch(
    items: BatchCalculationItem[],
    signal?: AbortSignal
  ): Promise<Array<{ id: number | string; result: TransferResult }>> {
    const response = await axios.post(
      `${this.baseURL}/thermodynamics/calculate-batch`,
      {
        items: items.map((item) => ({
          id: item.id,
          operationType: item.operationType,
          gasProfileId: item.gasProfileId,
          initial: {
            pressureBar: item.initialPressureBar,
            temperatureK: item.initialTempK,
          },
          final: {
            pressureBar: item.finalPressureBar,
            temperatureK: item.finalTempK,
          },
          volumeLiters: item.volumeLiters,
        })),
      },
      { signal }
    );

    return response.data.data;
  }

  async calculateInstantAforo(
    payload: AforoInstantRequest,
    signal?: AbortSignal
  ): Promise<AforoInstantResult> {
    const response = await axios.post(`${this.baseURL}/thermodynamics/aforo-instant`, payload, {
      signal,
    });
    return response.data.data;
  }
}

// Exportamos una instancia lista para usar (en el futuro esto podría inyectarse vía Context o Zustand)
export const thermodynamicsService = new AxiosThermodynamicsService();
