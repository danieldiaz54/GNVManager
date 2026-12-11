import { Fragment, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Shield,
  Building2,
  ChevronDown,
  ChevronRight,
  LogOut,
  Monitor,
  Wrench,
} from 'lucide-react';
import { UserDTO, UserService, UserSessionDTO } from '../core/api/user.service';
import { StationService, StationSummaryDTO } from '../core/api/station.service';
import { useAuth } from '../context/AuthContext';
import { extractApiError, isCanceledError } from '../core/utils/apiError';
import {
  formatDate,
  formatTime,
  formatRoleLabel,
  formatRevokeReason,
} from '../core/utils/formatters';
import { LoadingState, Spinner } from '../components/LoadingState';
import { PageHeader } from '../components/ui/PageHeader';
import { AlertBanner } from '../components/ui/AlertBanner';
import { StationSelect } from '../components/ui/StationSelect';
import { EmptyState } from '../components/ui/EmptyState';

export default function UsersModule() {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [stations, setStations] = useState<StationSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [revokingUserId, setRevokingUserId] = useState<string | null>(null);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);

  // Filtros (arrancan vacíos y sin hints)
  const [roleFilter, setRoleFilter] = useState('');
  const [stationFilter, setStationFilter] = useState('');

  // Detalle expandible de sesiones por usuario (carga bajo demanda)
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [sessionsByUser, setSessionsByUser] = useState<Record<string, UserSessionDTO[]>>({});
  const [loadingSessionsFor, setLoadingSessionsFor] = useState<string | null>(null);
  const sessionsAbortRef = useRef<AbortController | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTargetIsSuper, setEditingTargetIsSuper] = useState(false);
  const [form, setForm] = useState({
    username: '',
    fullName: '',
    password: '',
    role: '' as '' | 'ADMIN' | 'OPERATOR',
    stationId: '',
    active: true,
  });

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        setLoading(true);
        const [uList, stList] = await Promise.all([
          UserService.getUsers(),
          StationService.getStationsSummary(),
        ]);
        if (!active) return;
        setUsers(uList);
        setStations(stList);
        setError(null);
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error cargando usuarios y estaciones.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
      sessionsAbortRef.current?.abort();
    };
  }, []);

  const loadUserSessions = useCallback(async (userId: string) => {
    sessionsAbortRef.current?.abort();
    const controller = new AbortController();
    sessionsAbortRef.current = controller;

    try {
      setLoadingSessionsFor(userId);
      const list = await UserService.getUserSessions(userId, controller.signal);
      if (!controller.signal.aborted) {
        setSessionsByUser((prev) => ({ ...prev, [userId]: list }));
      }
    } catch (err: unknown) {
      if (!isCanceledError(err) && !controller.signal.aborted) {
        setError(extractApiError(err, 'No se pudo cargar el historial de sesiones del usuario.'));
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingSessionsFor((curr) => (curr === userId ? null : curr));
      }
    }
  }, []);

  const toggleExpandUser = (userId: string) => {
    if (expandedUserId === userId) {
      setExpandedUserId(null);
      return;
    }
    setExpandedUserId(userId);
    void loadUserSessions(userId);
  };

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter && u.role !== roleFilter) return false;
      if (stationFilter && u.stationId !== stationFilter) return false;
      return true;
    });
  }, [users, roleFilter, stationFilter]);

  const { totalActiveUsers, totalActiveSessions } = useMemo(() => {
    let activeCount = 0;
    let sessionCount = 0;
    for (const u of users) {
      if (u.active) activeCount += 1;
      sessionCount += u.activeSessionsCount || 0;
    }
    return { totalActiveUsers: activeCount, totalActiveSessions: sessionCount };
  }, [users]);

  const openNew = () => {
    setEditingId(null);
    setEditingTargetIsSuper(false);
    setForm({
      username: '',
      fullName: '',
      password: '',
      role: isSuperAdmin ? '' : 'OPERATOR',
      stationId: '',
      active: true,
    });
    setError(null);
    setNotice(null);
    setShowForm(true);
  };

  const openEdit = (u: UserDTO) => {
    setEditingId(u.id);
    const targetIsSuper = u.role === 'SUPER_ADMIN';
    setEditingTargetIsSuper(targetIsSuper);
    setForm({
      username: u.username,
      fullName: u.fullName ?? '',
      password: '',
      role: targetIsSuper ? 'ADMIN' : u.role === 'ADMIN' ? 'ADMIN' : 'OPERATOR',
      stationId: u.stationId ?? '',
      active: u.active,
    });
    setError(null);
    setNotice(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setError(null);
    setNotice(null);
    if (!form.fullName.trim()) {
      setError('El nombre completo es obligatorio.');
      return;
    }
    if (!editingId && form.username.trim().length < 3) {
      setError('El usuario debe tener al menos 3 caracteres.');
      return;
    }
    if (!editingId && form.password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    const effectiveRole = isSuperAdmin ? form.role : 'OPERATOR';
    if (!effectiveRole) {
      setError('Debes seleccionar el perfil de usuario.');
      return;
    }
    if (!editingTargetIsSuper && effectiveRole === 'OPERATOR' && !form.stationId) {
      setError('Debes asignar una estación a los operadores.');
      return;
    }

    try {
      setSaving(true);
      if (editingId) {
        const updated = await UserService.updateUser(editingId, {
          fullName: form.fullName.trim(),
          password: form.password.trim() ? form.password : undefined,
          role: effectiveRole,
          stationId: editingTargetIsSuper || effectiveRole === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.id === editingId
              ? {
                  ...u,
                  ...updated,
                  activeSessionsCount:
                    updated.activeSessionsCount ?? (updated.active ? u.activeSessionsCount : 0),
                }
              : u
          )
        );
        setNotice('Usuario actualizado correctamente.');
        if (expandedUserId === editingId && (!form.active || form.password.trim())) {
          void loadUserSessions(editingId);
        }
      } else {
        const created = await UserService.createUser({
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          password: form.password,
          role: effectiveRole,
          stationId: effectiveRole === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
        setUsers((prev) => [{ ...created, activeSessionsCount: 0 }, ...prev]);
        setNotice('Usuario creado correctamente.');
      }
      setShowForm(false);
    } catch (err: unknown) {
      setError(extractApiError(err, 'Error guardando usuario.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (u: UserDTO) => {
    if (deletingId) return;
    if (!window.confirm(`¿Eliminar el usuario "${u.username}"?`)) return;
    setError(null);
    setNotice(null);
    setDeletingId(u.id);
    try {
      await UserService.deleteUser(u.id);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      if (expandedUserId === u.id) setExpandedUserId(null);
      setNotice(`Usuario ${u.username} eliminado.`);
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo eliminar el usuario.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleRevokeAll = async (u: UserDTO) => {
    if (revokingUserId) return;
    if (!window.confirm(`¿Cerrar todas las sesiones activas de "${u.username}"?`)) return;
    setError(null);
    setNotice(null);
    setRevokingUserId(u.id);
    try {
      const count = await UserService.revokeAllSessions(u.id);
      setUsers((prev) =>
        prev.map((item) => (item.id === u.id ? { ...item, activeSessionsCount: 0 } : item))
      );
      setSessionsByUser((prev) => {
        const existing = prev[u.id];
        if (!existing) return prev;
        return {
          ...prev,
          [u.id]: existing.map((s) =>
            s.isActive
              ? { ...s, isActive: false, status: 'REVOCADA', revokeReason: 'ADMIN_REVOKED' }
              : s
          ),
        };
      });
      setNotice(
        count > 0
          ? `Se cerraron ${count} sesión(es) activa(s) de ${u.username}.`
          : `${u.username} no tenía sesiones activas.`
      );
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudieron cerrar las sesiones.'));
    } finally {
      setRevokingUserId(null);
    }
  };

  const handleRevokeSingle = async (userId: string, sessionId: string) => {
    if (revokingSessionId) return;
    setError(null);
    setNotice(null);
    setRevokingSessionId(sessionId);
    try {
      await UserService.revokeSingleSession(userId, sessionId);
      setSessionsByUser((prev) => ({
        ...prev,
        [userId]: (prev[userId] ?? []).map((s) =>
          s.id === sessionId
            ? { ...s, isActive: false, status: 'REVOCADA', revokeReason: 'ADMIN_REVOKED' }
            : s
        ),
      }));
      setUsers((prev) =>
        prev.map((item) =>
          item.id === userId
            ? { ...item, activeSessionsCount: Math.max(0, (item.activeSessionsCount || 0) - 1) }
            : item
        )
      );
      setNotice('Sesión revocada correctamente.');
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo revocar la sesión.'));
    } finally {
      setRevokingSessionId(null);
    }
  };

  const hasActiveFilters = Boolean(roleFilter || stationFilter);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader
        title="Usuarios"
        icon={Users}
        count={users.length}
        actions={
          <button
            type="button"
            onClick={openNew}
            className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            {isSuperAdmin ? 'Nuevo Usuario' : 'Nuevo Operador'}
          </button>
        }
      />

      {/* Barra de estado compacta (~42px) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 min-h-[42px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Monitor className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--color-text-primary)] font-mono tabular-nums">
            Usuarios activos: {totalActiveUsers} / {users.length}
          </span>
        </div>
        <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)] tabular-nums">
          Sesiones activas: {totalActiveSessions}
        </span>
      </div>

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {editingId
                ? 'Editar Usuario'
                : isSuperAdmin
                ? 'Registrar Usuario'
                : 'Registrar Operador'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-[var(--color-text-secondary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {!editingId && (
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Usuario *
                </label>
                <input
                  type="text"
                  autoFocus
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                autoFocus={Boolean(editingId)}
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                {editingId ? 'Nueva Contraseña (opcional)' : 'Contraseña (mín. 6 caracteres) *'}
              </label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>

            {isSuperAdmin && !editingTargetIsSuper && (
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Perfil *
                </label>
                <select
                  value={form.role}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, role: e.target.value as '' | 'ADMIN' | 'OPERATOR' }))
                  }
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                >
                  <option value="" className="bg-white dark:bg-[#18181b]" />
                  <option value="OPERATOR" className="bg-white dark:bg-[#18181b]">
                    Operador de Estación
                  </option>
                  <option value="ADMIN" className="bg-white dark:bg-[#18181b]">
                    Administrador (solo consulta)
                  </option>
                </select>
              </div>
            )}

            {!editingTargetIsSuper && (!isSuperAdmin || form.role === 'OPERATOR') && (
              <StationSelect
                label="Estación Asignada"
                required
                value={form.stationId}
                onChange={(val) => setForm((p) => ({ ...p, stationId: val }))}
                stations={stations}
              />
            )}

            {!editingTargetIsSuper && (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                    className="accent-[var(--color-accent)] w-4 h-4"
                  />
                  Usuario activo
                </label>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
            >
              {saving ? <Spinner size="xs" /> : <Check className="w-4 h-4" />}
              {saving ? 'Guardando...' : 'Guardar Usuario'}
            </button>
          </div>
        </form>
      )}

      {/* Filtros (sin defaults ni hints) */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        {isSuperAdmin && (
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
              Perfil
            </label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
            >
              <option value="" className="bg-white dark:bg-[#18181b]" />
              <option value="SUPER_ADMIN" className="bg-white dark:bg-[#18181b]">
                Ingeniero
              </option>
              <option value="ADMIN" className="bg-white dark:bg-[#18181b]">
                Administrador
              </option>
              <option value="OPERATOR" className="bg-white dark:bg-[#18181b]">
                Operador
              </option>
            </select>
          </div>
        )}

        <StationSelect
          label="Estación"
          value={stationFilter}
          onChange={setStationFilter}
          stations={stations}
        />

        {hasActiveFilters && (
          <div>
            <button
              type="button"
              onClick={() => {
                setRoleFilter('');
                setStationFilter('');
              }}
              className="h-10 px-3 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer w-full sm:w-auto"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
        {loading ? (
          <div className="py-10 flex justify-center">
            <LoadingState variant="inline" label="Cargando usuarios..." />
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            dashed={false}
            message="No hay usuarios para este filtro."
            className="border-0 rounded-none"
          />
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Usuario</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Nombre</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Perfil</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Estación</th>
                  <th className="py-3 px-4 font-bold text-center whitespace-nowrap">Estado</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Sesiones</th>
                  <th className="py-3 px-4 font-bold whitespace-nowrap">Último Acceso</th>
                  <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredUsers.map((u) => {
                  const isSuper = u.role === 'SUPER_ADMIN';
                  const isAdm = u.role === 'ADMIN';
                  const isExpanded = expandedUserId === u.id;
                  const userSessions = sessionsByUser[u.id] ?? [];
                  const isLoadingSess = loadingSessionsFor === u.id;
                  const isRevokingAll = revokingUserId === u.id;
                  const isDeletingThis = deletingId === u.id;

                  return (
                    <Fragment key={u.id}>
                      <tr
                        onClick={() => toggleExpandUser(u.id)}
                        className="hover:bg-[var(--color-surface-hover)] cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                          {u.username}
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                          {u.fullName || '—'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                            {isSuper ? (
                              <Wrench className="w-3 h-3" />
                            ) : isAdm ? (
                              <Shield className="w-3 h-3" />
                            ) : (
                              <Building2 className="w-3 h-3" />
                            )}
                            {formatRoleLabel(u.role)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                          {isSuper || isAdm ? 'Todas' : u.station ? u.station.name : '—'}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                              u.active
                                ? 'bg-[var(--color-alert-green-bg)] text-[var(--color-alert-green-text)] border-[var(--color-alert-green-border)]'
                                : 'bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
                            }`}
                          >
                            {u.active ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              u.activeSessionsCount > 0
                                ? 'text-[var(--color-accent)]'
                                : 'text-[var(--color-text-secondary)]'
                            }
                          >
                            {u.activeSessionsCount}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                          {formatDate(u.lastLoginAt)}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => toggleExpandUser(u.id)}
                              className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] cursor-pointer"
                              title="Ver actividad y sesiones"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {u.activeSessionsCount > 0 && u.id !== currentUser?.id && (
                              <button
                                type="button"
                                disabled={revokingUserId !== null}
                                onClick={() => void handleRevokeAll(u)}
                                className="p-1.5 rounded text-[var(--color-alert-yellow-text)] hover:bg-[var(--color-alert-yellow-bg)] cursor-pointer disabled:opacity-50"
                                title="Cerrar sesiones activas"
                              >
                                {isRevokingAll ? (
                                  <Spinner size="xs" />
                                ) : (
                                  <LogOut className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEdit(u)}
                              className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                              title="Editar Usuario"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {!isSuper && u.id !== currentUser?.id && (
                              <button
                                type="button"
                                disabled={deletingId !== null}
                                onClick={() => void handleDelete(u)}
                                className="p-1.5 text-[var(--color-alert-red-text)] cursor-pointer disabled:opacity-50"
                                title="Eliminar Usuario"
                              >
                                {isDeletingThis ? (
                                  <Spinner size="xs" />
                                ) : (
                                  <Trash2 className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-[var(--color-canvas)]">
                          <td colSpan={8} className="p-4">
                            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md overflow-hidden space-y-3 p-4">
                              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)] text-xs">
                                <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                                  <span>Creado: {formatDate(u.createdAt)}</span>
                                  <span>
                                    Cambio de clave:{' '}
                                    {u.passwordUpdatedAt
                                      ? formatDate(u.passwordUpdatedAt)
                                      : 'Sin registrar'}
                                  </span>
                                  <span>Última actividad: {formatTime(u.lastActivityAt)}</span>
                                </div>
                                {u.activeSessionsCount > 0 && u.id !== currentUser?.id && (
                                  <button
                                    type="button"
                                    disabled={revokingUserId !== null}
                                    onClick={() => void handleRevokeAll(u)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded border border-[var(--color-alert-red-border)] bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] cursor-pointer disabled:opacity-50"
                                  >
                                    {isRevokingAll ? (
                                      <Spinner size="xs" />
                                    ) : (
                                      <LogOut className="w-3.5 h-3.5" />
                                    )}
                                    {isRevokingAll
                                      ? 'Cerrando...'
                                      : 'Cerrar todas las sesiones'}
                                  </button>
                                )}
                              </div>

                              {isLoadingSess ? (
                                <div className="py-5 flex justify-center">
                                  <LoadingState
                                    variant="inline"
                                    label="Cargando historial de sesiones..."
                                  />
                                </div>
                              ) : userSessions.length === 0 ? (
                                <div className="py-4 text-center text-xs font-mono text-[var(--color-text-secondary)]">
                                  Este usuario aún no registra sesiones.
                                </div>
                              ) : (
                                <div className="overflow-x-auto w-full">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                                        <th className="py-2 px-3 font-bold">Estado</th>
                                        <th className="py-2 px-3 font-bold">Fecha</th>
                                        <th className="py-2 px-3 font-bold">Inicio</th>
                                        <th className="py-2 px-3 font-bold">Últ. Actividad</th>
                                        <th className="py-2 px-3 font-bold">Dispositivo</th>
                                        <th className="py-2 px-3 font-bold">IP</th>
                                        <th className="py-2 px-3 font-bold">Motivo</th>
                                        <th className="py-2 px-3 font-bold text-right">Acción</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                                      {userSessions.map((s) => {
                                        const isRevokingThis = revokingSessionId === s.id;
                                        return (
                                          <tr key={s.id}>
                                            <td className="py-2 px-3 font-sans whitespace-nowrap">
                                              <span
                                                className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                                                  s.isActive
                                                    ? 'bg-[var(--color-alert-green-bg)] text-[var(--color-alert-green-text)] border-[var(--color-alert-green-border)]'
                                                    : 'bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
                                                }`}
                                              >
                                                {s.isActive
                                                  ? 'Activa'
                                                  : s.status === 'EXPIRADA'
                                                  ? 'Expirada'
                                                  : 'Revocada'}
                                              </span>
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-primary)] whitespace-nowrap">
                                              {formatDate(s.createdAt)}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {formatTime(s.createdAt)}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {formatTime(s.lastActivityAt)}
                                            </td>
                                            <td className="py-2 px-3 font-sans text-[var(--color-text-primary)] whitespace-nowrap">
                                              {s.deviceLabel || 'Desconocido'}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {s.ipAddress || '—'}
                                            </td>
                                            <td className="py-2 px-3 font-sans text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {s.isActive
                                                ? 'En curso'
                                                : formatRevokeReason(s.revokeReason)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-sans whitespace-nowrap">
                                              {s.isActive ? (
                                                <button
                                                  type="button"
                                                  disabled={revokingSessionId !== null}
                                                  onClick={() =>
                                                    void handleRevokeSingle(u.id, s.id)
                                                  }
                                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-[var(--color-alert-red-border)] bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] cursor-pointer disabled:opacity-50"
                                                >
                                                  {isRevokingThis && <Spinner size="xs" />}
                                                  <span>
                                                    {isRevokingThis ? 'Revocando...' : 'Revocar'}
                                                  </span>
                                                </button>
                                              ) : (
                                                '—'
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
