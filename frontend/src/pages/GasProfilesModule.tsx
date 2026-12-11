import { useState, useEffect, useMemo } from 'react';
import { thermodynamicsService, GasProfileDTO } from '../core/api/thermodynamic.service';
import { extractApiError } from '../core/utils/apiError';
import { scrollMainTop } from '../core/utils/dom';
import { LoadingState, Spinner } from '../components/LoadingState';
import { PageHeader } from '../components/ui/PageHeader';
import { AlertBanner } from '../components/ui/AlertBanner';
import { SearchInput } from '../components/ui/SearchInput';
import { NumericInput } from '../components/ui/NumericInput';
import { EmptyState } from '../components/ui/EmptyState';
import { Plus, Check, X, Flame, Edit2, Trash2 } from 'lucide-react';

interface GasProfileFormState {
  name: string;
  molarMass: string;
  criticalPressure: string;
  criticalTemperature: string;
  compressibilityFactor: string;
}

const EMPTY_FORM: GasProfileFormState = {
  name: '',
  molarMass: '',
  criticalPressure: '',
  criticalTemperature: '',
  compressibilityFactor: '',
};

export default function GasProfilesModule() {
  const [profiles, setProfiles] = useState<GasProfileDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState<GasProfileFormState>(EMPTY_FORM);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const data = await thermodynamicsService.getGasProfiles();
        if (active) {
          setProfiles(data);
          setError(null);
        }
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error al consultar las fuentes de gas.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => p.name.toLowerCase().includes(q));
  }, [profiles, searchQuery]);

  const handleCreateNew = () => {
    setFormData(EMPTY_FORM);
    setFormError(null);
    setError(null);
    setNotice(null);
    setIsCreating(true);
    setEditingId(null);
    scrollMainTop();
  };

  const handleEdit = (profile: GasProfileDTO) => {
    setFormData({
      name: profile.name,
      molarMass: profile.molarMass ? String(profile.molarMass) : '',
      criticalPressure: profile.criticalPressure ? String(profile.criticalPressure) : '',
      criticalTemperature: profile.criticalTemperature ? String(profile.criticalTemperature) : '',
      compressibilityFactor: profile.compressibilityFactor
        ? String(profile.compressibilityFactor)
        : '',
    });
    setFormError(null);
    setError(null);
    setNotice(null);
    setEditingId(profile.id);
    setIsCreating(false);
    scrollMainTop();
  };

  const handleDelete = async (id: string, name: string) => {
    if (deletingId) return;
    if (!window.confirm(`¿Estás seguro de que deseas eliminar la fuente de gas "${name}"?`)) return;
    setError(null);
    setNotice(null);
    setDeletingId(id);
    try {
      await thermodynamicsService.deleteGasProfile(id);
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      setNotice(`Fuente de gas "${name}" eliminada.`);
    } catch (err: unknown) {
      setError(
        extractApiError(
          err,
          'No se pudo eliminar la fuente de gas. Puede estar en uso en operaciones registradas.'
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = formData.name.trim();
    const molarMass = parseFloat(formData.molarMass);
    const criticalPressure = parseFloat(formData.criticalPressure);
    const criticalTemperature = parseFloat(formData.criticalTemperature);
    const zFactor = parseFloat(formData.compressibilityFactor);

    if (!trimmedName) {
      setFormError('El nombre de la fuente de gas es obligatorio.');
      return;
    }
    if (
      !Number.isFinite(molarMass) ||
      molarMass <= 0 ||
      !Number.isFinite(criticalPressure) ||
      criticalPressure <= 0 ||
      !Number.isFinite(criticalTemperature) ||
      criticalTemperature <= 0
    ) {
      setFormError('Masa molar, presión crítica y temperatura crítica deben ser mayores a 0.');
      return;
    }

    const payload: Omit<GasProfileDTO, 'id'> = {
      name: trimmedName,
      molarMass,
      criticalPressure,
      criticalTemperature,
      compressibilityFactor: Number.isFinite(zFactor) && zFactor > 0 ? zFactor : null,
    };

    try {
      setSaving(true);
      setFormError(null);
      setError(null);
      if (isCreating) {
        const created = await thermodynamicsService.createGasProfile(payload);
        setProfiles((prev) => [created, ...prev]);
        setNotice(`Fuente de gas "${created.name}" registrada.`);
      } else if (editingId) {
        const updated = await thermodynamicsService.updateGasProfile(editingId, payload);
        setProfiles((prev) => prev.map((p) => (p.id === editingId ? updated : p)));
        setNotice(`Fuente de gas "${updated.name}" actualizada.`);
      }
      setIsCreating(false);
      setEditingId(null);
    } catch (err: unknown) {
      setFormError(extractApiError(err, 'Error al guardar la fuente de gas.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setFormError(null);
    setIsCreating(false);
    setEditingId(null);
  };

  const renderNumberInput = (
    label: string,
    field: keyof Omit<GasProfileFormState, 'name'>,
    required = true
  ) => (
    <div>
      <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
        {label} {required && <span className="text-[var(--color-accent)]">*</span>}
      </label>
      <NumericInput
        value={formData[field]}
        onChange={(val) => setFormData((prev) => ({ ...prev, [field]: val }))}
        ariaLabel={label}
      />
    </div>
  );

  const isFormOpen = isCreating || Boolean(editingId);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader
        title="Fuentes de Gas"
        icon={Flame}
        count={profiles.length}
        actions={
          !isFormOpen ? (
            <button
              type="button"
              onClick={handleCreateNew}
              className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer transition-colors w-full sm:w-auto shadow-xs"
            >
              <Plus className="w-4 h-4 stroke-[2px]" />
              Nueva Fuente de Gas
            </button>
          ) : undefined
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {isFormOpen && (
        <form
          onSubmit={handleSave}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-6 space-y-6 shadow-xs"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
            <h3 className="text-base font-sans font-semibold text-[var(--color-text-primary)]">
              {isCreating ? 'Registrar Nueva Fuente de Gas' : 'Editar Fuente de Gas'}
            </h3>
            <button
              type="button"
              onClick={handleCancel}
              className="p-1 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {formError && <AlertBanner variant="error" message={formError} />}

          <div>
            <h4 className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider mb-3 pb-1 border-b border-[var(--color-border)]">
              Parámetros de Cálculo Directo
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
                  Nombre de la Fuente <span className="text-[var(--color-accent)]">*</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={formData.name}
                  onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] font-sans text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                />
              </div>
              {renderNumberInput('Masa Molar (g/mol)', 'molarMass', true)}
              {renderNumberInput('Presión Crítica (bar)', 'criticalPressure', true)}
              {renderNumberInput('Temp. Crítica (K)', 'criticalTemperature', true)}
              {renderNumberInput('Factor Z Estándar', 'compressibilityFactor', false)}
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-4 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 min-h-[40px] text-xs font-bold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer transition-colors shadow-xs w-full sm:w-auto disabled:opacity-50"
            >
              {saving ? <Spinner size="xs" /> : <Check className="w-4 h-4" />}
              {saving ? 'Guardando...' : 'Guardar Fuente de Gas'}
            </button>
          </div>
        </form>
      )}

      {!isFormOpen && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Listado de Fuentes
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-bold tabular-nums">
              {filteredProfiles.length} {filteredProfiles.length === 1 ? 'fuente' : 'fuentes'}
            </span>
          </div>

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            ariaLabel="Buscar fuente de gas"
            className="w-full sm:w-64"
          />
        </div>
      )}

      {!isFormOpen && (
        <div>
          {loading ? (
            <LoadingState variant="panel" label="Cargando fuentes de gas..." />
          ) : profiles.length === 0 ? (
            <EmptyState message="No hay fuentes de gas registradas en el sistema." />
          ) : filteredProfiles.length === 0 ? (
            <EmptyState
              message={`No se encontraron fuentes de gas coincidentes con "${searchQuery}".`}
              action={
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-[var(--color-accent)] font-semibold hover:underline cursor-pointer"
                >
                  Limpiar búsqueda
                </button>
              }
            />
          ) : (
            <div className="w-full overflow-x-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xs">
              <table className="w-full text-left border-collapse text-xs font-sans">
                <thead>
                  <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <th className="py-3 px-5 font-bold">Fuente de Gas</th>
                    <th className="py-3 px-4 font-bold text-right">Masa Molar (g/mol)</th>
                    <th className="py-3 px-4 font-bold text-right">Presión Crítica (bar)</th>
                    <th className="py-3 px-4 font-bold text-right">Temp. Crítica (K)</th>
                    <th className="py-3 px-4 font-bold text-right">Factor Z Estándar</th>
                    <th className="py-3 px-5 font-bold text-center w-24">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                  {filteredProfiles.map((profile) => {
                    const isDeletingThis = deletingId === profile.id;
                    return (
                      <tr
                        key={profile.id}
                        className="hover:bg-[var(--color-surface-hover)] transition-colors"
                      >
                        <td className="py-3.5 px-5 font-sans font-medium text-sm text-[var(--color-text-primary)] whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <Flame className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                            <span>{profile.name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                          {profile.molarMass.toFixed(4)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)] whitespace-nowrap">
                          {profile.criticalPressure.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)] whitespace-nowrap">
                          {profile.criticalTemperature.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--color-accent)] font-semibold whitespace-nowrap">
                          {profile.compressibilityFactor
                            ? profile.compressibilityFactor.toFixed(6)
                            : 'Automático'}
                        </td>
                        <td className="py-3.5 px-5 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleEdit(profile)}
                              className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-canvas)] transition-colors cursor-pointer"
                              title="Editar Fuente de Gas"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId !== null}
                              onClick={() => void handleDelete(profile.id, profile.name)}
                              className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] transition-colors cursor-pointer disabled:opacity-50"
                              title="Eliminar Fuente de Gas"
                            >
                              {isDeletingThis ? (
                                <Spinner size="xs" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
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
      )}
    </div>
  );
}
