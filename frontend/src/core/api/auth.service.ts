import axios from 'axios';
import { API_BASE_URL } from './config';

let interceptorsConfigured = false;

export const setupAxiosInterceptors = () => {
  if (interceptorsConfigured) return;
  interceptorsConfigured = true;

  axios.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem('gnv_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => {
      return Promise.reject(error);
    }
  );

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const requestUrl = String(error?.config?.url ?? '');
      if (error?.response?.status === 401 && !requestUrl.includes('/auth/login')) {
        localStorage.removeItem('gnv_token');
        localStorage.removeItem('gnv_user');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('gnv:unauthorized'));
        }
      }
      return Promise.reject(error);
    }
  );
};

// Registrar interceptores inmediatamente al cargar el módulo para evitar condiciones de carrera en montaje
setupAxiosInterceptors();

export class AuthService {
  private baseURL = API_BASE_URL;

  async login(username: string, passwordPlain: string) {
    const response = await axios.post(`${this.baseURL}/auth/login`, {
      username,
      password: passwordPlain
    });
    
    const data = response.data;
    if (data.token) {
      localStorage.setItem('gnv_token', data.token);
      localStorage.setItem('gnv_user', JSON.stringify(data.user));
    }
    return data;
  }

  logout() {
    localStorage.removeItem('gnv_token');
    localStorage.removeItem('gnv_user');
  }

  getToken() {
    return localStorage.getItem('gnv_token');
  }

  getUser() {
    const userStr = localStorage.getItem('gnv_user');
    return userStr ? JSON.parse(userStr) : null;
  }
}

export const authService = new AuthService();
