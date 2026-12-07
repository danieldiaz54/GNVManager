import { AppHttpError } from '../../domain/exceptions/AppHttpError';
import { AppRole, normalizeRole } from './SessionService';

export interface PolicyActor {
  id: string;
  role: string;
  stationId?: string | null;
  stationType?: string | null;
}

export const isSuperAdmin = (role?: string | null): boolean =>
  normalizeRole(role) === 'SUPER_ADMIN';

export const isAdmin = (role?: string | null): boolean =>
  normalizeRole(role) === 'ADMIN';

export const isAdminOrSuper = (role?: string | null): boolean => {
  const r: AppRole = normalizeRole(role);
  return r === 'SUPER_ADMIN' || r === 'ADMIN';
};

/**
 * Políticas centralizadas de autorización y alcance por estación (RBAC + estación).
 * Desacopladas de Express para ser reutilizadas en cualquier flujo o servicio futuro (ej. Fase 2).
 */
export const accessPolicyService = {
  /**
   * Construye el filtro de estaciones visibles para el actor.
   * Devuelve `null` si un operador no tiene estación asignada (debe recibir `[]`, nunca todas las estaciones).
   */
  resolveStationListFilter(actor?: PolicyActor): { id?: string } | null {
    if (!actor) return null;
    if (isAdminOrSuper(actor.role)) return {};
    if (!actor.stationId) return null;
    return { id: actor.stationId };
  },

  assertCanReadStation(actor: PolicyActor | undefined, targetStationId: string): void {
    if (!actor) throw new AppHttpError('No autorizado.', 401);
    if (isAdminOrSuper(actor.role)) return;
    if (!actor.stationId || actor.stationId !== targetStationId) {
      throw new AppHttpError('Solo puedes consultar información de tu propia estación.', 403);
    }
  },

  resolveAforoStationId(
    actor: PolicyActor | undefined,
    requestedStationId?: string | null,
    saveSnapshot = false
  ): string | null {
    if (!actor) throw new AppHttpError('No autorizado.', 401);
    if (saveSnapshot && isAdmin(actor.role)) {
      throw new AppHttpError(
        'Los administradores operan en modo solo consulta y no pueden guardar cortes de aforo.',
        403
      );
    }
    if (isAdminOrSuper(actor.role)) {
      return requestedStationId ?? null;
    }
    if (!actor.stationId) {
      throw new AppHttpError('Tu usuario no tiene una estación asignada.', 403);
    }
    if (requestedStationId && requestedStationId !== actor.stationId) {
      throw new AppHttpError('Solo puedes calcular o guardar aforo de tu propia estación.', 403);
    }
    return actor.stationId;
  },

  assertCanOperateLoading(actor: PolicyActor | undefined, requestedOriginStationId: string): string {
    if (!actor) throw new AppHttpError('No autorizado.', 401);
    if (isAdmin(actor.role)) {
      throw new AppHttpError(
        'Los administradores operan en modo solo consulta y no pueden registrar cargues.',
        403
      );
    }
    if (isSuperAdmin(actor.role)) {
      return requestedOriginStationId;
    }
    if (!actor.stationId || actor.stationType !== 'MADRE') {
      throw new AppHttpError('Solo operadores de Estación Madre pueden registrar cargues.', 403);
    }
    return actor.stationId;
  },

  assertCanAddLoadingToTrip(actor: PolicyActor | undefined, tripOriginStationId: string): void {
    if (!actor) throw new AppHttpError('No autorizado.', 401);
    if (isAdmin(actor.role)) {
      throw new AppHttpError(
        'Los administradores operan en modo solo consulta y no pueden agregar requintes.',
        403
      );
    }
    if (isSuperAdmin(actor.role)) return;
    if (!actor.stationId || actor.stationType !== 'MADRE' || tripOriginStationId !== actor.stationId) {
      throw new AppHttpError(
        'Solo operadores de la Estación Madre de origen pueden agregar requintes.',
        403
      );
    }
  },

  assertCanOperateUnloading(actor: PolicyActor | undefined, requestedStationId: string): string {
    if (!actor) throw new AppHttpError('No autorizado.', 401);
    if (isAdmin(actor.role)) {
      throw new AppHttpError(
        'Los administradores operan en modo solo consulta y no pueden registrar descargues.',
        403
      );
    }
    if (isSuperAdmin(actor.role)) {
      return requestedStationId;
    }
    if (!actor.stationId || actor.stationType === 'MADRE') {
      throw new AppHttpError('Solo operadores de estación receptora pueden registrar descargues.', 403);
    }
    return actor.stationId;
  },

  canAccessTrip(
    actor: PolicyActor | undefined,
    trip: { originStationId: string; status: string; unloadingStops: Array<{ stationId: string }> }
  ): boolean {
    if (!actor) return false;
    if (isAdminOrSuper(actor.role)) return true;
    const stationId = actor.stationId;
    if (!stationId) return false;
    if (actor.stationType === 'MADRE') {
      return trip.originStationId === stationId;
    }
    return (
      trip.status === 'ABIERTO' ||
      trip.status === 'DESPACHADO' ||
      trip.unloadingStops.some((s) => s.stationId === stationId)
    );
  },

  /**
   * Construye el filtro Prisma `where` para listar viajes UAT respetando RBAC y estación.
   * Devuelve `null` cuando un operador no tiene estación asignada (debe recibir `[]`).
   */
  resolveTripListFilter(
    actor: PolicyActor | undefined,
    filters: {
      status?: string;
      trailerId?: string;
      originStationId?: string;
      forUnloading?: boolean;
    }
  ): Record<string, unknown> | null {
    if (!actor) return null;
    const where: Record<string, unknown> = {};
    if (filters.status) where.status = filters.status;
    if (filters.trailerId) where.trailerId = filters.trailerId;
    if (filters.originStationId) where.originStationId = filters.originStationId;

    if (isAdminOrSuper(actor.role)) {
      if (filters.forUnloading && !where.status) {
        where.status = { in: ['ABIERTO', 'DESPACHADO'] };
      }
      return where;
    }

    if (!actor.stationId) return null;

    if (actor.stationType === 'MADRE') {
      where.originStationId = actor.stationId;
    } else if (filters.forUnloading) {
      where.status = { in: ['ABIERTO', 'DESPACHADO'] };
    } else {
      where.unloadingStops = { some: { stationId: actor.stationId } };
    }
    return where;
  },

  canManageTargetUser(actorRole: string | undefined, targetRole: string): boolean {
    if (isSuperAdmin(actorRole)) return true;
    return normalizeRole(targetRole) === 'OPERATOR';
  },

  assertCanManageTargetUser(actorRole: string | undefined, targetRole: string, message?: string): void {
    if (!this.canManageTargetUser(actorRole, targetRole)) {
      throw new AppHttpError(
        message ?? 'No tienes permisos para administrar este usuario.',
        403
      );
    }
  },
};
