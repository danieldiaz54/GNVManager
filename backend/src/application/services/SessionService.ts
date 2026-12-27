import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { prisma } from '../../infrastructure/database/prismaClient';
import { TtlCache } from '../../infrastructure/cache/TtlCache';

export type AppRole = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutos
export const IDLE_TIMEOUT_MINUTES = 30;
export const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000; // 30 minutos
export const ABSOLUTE_TIMEOUT_HOURS = 8;
export const ABSOLUTE_TIMEOUT_MS = ABSOLUTE_TIMEOUT_HOURS * 60 * 60 * 1000; // 8 horas
export const REFRESH_COOKIE_NAME = 'gnv_refresh';

const ACTIVITY_UPDATE_THROTTLE_MS = 30 * 1000; // Actualizar lastActivityAt máx cada 30s
const SESSION_CACHE_TTL_MS = 15 * 1000; // Caché acotada de 15s (invalidación inmediata en revocación)

interface CachedActiveSession {
  userId: string;
  user: SessionUserPayload;
  createdAtMs: number;
  lastActivityAtMs: number;
  expiresAtMs: number;
}

// Índice secundario O(k) mantenido automáticamente sincronizado vía `onEvict` de TtlCache
const userSessionIndex = new Map<string, Set<string>>();

function untrackSessionIndex(sessionId: string, userId: string): void {
  const set = userSessionIndex.get(userId);
  if (!set) return;
  set.delete(sessionId);
  if (set.size === 0) {
    userSessionIndex.delete(userId);
  }
}

const activeSessionCache = new TtlCache<string, CachedActiveSession>({
  ttlMs: SESSION_CACHE_TTL_MS,
  maxEntries: 5000,
  onEvict: (sessionId, entry) => {
    untrackSessionIndex(sessionId, entry.userId);
  },
});

function trackCachedSession(sessionId: string, entry: CachedActiveSession): void {
  if (!activeSessionCache.isEnabled()) return;
  activeSessionCache.set(sessionId, entry);
  let set = userSessionIndex.get(entry.userId);
  if (!set) {
    set = new Set<string>();
    userSessionIndex.set(entry.userId, set);
  }
  set.add(sessionId);
}

function invalidateSessionCacheById(sessionId: string): void {
  activeSessionCache.delete(sessionId);
}

function invalidateSessionCacheByUser(userId: string, exceptSessionId?: string): void {
  const set = userSessionIndex.get(userId);
  if (!set) return;
  for (const sid of Array.from(set)) {
    if (sid !== exceptSessionId) {
      activeSessionCache.delete(sid);
    }
  }
}

export class SessionAuthError extends Error {
  public readonly statusCode: number;
  public readonly reason: string;

  constructor(message: string, reason: string, statusCode = 401) {
    super(message);
    this.name = 'SessionAuthError';
    this.reason = reason;
    this.statusCode = statusCode;
  }
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length > 0) {
    return secret;
  }
  if (process.env.VITEST) {
    return 'vitest_only_jwt_secret_key_for_tests';
  }
  throw new Error('CRITICAL SECURITY ERROR: JWT_SECRET no está configurado en las variables de entorno.');
}

export function normalizeRole(role?: string | null): AppRole {
  const upper = (role ?? '').toUpperCase();
  if (upper === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (upper === 'ADMIN') return 'ADMIN';
  return 'OPERATOR';
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isSessionCurrentlyActive(
  s: { revokedAt: Date | null; expiresAt: Date; lastActivityAt: Date },
  nowMs = Date.now()
): boolean {
  if (s.revokedAt) return false;
  if (nowMs >= s.expiresAt.getTime()) return false;
  if (nowMs - s.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS) return false;
  return true;
}

export function classifySessionStatus(
  s: { revokedAt: Date | null; revokeReason: string | null; expiresAt: Date; lastActivityAt: Date },
  nowMs = Date.now()
): { isActive: boolean; status: 'ACTIVA' | 'EXPIRADA' | 'REVOCADA'; revokeReason: string | null } {
  const isActive = isSessionCurrentlyActive(s, nowMs);
  if (s.revokedAt) {
    const status =
      s.revokeReason === 'IDLE_TIMEOUT' || s.revokeReason === 'ABSOLUTE_TIMEOUT'
        ? 'EXPIRADA'
        : 'REVOCADA';
    return { isActive: false, status, revokeReason: s.revokeReason };
  }
  if (!isActive) {
    const reason = nowMs >= s.expiresAt.getTime() ? 'ABSOLUTE_TIMEOUT' : 'IDLE_TIMEOUT';
    return { isActive: false, status: 'EXPIRADA', revokeReason: reason };
  }
  return { isActive: true, status: 'ACTIVA', revokeReason: null };
}

export function parseDeviceLabel(userAgent?: string | null): string {
  if (!userAgent) return 'Dispositivo desconocido';
  const ua = userAgent.toLowerCase();

  let browser = 'Navegador';
  if (ua.includes('edg/')) browser = 'Edge';
  else if (ua.includes('opr/') || ua.includes('opera')) browser = 'Opera';
  else if (ua.includes('chrome/') && !ua.includes('edg/')) browser = 'Chrome';
  else if (ua.includes('firefox/')) browser = 'Firefox';
  else if (ua.includes('safari/') && !ua.includes('chrome/')) browser = 'Safari';
  else if (ua.includes('curl') || ua.includes('postman')) browser = 'API Client';

  let os = 'Equipo';
  if (ua.includes('iphone')) os = 'iPhone';
  else if (ua.includes('ipad')) os = 'iPad';
  else if (ua.includes('android')) os = 'Android';
  else if (ua.includes('windows')) os = 'Windows';
  else if (ua.includes('mac os') || ua.includes('macintosh')) os = 'macOS';
  else if (ua.includes('linux')) os = 'Linux';

  return `${browser} en ${os}`;
}

export interface SessionUserPayload {
  id: string;
  username: string;
  fullName?: string | null;
  role: AppRole;
  stationId?: string | null;
  stationName?: string | null;
  stationType?: string | null;
}

export interface SessionMetadataDTO {
  id: string;
  idleTimeoutMinutes: number;
  absoluteTimeoutHours: number;
  createdAt: string;
  lastActivityAt: string;
  absoluteExpiresAt: string;
}

export interface IssuedSessionResult {
  accessToken: string;
  refreshToken: string;
  user: SessionUserPayload;
  session: SessionMetadataDTO;
}

const sessionValidationSelect = {
  id: true,
  userId: true,
  createdAt: true,
  lastActivityAt: true,
  expiresAt: true,
  revokedAt: true,
  revokeReason: true,
  user: {
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      stationId: true,
      active: true,
      station: { select: { name: true, stationType: true } },
    },
  },
} as const;

function signAccessToken(user: SessionUserPayload, sessionId: string): string {
  const secret = getJwtSecret();
  return jwt.sign(
    {
      id: user.id,
      sid: sessionId,
      username: user.username,
      role: user.role,
      stationId: user.stationId ?? null,
      stationName: user.stationName ?? null,
      stationType: user.stationType ?? null,
    },
    secret,
    { expiresIn: ACCESS_TOKEN_TTL_SECONDS }
  );
}

function toSessionMetadata(s: {
  id: string;
  createdAt: Date;
  lastActivityAt: Date;
  expiresAt: Date;
}): SessionMetadataDTO {
  return {
    id: s.id,
    idleTimeoutMinutes: IDLE_TIMEOUT_MINUTES,
    absoluteTimeoutHours: ABSOLUTE_TIMEOUT_HOURS,
    createdAt: s.createdAt.toISOString(),
    lastActivityAt: s.lastActivityAt.toISOString(),
    absoluteExpiresAt: s.expiresAt.toISOString(),
  };
}

function touchActivityNonBlocking(sessionId: string, now: Date): void {
  const cutoff = new Date(now.getTime() - ACTIVITY_UPDATE_THROTTLE_MS);
  void prisma.userSession
    .updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        lastActivityAt: { lt: cutoff },
      },
      data: { lastActivityAt: now },
    })
    .catch(() => undefined);
}

export const sessionService = {
  invalidateUserCache(userId: string, exceptSessionId?: string): void {
    invalidateSessionCacheByUser(userId, exceptSessionId);
  },

  async createSession(
    user: {
      id: string;
      username: string;
      fullName?: string | null;
      role: string;
      stationId?: string | null;
      station?: { name: string; stationType: string } | null;
    },
    meta: { userAgent?: string | null; ipAddress?: string | null }
  ): Promise<IssuedSessionResult> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS);
    const rawRefreshToken = crypto.randomBytes(48).toString('hex');
    const refreshTokenHash = hashRefreshToken(rawRefreshToken);

    const normalizedUser: SessionUserPayload = {
      id: user.id,
      username: user.username,
      fullName: user.fullName ?? null,
      role: normalizeRole(user.role),
      stationId: user.stationId ?? null,
      stationName: user.station?.name ?? null,
      stationType: user.station?.stationType ?? null,
    };

    const [session] = await prisma.$transaction([
      prisma.userSession.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          deviceLabel: parseDeviceLabel(meta.userAgent),
          userAgent: meta.userAgent?.slice(0, 500) ?? null,
          ipAddress: meta.ipAddress?.slice(0, 100) ?? null,
          createdAt: now,
          lastActivityAt: now,
          expiresAt,
        },
        select: { id: true, createdAt: true, lastActivityAt: true, expiresAt: true },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: now },
        select: { id: true },
      }),
    ]);

    trackCachedSession(session.id, {
      userId: user.id,
      user: normalizedUser,
      createdAtMs: session.createdAt.getTime(),
      lastActivityAtMs: session.lastActivityAt.getTime(),
      expiresAtMs: session.expiresAt.getTime(),
    });

    const accessToken = signAccessToken(normalizedUser, session.id);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      user: normalizedUser,
      session: toSessionMetadata(session),
    };
  },

  async validateActiveSession(sessionId: string): Promise<{
    user: SessionUserPayload;
    session: SessionMetadataDTO;
  }> {
    const now = new Date();
    const nowMs = now.getTime();

    const cached = activeSessionCache.get(sessionId);
    if (cached) {
      if (nowMs >= cached.expiresAtMs || nowMs - cached.lastActivityAtMs >= IDLE_TIMEOUT_MS) {
        invalidateSessionCacheById(sessionId);
      } else {
        let effectiveLastActivityMs = cached.lastActivityAtMs;
        if (nowMs - cached.lastActivityAtMs >= ACTIVITY_UPDATE_THROTTLE_MS) {
          cached.lastActivityAtMs = nowMs;
          effectiveLastActivityMs = nowMs;
          touchActivityNonBlocking(sessionId, now);
        }
        return {
          user: cached.user,
          session: toSessionMetadata({
            id: sessionId,
            createdAt: new Date(cached.createdAtMs),
            lastActivityAt: new Date(effectiveLastActivityMs),
            expiresAt: new Date(cached.expiresAtMs),
          }),
        };
      }
    }

    const session = await prisma.userSession.findUnique({
      where: { id: sessionId },
      select: sessionValidationSelect,
    });

    if (!session) {
      invalidateSessionCacheById(sessionId);
      throw new SessionAuthError('Sesión no encontrada.', 'SESSION_NOT_FOUND');
    }

    if (session.revokedAt) {
      invalidateSessionCacheById(sessionId);
      throw new SessionAuthError(
        'La sesión fue cerrada o revocada.',
        session.revokeReason || 'REVOKED'
      );
    }

    if (!session.user.active) {
      invalidateSessionCacheByUser(session.userId);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now, revokeReason: 'USER_DISABLED' },
      });
      throw new SessionAuthError('Usuario desactivado.', 'USER_DISABLED');
    }

    if (nowMs >= session.expiresAt.getTime()) {
      invalidateSessionCacheById(sessionId);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now, revokeReason: 'ABSOLUTE_TIMEOUT' },
      });
      throw new SessionAuthError(
        'Tu turno de 8 horas ha finalizado. Inicia sesión nuevamente.',
        'ABSOLUTE_TIMEOUT'
      );
    }

    if (nowMs - session.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS) {
      invalidateSessionCacheById(sessionId);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now, revokeReason: 'IDLE_TIMEOUT' },
      });
      throw new SessionAuthError('Tu sesión se cerró por inactividad.', 'IDLE_TIMEOUT');
    }

    let effectiveLastActivity = session.lastActivityAt;
    if (nowMs - session.lastActivityAt.getTime() >= ACTIVITY_UPDATE_THROTTLE_MS) {
      effectiveLastActivity = now;
      if (activeSessionCache.isEnabled()) {
        touchActivityNonBlocking(session.id, now);
      } else {
        await prisma.userSession.update({
          where: { id: session.id },
          data: { lastActivityAt: now },
        });
      }
    }

    const normalizedUser: SessionUserPayload = {
      id: session.user.id,
      username: session.user.username,
      fullName: session.user.fullName,
      role: normalizeRole(session.user.role),
      stationId: session.user.stationId ?? null,
      stationName: session.user.station?.name ?? null,
      stationType: session.user.station?.stationType ?? null,
    };

    trackCachedSession(session.id, {
      userId: session.userId,
      user: normalizedUser,
      createdAtMs: session.createdAt.getTime(),
      lastActivityAtMs: effectiveLastActivity.getTime(),
      expiresAtMs: session.expiresAt.getTime(),
    });

    return {
      user: normalizedUser,
      session: toSessionMetadata({
        id: session.id,
        createdAt: session.createdAt,
        lastActivityAt: effectiveLastActivity,
        expiresAt: session.expiresAt,
      }),
    };
  },

  async refreshSession(
    rawRefreshToken: string,
    meta: { userAgent?: string | null; ipAddress?: string | null }
  ): Promise<IssuedSessionResult> {
    if (!rawRefreshToken) {
      throw new SessionAuthError('Refresh token requerido.', 'NO_REFRESH_TOKEN');
    }

    const tokenHash = hashRefreshToken(rawRefreshToken);

    const session = await prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      select: {
        ...sessionValidationSelect,
        refreshTokenHash: true,
        deviceLabel: true,
        ipAddress: true,
      },
    });

    if (!session) {
      const reused = await prisma.userSession.findFirst({
        where: { previousTokenHash: tokenHash },
        select: { userId: true },
      });
      if (reused) {
        await this.revokeAllUserSessions(reused.userId, 'TOKEN_REUSE');
        throw new SessionAuthError(
          'Se detectó reuso de sesión. Todas las sesiones han sido cerradas por seguridad.',
          'TOKEN_REUSE'
        );
      }
      throw new SessionAuthError('Sesión inválida o expirada.', 'INVALID_REFRESH');
    }

    if (session.revokedAt) {
      invalidateSessionCacheById(session.id);
      throw new SessionAuthError(
        'La sesión fue cerrada o revocada.',
        session.revokeReason || 'REVOKED'
      );
    }

    if (!session.user.active) {
      invalidateSessionCacheByUser(session.userId);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: new Date(), revokeReason: 'USER_DISABLED' },
      });
      throw new SessionAuthError('Usuario desactivado.', 'USER_DISABLED');
    }

    const now = new Date();
    if (now.getTime() >= session.expiresAt.getTime()) {
      invalidateSessionCacheById(session.id);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now, revokeReason: 'ABSOLUTE_TIMEOUT' },
      });
      throw new SessionAuthError(
        'Tu turno de 8 horas ha finalizado. Inicia sesión nuevamente.',
        'ABSOLUTE_TIMEOUT'
      );
    }

    if (now.getTime() - session.lastActivityAt.getTime() >= IDLE_TIMEOUT_MS) {
      invalidateSessionCacheById(session.id);
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now, revokeReason: 'IDLE_TIMEOUT' },
      });
      throw new SessionAuthError('Tu sesión se cerró por inactividad.', 'IDLE_TIMEOUT');
    }

    const nextRawToken = crypto.randomBytes(48).toString('hex');
    const nextTokenHash = hashRefreshToken(nextRawToken);

    const updated = await prisma.userSession.update({
      where: { id: session.id },
      data: {
        previousTokenHash: session.refreshTokenHash,
        refreshTokenHash: nextTokenHash,
        lastActivityAt: now,
        deviceLabel: meta.userAgent ? parseDeviceLabel(meta.userAgent) : session.deviceLabel,
        ipAddress: meta.ipAddress ? meta.ipAddress.slice(0, 100) : session.ipAddress,
      },
      select: { id: true, createdAt: true, lastActivityAt: true, expiresAt: true },
    });

    const normalizedUser: SessionUserPayload = {
      id: session.user.id,
      username: session.user.username,
      fullName: session.user.fullName,
      role: normalizeRole(session.user.role),
      stationId: session.user.stationId ?? null,
      stationName: session.user.station?.name ?? null,
      stationType: session.user.station?.stationType ?? null,
    };

    trackCachedSession(updated.id, {
      userId: session.userId,
      user: normalizedUser,
      createdAtMs: updated.createdAt.getTime(),
      lastActivityAtMs: updated.lastActivityAt.getTime(),
      expiresAtMs: updated.expiresAt.getTime(),
    });

    const accessToken = signAccessToken(normalizedUser, updated.id);

    return {
      accessToken,
      refreshToken: nextRawToken,
      user: normalizedUser,
      session: toSessionMetadata(updated),
    };
  },

  async revokeSessionById(sessionId: string, reason: string): Promise<void> {
    invalidateSessionCacheById(sessionId);
    await prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    });
  },

  async revokeSessionByRefreshToken(rawRefreshToken: string, reason: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const existing = await prisma.userSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      select: { id: true },
    });
    if (existing) {
      invalidateSessionCacheById(existing.id);
    }
    await prisma.userSession.updateMany({
      where: { refreshTokenHash: tokenHash, revokedAt: null },
      data: { revokedAt: new Date(), revokeReason: reason },
    });
  },

  async revokeAllUserSessions(
    userId: string,
    reason: string,
    exceptSessionId?: string
  ): Promise<number> {
    invalidateSessionCacheByUser(userId, exceptSessionId);
    const res = await prisma.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokeReason: reason },
    });
    return res.count;
  },
};
