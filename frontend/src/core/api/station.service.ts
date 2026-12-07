import axios from 'axios';
import { API_BASE_URL } from './config';
import { cachedFetch, invalidateApiCache } from './cache';

export interface StationStorageBankDTO {
  id: string;
  stationId: string;
  label: string;
  displayOrder: number;
  storageModuleId?: string | null;
  cylinderCount: number;
  cylinderCapacityLiters: number;
  totalCapacityLiters: number;
  workingPressureBar: number;
  active: boolean;
}

export interface StationSummaryDTO {
  id: string;
  name: string;
  city: string;
  stationType: 'MADRE' | 'HIJA';
  defaultGasProfileId?: string | null;
  motherStationId?: string | null;
  active: boolean;
}

export interface StationDTO {
  id: string;
  name: string;
  ceco?: string | null;
  city: string;
  stationType: 'MADRE' | 'HIJA';
  atmosphericPressureBar: number;
  defaultTempC: number;
  dispenserDensity: number;
  tolerancePercent: number;
  defaultGasProfileId?: string | null;
  motherStationId?: string | null;
  motherStation?: {
    id: string;
    name: string;
    defaultGasProfileId?: string | null;
  } | null;
  active: boolean;
  createdAt: string;
  banks: StationStorageBankDTO[];
}

export interface StationSnapshotBankReadingDTO {
  id: string;
  snapshotId: string;
  bankId?: string | null;
  bankLabel: string;
  pressureBar: number;
  volumeSm3: number;
  massKg: number;
}

export interface StationInventorySnapshotDTO {
  id: string;
  stationId: string;
  recordedAt: string;
  snapshotType: 'MIDNIGHT_CUTOFF' | 'ADHOC';
  temperatureC: number;
  gasProfileId?: string | null;
  totalVolumeSm3: number;
  totalMassKg: number;
  notes?: string | null;
  bankReadings?: StationSnapshotBankReadingDTO[];
  bankReadingsCount?: number;
}

export interface StationUpsertInput {
  name: string;
  ceco?: string | null;
  city: string;
  stationType: 'MADRE' | 'HIJA';
  atmosphericPressureBar: number;
  defaultTempC: number;
  dispenserDensity: number;
  tolerancePercent: number;
  defaultGasProfileId?: string | null;
  motherStationId?: string | null;
  active?: boolean;
}

export interface StationBankUpsertInput {
  label: string;
  displayOrder: number;
  storageModuleId?: string | null;
  cylinderCount: number;
  cylinderCapacityLiters: number;
  totalCapacityLiters?: number;
  workingPressureBar?: number;
  active?: boolean;
}

export const StationService = {
  async getStations(forceRefresh = false): Promise<StationDTO[]> {
    return cachedFetch(
      'stations:list',
      async () => {
        const res = await axios.get<{ success: boolean; data: StationDTO[] }>(
          `${API_BASE_URL}/stations`
        );
        return res.data.data;
      },
      60_000,
      forceRefresh
    );
  },

  async getStationsSummary(
    options?: { forceRefresh?: boolean; activeOnly?: boolean } | boolean
  ): Promise<StationSummaryDTO[]> {
    const forceRefresh = typeof options === 'boolean' ? options : Boolean(options?.forceRefresh);
    const activeOnly = typeof options === 'object' ? Boolean(options?.activeOnly) : false;
    const cacheKey = activeOnly ? 'stations:summary:active' : 'stations:summary:all';
    return cachedFetch(
      cacheKey,
      async () => {
        const res = await axios.get<{ success: boolean; data: StationSummaryDTO[] }>(
          `${API_BASE_URL}/stations`,
          { params: { summary: true, ...(activeOnly ? { activeOnly: true } : {}) } }
        );
        return res.data.data;
      },
      60_000,
      forceRefresh
    );
  },

  async getStationById(
    id: string,
    options?: { forceRefresh?: boolean; activeBanksOnly?: boolean; signal?: AbortSignal } | boolean
  ): Promise<StationDTO> {
    const forceRefresh = typeof options === 'boolean' ? options : Boolean(options?.forceRefresh);
    const activeBanksOnly = typeof options === 'object' ? Boolean(options?.activeBanksOnly) : false;
    const signal = typeof options === 'object' ? options?.signal : undefined;
    const cacheKey = activeBanksOnly ? `stations:detail:active:${id}` : `stations:detail:${id}`;

    // skipInflightShare=true cuando existe AbortSignal para no abortar promesas compartidas de otros consumidores
    return cachedFetch(
      cacheKey,
      async () => {
        const res = await axios.get<{ success: boolean; data: StationDTO }>(
          `${API_BASE_URL}/stations/${id}`,
          {
            params: activeBanksOnly ? { activeBanksOnly: true } : undefined,
            signal,
          }
        );
        return res.data.data;
      },
      60_000,
      forceRefresh,
      Boolean(signal)
    );
  },

  async createStation(data: StationUpsertInput): Promise<StationDTO> {
    const res = await axios.post<{ success: boolean; data: StationDTO }>(
      `${API_BASE_URL}/stations`,
      data
    );
    invalidateApiCache('stations');
    return res.data.data;
  },

  async updateStation(id: string, data: StationUpsertInput): Promise<StationDTO> {
    const res = await axios.put<{ success: boolean; data: StationDTO }>(
      `${API_BASE_URL}/stations/${id}`,
      data
    );
    invalidateApiCache('stations');
    return res.data.data;
  },

  async deleteStation(id: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/stations/${id}`);
    invalidateApiCache('stations');
  },

  async createBank(stationId: string, data: StationBankUpsertInput): Promise<StationStorageBankDTO> {
    const res = await axios.post<{ success: boolean; data: StationStorageBankDTO }>(
      `${API_BASE_URL}/stations/${stationId}/banks`,
      data
    );
    invalidateApiCache('stations');
    return res.data.data;
  },

  async updateBank(
    stationId: string,
    bankId: string,
    data: StationBankUpsertInput
  ): Promise<StationStorageBankDTO> {
    const res = await axios.put<{ success: boolean; data: StationStorageBankDTO }>(
      `${API_BASE_URL}/stations/${stationId}/banks/${bankId}`,
      data
    );
    invalidateApiCache('stations');
    return res.data.data;
  },

  async deleteBank(stationId: string, bankId: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/stations/${stationId}/banks/${bankId}`);
    invalidateApiCache('stations');
  },

  async getSnapshots(
    stationId: string,
    options?: { summary?: boolean; signal?: AbortSignal }
  ): Promise<StationInventorySnapshotDTO[]> {
    const res = await axios.get<{ success: boolean; data: StationInventorySnapshotDTO[] }>(
      `${API_BASE_URL}/stations/${stationId}/snapshots`,
      {
        params: options?.summary ? { summary: true } : undefined,
        signal: options?.signal,
      }
    );
    return res.data.data;
  },

  async getSnapshotById(
    stationId: string,
    snapshotId: string,
    signal?: AbortSignal
  ): Promise<StationInventorySnapshotDTO> {
    const res = await axios.get<{ success: boolean; data: StationInventorySnapshotDTO }>(
      `${API_BASE_URL}/stations/${stationId}/snapshots/${snapshotId}`,
      { signal }
    );
    return res.data.data;
  },
};
