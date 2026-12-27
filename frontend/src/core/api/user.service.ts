import axios from 'axios';
import { API_BASE_URL } from './config';
import type { AppRole } from './auth.service';

export interface UserDTO {
  id: string;
  username: string;
  fullName?: string | null;
  role: AppRole;
  stationId?: string | null;
  authProvider?: string;
  active: boolean;
  lastLoginAt?: string | null;
  lastActivityAt?: string | null;
  passwordUpdatedAt?: string | null;
  createdAt: string;
  activeSessionsCount: number;
  station?: {
    id: string;
    name: string;
    city: string;
    stationType: string;
  } | null;
}

export interface UserSessionDTO {
  id: string;
  deviceLabel?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
  isActive: boolean;
  status: 'ACTIVA' | 'EXPIRADA' | 'REVOCADA';
}

export interface CreateUserInput {
  username: string;
  fullName: string;
  password: string;
  role: 'ADMIN' | 'OPERATOR';
  stationId?: string | null;
  active?: boolean;
}

export interface UpdateUserInput {
  fullName: string;
  password?: string;
  role: 'ADMIN' | 'OPERATOR';
  stationId?: string | null;
  active?: boolean;
}

export const UserService = {
  async getUsers(): Promise<UserDTO[]> {
    const res = await axios.get<{ success: boolean; data: UserDTO[] }>(`${API_BASE_URL}/users`);
    return res.data.data;
  },

  async createUser(data: CreateUserInput): Promise<UserDTO> {
    const res = await axios.post<{ success: boolean; data: UserDTO }>(`${API_BASE_URL}/users`, data);
    return res.data.data;
  },

  async updateUser(id: string, data: UpdateUserInput): Promise<UserDTO> {
    const res = await axios.put<{ success: boolean; data: UserDTO }>(
      `${API_BASE_URL}/users/${id}`,
      data
    );
    return res.data.data;
  },

  async deleteUser(id: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/users/${id}`);
  },

  async getUserSessions(userId: string, signal?: AbortSignal): Promise<UserSessionDTO[]> {
    const res = await axios.get<{ success: boolean; data: UserSessionDTO[] }>(
      `${API_BASE_URL}/users/${userId}/sessions`,
      { signal }
    );
    return res.data.data;
  },

  async revokeSingleSession(userId: string, sessionId: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/users/${userId}/sessions/${sessionId}`);
  },

  async revokeAllSessions(userId: string): Promise<number> {
    const res = await axios.post<{ success: boolean; revokedCount: number }>(
      `${API_BASE_URL}/users/${userId}/revoke-sessions`
    );
    return res.data.revokedCount;
  },
};
