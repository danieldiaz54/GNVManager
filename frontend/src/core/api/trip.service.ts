import axios from 'axios';
import { API_BASE_URL } from './config';
import { StationDTO } from './station.service';
import { TrailerUnitDTO } from './trailer.service';

export interface UatLoadingEventDTO {
  id: string;
  tripId: string;
  eventType: 'CARGUE_INICIAL' | 'REQUINTE';
  eventDate: string;
  initialPressureBar: number;
  finalPressureBar: number;
  initialTempC: number;
  finalTempC: number;
  towerMeterInitial?: number | null;
  towerMeterFinal?: number | null;
  towerMeterVolumeSm3?: number | null;
  cvMeterInitial?: number | null;
  cvMeterFinal?: number | null;
  cvMeterVolumeSm3?: number | null;
  calculatedVolumeSm3: number;
  calculatedMassKg: number;
  notes?: string | null;
}

export interface UatStopCylinderReadingDTO {
  id: string;
  stopId: string;
  cylinderNumber: number;
  initialPressureBar: number;
  finalPressureBar: number;
  calculatedVolumeSm3: number;
  calculatedMassKg: number;
}

export interface UatStopBankReadingDTO {
  id: string;
  stopId: string;
  bankId?: string | null;
  bankLabel: string;
  initialPressureBar: number;
  finalPressureBar: number;
  calculatedVolumeSm3: number;
  calculatedMassKg: number;
}

export interface UatUnloadingStopDTO {
  id: string;
  tripId: string;
  stationId: string;
  stopOrder: number;
  isFinalStop: boolean;
  arrivalTime: string;
  departureTime?: string | null;
  uatTempC: number;
  ambientTempC?: number | null;
  totalUatVolumeSm3: number;
  totalUatMassKg: number;
  totalBankVolumeSm3: number;
  totalBankMassKg: number;
  massMeterKg?: number | null;
  massMeterSm3?: number | null;
  administratorName?: string | null;
  observations?: string | null;
  station?: StationDTO;
  cylinderReadings?: UatStopCylinderReadingDTO[];
  bankReadings?: UatStopBankReadingDTO[];
}

export interface TripBalanceDTO {
  meteredLoadedSm3: number;
  calculatedLoadedSm3: number;
  totalUnloadedUatSm3: number;
  totalUnloadedBanksSm3: number;
  residualHeelSm3: number;
  variation: {
    differenceSm3: number;
    variationPct: number;
    status: 'OK' | 'WARNING' | 'ALERT';
  };
}

export interface UatTripDTO {
  id: string;
  remisionNumber: string;
  originStationId: string;
  trailerId: string;
  tractorPlate?: string | null;
  driverName?: string | null;
  gasProfileId?: string | null;
  status: 'ABIERTO' | 'DESPACHADO' | 'CERRADO';
  totalMeteredVolumeSm3: number;
  totalCalculatedLoadedSm3: number;
  totalUnloadedUatSm3: number;
  totalUnloadedBanksSm3: number;
  residualHeelSm3: number;
  notes?: string | null;
  startedAt: string;
  closedAt?: string | null;
  originStation: StationDTO;
  trailer: TrailerUnitDTO;
  loadingEvents: UatLoadingEventDTO[];
  unloadingStops: UatUnloadingStopDTO[];
  balance?: TripBalanceDTO;
}

export interface LoadingEventInput {
  eventType: 'CARGUE_INICIAL' | 'REQUINTE';
  eventDate?: string | null;
  initialPressureBar: number;
  finalPressureBar: number;
  initialTempC: number;
  finalTempC: number;
  towerMeterInitial?: number | null;
  towerMeterFinal?: number | null;
  towerMeterVolumeSm3?: number | null;
  cvMeterInitial?: number | null;
  cvMeterFinal?: number | null;
  cvMeterVolumeSm3?: number | null;
  notes?: string | null;
}

export interface CreateTripInput {
  remisionNumber: string;
  originStationId: string;
  trailerId: string;
  tractorPlate?: string | null;
  driverName?: string | null;
  gasProfileId?: string | null;
  notes?: string | null;
  startedAt?: string | null;
  initialLoading?: LoadingEventInput;
}

export interface UnloadingStopInput {
  stationId: string;
  isFinalStop: boolean;
  arrivalTime?: string | null;
  uatTempC: number;
  ambientTempC?: number | null;
  massMeterKg?: number | null;
  administratorName?: string | null;
  observations?: string | null;
  cylinders: Array<{
    cylinderNumber: number;
    initialPressureBar: number;
    finalPressureBar: number;
  }>;
  banks: Array<{
    bankId?: string | null;
    bankLabel: string;
    totalCapacityLiters: number;
    initialPressureBar: number;
    finalPressureBar: number;
  }>;
}

export interface UnloadingPreviewResult {
  totalUatVolumeSm3: number;
  totalUatMassKg: number;
  totalBankVolumeSm3: number;
  totalBankMassKg: number;
  cylinders: Array<{
    cylinderNumber: number;
    volumeSm3: number;
    massKg: number;
  }>;
  banks: Array<{
    bankId: string | null;
    bankLabel: string;
    calculatedVolumeSm3: number;
    calculatedMassKg: number;
  }>;
}

export const TripService = {
  async getTrips(
    filters?: {
      status?: string;
      trailerId?: string;
      originStationId?: string;
      forUnloading?: boolean;
      limit?: number;
    },
    signal?: AbortSignal
  ): Promise<UatTripDTO[]> {
    const res = await axios.get<{ success: boolean; data: UatTripDTO[] }>(`${API_BASE_URL}/trips`, {
      params: filters,
      signal,
    });
    return res.data.data;
  },

  async getTripById(id: string, signal?: AbortSignal): Promise<UatTripDTO> {
    const res = await axios.get<{ success: boolean; data: UatTripDTO }>(
      `${API_BASE_URL}/trips/${id}`,
      { signal }
    );
    return res.data.data;
  },

  async createTrip(data: CreateTripInput): Promise<UatTripDTO> {
    const res = await axios.post<{ success: boolean; data: UatTripDTO }>(`${API_BASE_URL}/trips`, data);
    return res.data.data;
  },

  async addLoadingEvent(tripId: string, data: LoadingEventInput): Promise<UatTripDTO> {
    const res = await axios.post<{ success: boolean; data: UatTripDTO }>(
      `${API_BASE_URL}/trips/${tripId}/loading-events`,
      data
    );
    return res.data.data;
  },

  async previewUnloadingStop(
    tripId: string,
    data: UnloadingStopInput,
    signal?: AbortSignal
  ): Promise<UnloadingPreviewResult> {
    const res = await axios.post<{ success: boolean; data: UnloadingPreviewResult }>(
      `${API_BASE_URL}/trips/${tripId}/unloading-preview`,
      data,
      { signal }
    );
    return res.data.data;
  },

  async addUnloadingStop(tripId: string, data: UnloadingStopInput): Promise<UatTripDTO> {
    const res = await axios.post<{ success: boolean; data: UatTripDTO }>(
      `${API_BASE_URL}/trips/${tripId}/unloading-stops`,
      data
    );
    return res.data.data;
  },

  async deleteTrip(id: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/trips/${id}`);
  },
};
