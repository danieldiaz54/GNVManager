import { useState, useEffect } from 'react';
import { Users, Plus, Edit2, Trash2, Check, X, AlertCircle, Shield, Building2 } from 'lucide-react';
import { UserDTO, UserService } from '../core/api/user.service';
import { StationDTO, StationService } from '../core/api/station.service';

export default function UsersModule() {
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    username: '',
    fullName: '',
    password: '',
    role: 'STATION_USER' as 'ADMIN' | 'STATION_USER',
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

  const openNew = () => {
    setEditingId(null);
    setForm({
      username: '',
      fullName: '',
      password: '',
      role: 'STATION_USER',
      stationId: stations[0]?.id ?? '',
      active: true,
    });
    setError(null);
    setShowForm(true);
  };

  const openEdit = (u: UserDTO) => {
    setEditingId(u.id);
    const normalizedRole = u.role.toUpperCase() === 'ADMIN' ? 'ADMIN' : 'STATION_USER';
    setForm({
      username: u.username,
      fullName: u.fullName ?? '',
      password: '',
      role: normalizedRole,
      stationId: u.stationId ?? stations[0]?.id ?? '',
      active: u.active,
    });
    setError(null);
    setShowForm(true);
  };

  const handleSave = async () => {
    setError(null);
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
    if (form.role === 'STATION_USER' && !form.stationId) {
      setError('Debes seleccionar una estación para los usuarios de estación.');
      return;
    }

    try {
      if (editingId) {
        await UserService.updateUser(editingId, {
          fullName: form.fullName.trim(),
          password: form.password.trim() ? form.password : undefined,
          role: form.role,
          stationId: form.role === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
      } else {
        await UserService.createUser({
          username: form.username.trim(),
          fullName: form.fullName.trim(),
          password: form.password,
          role: form.role,
          stationId: form.role === 'ADMIN' ? null : form.stationId,
          active: form.active,
        });
      }
      setShowForm(false);
      await loadData();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando usuario');
    }
  };

  const handleDelete = async (u: UserDTO) => {
    if (!window.confirm(`¿Eliminar el usuario "${u.username}"?`)) return;
    try {
      await UserService.deleteUser(u.id);
      await loadData();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'No se pudo eliminar el usuario');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
            <Users className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              Usuarios y Accesos
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-bold">
              {users.length}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          Nuevo Usuario
        </button>
      </div>

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {editingId ? `Editar Usuario (${form.username})` : 'Crear Usuario'}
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
                  placeholder="Ej: lamota_admin"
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
                placeholder="Ej: Margarita Pérez"
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                {editingId ? 'Nueva Contraseña (opcional)' : 'Contraseña *'}
              </label>
              <input
                type="password"
                value={form.password}
                onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                placeholder={editingId ? 'Dejar vacío para mantener' : 'Mínimo 6 caracteres'}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Tipo de Usuario *
              </label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm((p) => ({ ...p, role: e.target.value as 'ADMIN' | 'STATION_USER' }))
                }
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded"
              >
                <option value="STATION_USER" className="bg-white dark:bg-[#18181b]">
                  Usuario de Estación
                </option>
                <option value="ADMIN" className="bg-white dark:bg-[#18181b]">
                  Administrador (acceso total)
                </option>
              </select>
            </div>

            {form.role === 'STATION_USER' && (
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Estación Asignada *
                </label>
                <select
                  value={form.stationId}
                  onChange={(e) => setForm((p) => ({ ...p, stationId: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded"
                >
                  <option value="" className="bg-white dark:bg-[#18181b]">
                    Selecciona estación...
                  </option>
                  {stations.map((st) => (
                    <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                      {st.name} ({st.stationType})
                    </option>
                  ))}
                </select>
              </div>
            )}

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

      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-xs text-[var(--color-text-secondary)]">
            Cargando usuarios...
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-3 px-4 font-bold">Usuario</th>
                  <th className="py-3 px-4 font-bold">Nombre</th>
                  <th className="py-3 px-4 font-bold">Perfil</th>
                  <th className="py-3 px-4 font-bold">Estación Asignada</th>
                  <th className="py-3 px-4 font-bold text-center">Estado</th>
                  <th className="py-3 px-4 font-bold text-center w-24">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {users.map((u) => {
                  const isAdm = u.role.toUpperCase() === 'ADMIN';
                  return (
                    <tr key={u.id} className="hover:bg-[var(--color-surface-hover)]">
                      <td className="py-3 px-4 font-semibold text-[var(--color-text-primary)]">
                        {u.username}
                      </td>
                      <td className="py-3 px-4 text-[var(--color-text-secondary)]">
                        {u.fullName || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                          {isAdm ? <Shield className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                          {isAdm ? 'Administrador' : 'Estación'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-[var(--color-text-primary)]">
                        {isAdm
                          ? 'Todas las estaciones'
                          : u.station
                          ? `${u.station.name} (${u.station.stationType})`
                          : 'Sin asignar'}
                      </td>
                      <td className="py-3 px-4 text-center">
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
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(u)}
                            className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                            title="Editar Usuario"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(u)}
                            className="p-1.5 text-[var(--color-alert-red-text)] cursor-pointer"
                            title="Eliminar Usuario"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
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
