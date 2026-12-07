import axios from 'axios';
import { API_BASE_URL } from './config';
import { cachedFetch, invalidateApiCache } from './cache';

export interface StorageModuleDTO {
  id: string;
  name: string;
  type: 'ESTACIONARIA' | 'TRANSPORTE';
  cylinderCount: number;
  cylinderCapacityLiters: number;
  totalCapacityLiters: number;
  // Parámetros Operativos y Seguridad
  workingPressureBar: number;
  testPressureBar: number;
  safetyReliefPressureBar: number;
  minOperatingTempC: number;
  maxOperatingTempC: number;
  // Pesaje y Logística
  tareWeightKg?: number | null;
  maxPayloadKg?: number | null;
  grossWeightKg?: number | null;
  chassisType?: string | null;
  // Mecánica y Tubo
  tubeMaterial?: string | null;
  tubeOuterDiameterMm?: number | null;
  tubeLengthMm?: number | null;
  plugConfiguration?: string | null;
  valveManufacturer?: string | null;
  // Normativa
  manufacturingStandard?: string | null;
  certificationAgency?: string | null;
  designLifeYears?: number | null;
  createdAt: string;
}

export interface CreateStorageModuleDTO {
  name: string;
  type: 'ESTACIONARIA' | 'TRANSPORTE';
  cylinderCount: number;
  cylinderCapacityLiters: number;
  workingPressureBar?: number;
  testPressureBar?: number;
  safetyReliefPressureBar?: number;
  minOperatingTempC?: number;
  maxOperatingTempC?: number;
  tareWeightKg?: number | null;
  maxPayloadKg?: number | null;
  grossWeightKg?: number | null;
  chassisType?: string | null;
  tubeMaterial?: string | null;
  tubeOuterDiameterMm?: number | null;
  tubeLengthMm?: number | null;
  plugConfiguration?: string | null;
  valveManufacturer?: string | null;
  manufacturingStandard?: string | null;
  certificationAgency?: string | null;
  designLifeYears?: number | null;
}

export const StorageService = {
  async getModules(forceRefresh = false): Promise<StorageModuleDTO[]> {
    return cachedFetch(
      'storage-modules:list',
      async () => {
        const response = await axios.get<StorageModuleDTO[]>(`${API_BASE_URL}/storage-modules`);
        return response.data;
      },
      60_000,
      forceRefresh
    );
  },

  async createModule(data: CreateStorageModuleDTO): Promise<StorageModuleDTO> {
    const response = await axios.post<StorageModuleDTO>(`${API_BASE_URL}/storage-modules`, data);
    invalidateApiCache('storage-modules');
    return response.data;
  },

  async updateModule(id: string, data: Partial<CreateStorageModuleDTO>): Promise<StorageModuleDTO> {
    const response = await axios.put<StorageModuleDTO>(`${API_BASE_URL}/storage-modules/${id}`, data);
    invalidateApiCache('storage-modules');
    return response.data;
  },

  async deleteModule(id: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/storage-modules/${id}`);
    invalidateApiCache('storage-modules');
  }
};
