export function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString();
}

export function formatTime(value?: string | Date | null): string {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLocalDateISO(value: string | Date): string {
  const d = value instanceof Date ? value : new Date(value);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatNumber(value: number, fractionDigits = 2): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function formatRoleLabel(role?: string | null): string {
  const upper = (role ?? '').toUpperCase();
  if (upper === 'SUPER_ADMIN') return 'Ingeniero';
  if (upper === 'ADMIN') return 'Administrador';
  return 'Operador';
}

export function formatRevokeReason(reason?: string | null): string {
  switch (reason) {
    case 'LOGOUT':
      return 'Cierre manual';
    case 'IDLE_TIMEOUT':
      return 'Inactividad (30 min)';
    case 'ABSOLUTE_TIMEOUT':
      return 'Fin de turno (8 h)';
    case 'ADMIN_REVOKED':
      return 'Revocada por admin';
    case 'PASSWORD_CHANGED':
      return 'Cambio de clave';
    case 'USER_DISABLED':
      return 'Usuario inactivo';
    case 'TOKEN_REUSE':
      return 'Alerta seguridad';
    default:
      return '—';
  }
}

export function formatUserDisplayName(
  fullName?: string | null,
  username?: string | null,
  fallback = 'Operador'
): string {
  if (fullName && fullName.trim().length > 0) return fullName;
  if (username && username.trim().length > 0) {
    return username.charAt(0).toUpperCase() + username.slice(1).replace(/_/g, ' ');
  }
  return fallback;
}

export function stripVolumeSuffix(name: string): string {
  return name.replace(/\s*\(\d[\d.,]*\s*(?:L|m³)\)\s*$/i, '').trim();
}

export function getReconciliationSaleVolume(record: {
  events?: Array<{ eventType: string; saleVolumeSm3?: number | null }>;
}): number | null {
  if (!record.events || record.events.length === 0) return null;
  const saleEvents = record.events.filter(
    (e) =>
      (e.eventType === 'SALE_DISPENSED' || e.eventType === 'SALE_UPDATE') &&
      e.saleVolumeSm3 !== null &&
      e.saleVolumeSm3 !== undefined
  );
  if (saleEvents.length === 0) return null;
  return saleEvents.reduce((sum, e) => sum + (e.saleVolumeSm3 ?? 0), 0);
}
