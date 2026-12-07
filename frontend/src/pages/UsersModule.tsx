import { Fragment, useState, useEffect, useMemo } from 'react';
import {
  Users,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  AlertCircle,
  Shield,
  Building2,
  ChevronDown,
  ChevronRight,
  LogOut,
  Monitor,
  Wrench,
} from 'lucide-react';
import { UserDTO, UserService, UserSessionDTO } from '../core/api/user.service';
import { StationDTO, StationService } from '../core/api/station.service';
import { useAuth } from '../context/AuthContext';
import { LoadingState } from '../components/LoadingState';

function formatRoleLabel(role: string): string {
  const upper = role.toUpperCase();
  if (upper === 'SUPER_ADMIN') return 'Ingeniero';
  if (upper === 'ADMIN') return 'Administrador';
  return 'Operador';
}

function formatRevokeReason(reason?: string | null, isActive?: boolean): string {
  if (isActive) return 'En curso';
  switch (reason) {
    case 'LOGOUT':
      return 'Cierre manual';
    case 'IDLE_TIMEOUT':
      return 'Inactividad (30 min)';
    case 'ABSOLUTE_TIMEOUT':
      return 'Fin de turno (8 h)';
    case 'ADMIN_REVOKED':
      return 'Revocada';
    case 'PASSWORD_CHANGED':
      return 'Cambio de clave';
    case 'USER_DISABLED':
      return 'Usuario inactivo';
    case 'TOKEN_REUSE':
      return 'Alerta seguridad';
    default:
      return 'Expirada';
  }
}

export default function UsersModule() {
  const { isSuperAdmin, user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filtros (arrancan vacíos y sin hints)
  const [roleFilter, setRoleFilter] = useState('');
  const [stationFilter, setStationFilter] = useState('');

  // Detalle expandible de sesiones por usuario (carga bajo demanda)
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [sessionsByUser, setSessionsByUser] = useState<Record<string, UserSessionDTO[]>>({});
  const [loadingSessionsFor, setLoadingSessionsFor] = useState<string | null>(null);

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

  const loadData = async () => {
    try {
      setLoading(true);
      const [uList, stList] = await Promise.all([
        UserService.getUsers(),
        StationService.getStations(),
      ]);
      setUsers(uList);
      setStations(stList);
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Error cargando usuarios y estaciones');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const loadUserSessions = async (userId: string) => {
    try {
      setLoadingSessionsFor(userId);
      const list = await UserService.getUserSessions(userId);
      setSessionsByUser((prev) => ({ ...prev, [userId]: list }));
    } catch {
      setError('No se pudo cargar el historial de sesiones del usuario.');
    } finally {
      setLoadingSessionsFor(null);
    }
  };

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

  const totalActiveUsers = useMemo(() => users.filter((u) => u.active).length, [users]);
  const totalActiveSessions = useMemo(
    () => users.reduce((acc, u) => acc + (u.activeSessionsCount || 0), 0),
    [users]
  );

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

  const handleSave = async () => {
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
      if (editingId) {
        await UserService.updateUser(editingId, {
          fullName: form.fullName.trim(),
          password: form.password.trim() ? form.password : undefined,
          role: effectiveRole,
          stationId: editingTargetIsSuper || effectiveRole === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
        setNotice('Usuario actualizado correctamente.');
      } else {
        await UserService.createUser({
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          password: form.password,
          role: effectiveRole,
          stationId: effectiveRole === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
        setNotice('Usuario creado correctamente.');
      }
      setShowForm(false);
      await loadData();
      if (expandedUserId) {
        void loadUserSessions(expandedUserId);
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando usuario');
    }
  };

  const handleDelete = async (u: UserDTO) => {
    if (!window.confirm(`¿Eliminar el usuario "${u.username}"?`)) return;
    try {
      setError(null);
      setNotice(null);
      await UserService.deleteUser(u.id);
      if (expandedUserId === u.id) setExpandedUserId(null);
      await loadData();
      setNotice(`Usuario ${u.username} eliminado.`);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'No se pudo eliminar el usuario');
    }
  };

  const handleRevokeAll = async (u: UserDTO) => {
    if (!window.confirm(`¿Cerrar todas las sesiones activas de "${u.username}"?`)) return;
    try {
      setError(null);
      const count = await UserService.revokeAllSessions(u.id);
      setNotice(
        count > 0
          ? `Se cerraron ${count} sesión(es) activa(s) de ${u.username}.`
          : `${u.username} no tenía sesiones activas.`
      );
      await loadData();
      if (expandedUserId === u.id) {
        await loadUserSessions(u.id);
      }
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'No se pudieron cerrar las sesiones');
    }
  };

  const handleRevokeSingle = async (userId: string, sessionId: string) => {
    try {
      setError(null);
      await UserService.revokeSingleSession(userId, sessionId);
      setNotice('Sesión revocada correctamente.');
      await Promise.all([loadData(), loadUserSessions(userId)]);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'No se pudo revocar la sesión');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-5 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
            <Users className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          </div>
          <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
            Usuarios
          </h1>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          {isSuperAdmin ? 'Nuevo Usuario' : 'Nuevo Operador'}
        </button>
      </div>

      {/* Barra de estado compacta (~40px) */}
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

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="p-3 bg-[var(--color-alert-green-bg)] border border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {showForm && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {editingId ? 'Editar Usuario' : isSuperAdmin ? 'Registrar Usuario' : 'Registrar Operador'}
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
                  value={form.username}
                  onChange={(e) => setForm((p) => ({ ...p, username: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Nombre Completo *
              </label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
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
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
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
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded"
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
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Estación Asignada *
                </label>
                <select
                  value={form.stationId}
                  onChange={(e) => setForm((p) => ({ ...p, stationId: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded"
                >
                  <option value="" className="bg-white dark:bg-[#18181b]" />
                  {stations.map((st) => (
                    <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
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
              className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer w-full sm:w-auto"
            >
              <Check className="w-4 h-4" />
              Guardar Usuario
            </button>
          </div>
        </div>
      )}

      {/* Filtros (sin defaults ni hints) */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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

        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
            Estación
          </label>
          <select
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          >
            <option value="" className="bg-white dark:bg-[#18181b]" />
            {stations.map((st) => (
              <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                {st.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
        {loading ? (
          <div className="py-10 flex justify-center">
            <LoadingState variant="inline" label="Cargando usuarios..." />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-[var(--color-text-secondary)]">
            No hay usuarios para este filtro.
          </div>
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
                  const lastLoginText = u.lastLoginAt
                    ? new Date(u.lastLoginAt).toLocaleDateString()
                    : '—';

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
                          {lastLoginText}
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
                                onClick={() => void handleRevokeAll(u)}
                                className="p-1.5 rounded text-[var(--color-alert-yellow-text)] hover:bg-[var(--color-alert-yellow-bg)] cursor-pointer"
                                title="Cerrar sesiones activas"
                              >
                                <LogOut className="w-3.5 h-3.5" />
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
                                onClick={() => void handleDelete(u)}
                                className="p-1.5 text-[var(--color-alert-red-text)] cursor-pointer"
                                title="Eliminar Usuario"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
                                  <span>
                                    Creado: {new Date(u.createdAt).toLocaleDateString()}
                                  </span>
                                  <span>
                                    Cambio de clave:{' '}
                                    {u.passwordUpdatedAt
                                      ? new Date(u.passwordUpdatedAt).toLocaleDateString()
                                      : 'Sin registrar'}
                                  </span>
                                  <span>
                                    Última actividad:{' '}
                                    {u.lastActivityAt
                                      ? new Date(u.lastActivityAt).toLocaleTimeString([], {
                                          hour: '2-digit',
                                          minute: '2-digit',
                                        })
                                      : '—'}
                                  </span>
                                </div>
                                {u.activeSessionsCount > 0 && u.id !== currentUser?.id && (
                                  <button
                                    type="button"
                                    onClick={() => void handleRevokeAll(u)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded border border-[var(--color-alert-red-border)] bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] cursor-pointer"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                    Cerrar todas las sesiones
                                  </button>
                                )}
                              </div>

                              {isLoadingSess ? (
                                <div className="py-5 flex justify-center">
                                  <LoadingState variant="inline" label="Cargando historial de sesiones..." />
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
                                    <tbody className="divide-y divide-[var(--color-border)] font-mono">
                                      {userSessions.map((s) => {
                                        const created = new Date(s.createdAt);
                                        const lastAct = new Date(s.lastActivityAt);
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
                                            <td className="py-2 px-3 text-[var(--color-text-primary)] whitespace-nowrap tabular-nums">
                                              {created.toLocaleDateString()}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                                              {created.toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                              })}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                                              {lastAct.toLocaleTimeString([], {
                                                hour: '2-digit',
                                                minute: '2-digit',
                                              })}
                                            </td>
                                            <td className="py-2 px-3 font-sans text-[var(--color-text-primary)] whitespace-nowrap">
                                              {s.deviceLabel || 'Desconocido'}
                                            </td>
                                            <td className="py-2 px-3 text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {s.ipAddress || '—'}
                                            </td>
                                            <td className="py-2 px-3 font-sans text-[var(--color-text-secondary)] whitespace-nowrap">
                                              {formatRevokeReason(s.revokeReason, s.isActive)}
                                            </td>
                                            <td className="py-2 px-3 text-right font-sans whitespace-nowrap">
                                              {s.isActive ? (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleRevokeSingle(u.id, s.id)}
                                                  className="px-2.5 py-1 text-[11px] font-semibold rounded border border-[var(--color-alert-red-border)] bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] cursor-pointer"
                                                >
                                                  Revocar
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
