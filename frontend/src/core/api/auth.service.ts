import axios, { InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from './config';
import { clearApiCache } from './cache';

export type AppRole = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR';

export interface AuthUserDTO {
  id: string;
  username: string;
  fullName?: string | null;
  role: AppRole;
  stationId?: string | null;
  stationName?: string | null;
  stationType?: string | null;
}

export interface SessionMetaDTO {
  id: string;
  idleTimeoutMinutes: number;
  absoluteTimeoutHours: number;
  createdAt: string;
  lastActivityAt: string;
  absoluteExpiresAt: string;
}

export interface AuthSessionResponse {
  success?: boolean;
  token: string;
  user: AuthUserDTO;
  session: SessionMetaDTO;
}

let inMemoryAccessToken: string | null = null;
let interceptorsConfigured = false;
let activeRefreshPromise: Promise<AuthSessionResponse> | null = null;

// Limpiar cualquier residuo legacy de localStorage (migración a memoria + cookie HttpOnly)
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('gnv_token');
    localStorage.removeItem('gnv_user');
  } catch {
    // ignore storage errors
  }
}

axios.defaults.withCredentials = true;

function mapReasonToNotice(code?: string, fallback?: string): string {
  switch (code) {
    case 'IDLE_TIMEOUT':
      return 'Tu sesión se cerró automáticamente por inactividad (30 minutos).';
    case 'ABSOLUTE_TIMEOUT':
      return 'Tu turno máximo de 8 horas ha finalizado. Inicia sesión nuevamente.';
    case 'ADMIN_REVOKED':
      return 'Tu sesión fue cerrada por un administrador.';
    case 'USER_DISABLED':
      return 'Tu cuenta ha sido desactivada. Contacta al administrador.';
    case 'PASSWORD_CHANGED':
      return 'La contraseña fue modificada. Inicia sesión nuevamente.';
    case 'TOKEN_REUSE':
      return 'Se cerró la sesión por motivos de seguridad. Inicia sesión nuevamente.';
    default:
      return fallback || 'Tu sesión ha expirado. Inicia sesión nuevamente.';
  }
}

const TERMINAL_AUTH_REASONS = new Set([
  'IDLE_TIMEOUT',
  'ABSOLUTE_TIMEOUT',
  'ADMIN_REVOKED',
  'USER_DISABLED',
  'PASSWORD_CHANGED',
  'TOKEN_REUSE',
]);

export const setupAxiosInterceptors = () => {
  if (interceptorsConfigured) return;
  interceptorsConfigured = true;

  axios.interceptors.request.use(
    (config) => {
      config.withCredentials = true;
      if (inMemoryAccessToken) {
        config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  axios.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalRequest = error?.config as
        | (InternalAxiosRequestConfig & { _retry?: boolean })
        | undefined;
      const requestUrl = String(originalRequest?.url ?? '');
      const status = error?.response?.status;
      const errCode = error?.response?.data?.code as string | undefined;
      const errMessage = error?.response?.data?.error as string | undefined;

      const isAuthEndpoint =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/refresh') ||
        requestUrl.includes('/auth/logout');

      if (status === 401 && !isAuthEndpoint && originalRequest && !originalRequest._retry) {
        // Si la sesión ya fue cerrada explícitamente por inactividad, revocación o fin de turno, no intentar renovar
        if (errCode && TERMINAL_AUTH_REASONS.has(errCode)) {
          inMemoryAccessToken = null;
          clearApiCache();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('gnv:unauthorized', {
                detail: { code: errCode, message: mapReasonToNotice(errCode, errMessage) },
              })
            );
          }
          return Promise.reject(error);
        }

        // Intentar renovación silenciosa del access token (15m) usando la cookie HttpOnly
        originalRequest._retry = true;
        try {
          const refreshed = await authService.refresh();
          originalRequest.headers.Authorization = `Bearer ${refreshed.token}`;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('gnv:session-updated', { detail: refreshed })
            );
          }
          return axios(originalRequest);
        } catch (refreshErr: unknown) {
          const refApiErr = refreshErr as {
            response?: { data?: { code?: string; error?: string } };
          };
          const refCode = refApiErr.response?.data?.code;
          const refMsg = refApiErr.response?.data?.error;
          inMemoryAccessToken = null;
          clearApiCache();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('gnv:unauthorized', {
                detail: { code: refCode, message: mapReasonToNotice(refCode, refMsg) },
              })
            );
          }
          return Promise.reject(refreshErr);
        }
      }

      return Promise.reject(error);
    }
  );
};

setupAxiosInterceptors();

export class AuthService {
  private baseURL = API_BASE_URL;

  async login(username: string, passwordPlain: string): Promise<AuthSessionResponse> {
    const response = await axios.post<AuthSessionResponse>(
      `${this.baseURL}/auth/login`,
      { username, password: passwordPlain },
      { withCredentials: true }
    );
    clearApiCache();
    inMemoryAccessToken = response.data.token;
    return response.data;
  }

  async refresh(): Promise<AuthSessionResponse> {
    if (!activeRefreshPromise) {
      activeRefreshPromise = axios
        .post<AuthSessionResponse>(`${this.baseURL}/auth/refresh`, {}, { withCredentials: true })
        .then((res) => {
          inMemoryAccessToken = res.data.token;
          return res.data;
        })
        .finally(() => {
          activeRefreshPromise = null;
        });
    }
    return activeRefreshPromise;
  }

  async logout(): Promise<void> {
    try {
      await axios.post(`${this.baseURL}/auth/logout`, {}, { withCredentials: true });
    } catch {
      // Incluso si la red falla, limpiar token en memoria
    } finally {
      inMemoryAccessToken = null;
      clearApiCache();
    }
  }

  async changePassword(
    currentPassword: string,
    newPassword: string
  ): Promise<{ message: string; revokedOtherSessions: number }> {
    const res = await axios.post<{
      success: boolean;
      message: string;
      revokedOtherSessions: number;
    }>(`${this.baseURL}/auth/change-password`, { currentPassword, newPassword });
    return {
      message: res.data.message,
      revokedOtherSessions: res.data.revokedOtherSessions,
    };
  }

  setToken(token: string | null) {
    inMemoryAccessToken = token;
    if (!token) {
      clearApiCache();
    }
  }

  getToken(): string | null {
    return inMemoryAccessToken;
  }
}

export const authService = new AuthService();
