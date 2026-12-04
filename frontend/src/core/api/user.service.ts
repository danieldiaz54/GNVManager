import axios from 'axios';
import { API_BASE_URL } from './config';

export interface UserDTO {
  id: string;
  username: string;
  fullName?: string | null;
  role: 'ADMIN' | 'STATION_USER' | string;
  stationId?: string | null;
  active: boolean;
  createdAt: string;
  station?: {
    id: string;
    name: string;
    city: string;
    stationType: string;
  } | null;
}

export interface CreateUserInput {
  username: string;
  fullName: string;
  password: string;
  role: 'ADMIN' | 'STATION_USER';
  stationId?: string | null;
  active?: boolean;
}

export interface UpdateUserInput {
  fullName: string;
  password?: string;
  role: 'ADMIN' | 'STATION_USER';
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
};
