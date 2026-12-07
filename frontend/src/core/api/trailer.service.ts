import axios from 'axios';
import { API_BASE_URL } from './config';
import { cachedFetch, invalidateApiCache } from './cache';

export interface TrailerUnitDTO {
  id: string;
  plate: string;
  code?: string | null;
  storageModuleId?: string | null;
  cylinderCount: number;
  cylinderCapacityLiters: number;
  totalCapacityLiters: number;
  defaultValveGroups: number;
  workingPressureBar: number;
  active: boolean;
  createdAt: string;
}

export interface TrailerUpsertInput {
  plate: string;
  code?: string | null;
  storageModuleId?: string | null;
  cylinderCount: number;
  cylinderCapacityLiters: number;
  totalCapacityLiters?: number;
  defaultValveGroups?: number;
  workingPressureBar?: number;
  active?: boolean;
}

export const TrailerService = {
  async getTrailers(forceRefresh = false): Promise<TrailerUnitDTO[]> {
    return cachedFetch(
      'trailers:list',
      async () => {
        const res = await axios.get<{ success: boolean; data: TrailerUnitDTO[] }>(
          `${API_BASE_URL}/trailers`
        );
        return res.data.data;
      },
      60_000,
      forceRefresh
    );
  },

  async createTrailer(data: TrailerUpsertInput): Promise<TrailerUnitDTO> {
    const res = await axios.post<{ success: boolean; data: TrailerUnitDTO }>(`${API_BASE_URL}/trailers`, data);
    invalidateApiCache('trailers');
    return res.data.data;
  },

  async updateTrailer(id: string, data: TrailerUpsertInput): Promise<TrailerUnitDTO> {
    const res = await axios.put<{ success: boolean; data: TrailerUnitDTO }>(
      `${API_BASE_URL}/trailers/${id}`,
      data
    );
    invalidateApiCache('trailers');
    return res.data.data;
  },

  async deleteTrailer(id: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/trailers/${id}`);
    invalidateApiCache('trailers');
  },
};
