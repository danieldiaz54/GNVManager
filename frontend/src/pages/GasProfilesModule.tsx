import { useState, useEffect, useMemo } from 'react';
import { thermodynamicsService, GasProfileDTO } from '../core/api/thermodynamic.service';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';
import {
  Plus,
  Search,
  Check,
  X,
  AlertCircle,
  Flame,
  Edit2,
  Trash2,
  Calculator
} from 'lucide-react';

interface GasProfileFormState {
  name: string;
  molarMass: string;
  criticalPressure: string;
  criticalTemperature: string;
  compressibilityFactor: string;
  specificGravity: string;
}

const EMPTY_FORM: GasProfileFormState = {
  name: '',
  molarMass: '',
  criticalPressure: '',
  criticalTemperature: '',
  compressibilityFactor: '',
  specificGravity: '',
};

export default function GasProfilesModule() {
  const [profiles, setProfiles] = useState<GasProfileDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formData, setFormData] = useState<GasProfileFormState>(EMPTY_FORM);

  const fetchProfiles = async () => {
    try {
      setLoading(true);
      const data = await thermodynamicsService.getGasProfiles();
      setProfiles(data);
      setError(null);
    } catch (err) {
      setError('Error al consultar las fuentes de gas');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfiles();
  }, []);

  const filteredProfiles = useMemo(() => {
    if (!searchQuery.trim()) return profiles;
    const q = searchQuery.toLowerCase();
    return profiles.filter(p => p.name.toLowerCase().includes(q));
  }, [profiles, searchQuery]);

  const handleCreateNew = () => {
    setFormData(EMPTY_FORM);
    setFormError(null);
    setIsCreating(true);
    setIsEditing(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEdit = (profile: GasProfileDTO) => {
    setFormData({
      name: profile.name,
      molarMass: profile.molarMass ? String(profile.molarMass) : '',
      criticalPressure: profile.criticalPressure ? String(profile.criticalPressure) : '',
      criticalTemperature: profile.criticalTemperature ? String(profile.criticalTemperature) : '',
      compressibilityFactor: profile.compressibilityFactor ? String(profile.compressibilityFactor) : '',
      specificGravity: profile.specificGravity ? String(profile.specificGravity) : '',
    });
    setFormError(null);
    setIsEditing(profile.id);
    setIsCreating(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar la fuente de gas "${name}"?`)) return;
    try {
      await thermodynamicsService.deleteGasProfile(id);
      await fetchProfiles();
    } catch {
      alert('No se pudo eliminar la fuente de gas. Puede que esté en uso en operaciones registradas.');
    }
  };

  const handleEstimateFromGravity = () => {
    const g = parseFloat(formData.specificGravity);
    if (!Number.isFinite(g) || g <= 0) {
      setFormError('Ingresa una gravedad específica mayor a 0 para estimar los parámetros.');
      return;
    }
    setFormError(null);
    const molarMass = (g * 28.9625).toFixed(4);
    const criticalPressure = ((756.8 - 131.0 * g - 3.6 * g * g) * 0.0689476).toFixed(2);
    const criticalTemperature = ((169.2 + 349.5 * g - 74.0 * g * g) * (5 / 9)).toFixed(2);
    setFormData(prev => ({
      ...prev,
      molarMass,
      criticalPressure,
      criticalTemperature,
    }));
  };

  const handleSave = async () => {
    const trimmedName = formData.name.trim();
    const molarMass = parseFloat(formData.molarMass);
    const criticalPressure = parseFloat(formData.criticalPressure);
    const criticalTemperature = parseFloat(formData.criticalTemperature);
    const zFactor = parseFloat(formData.compressibilityFactor);
    const gravity = parseFloat(formData.specificGravity);

    if (!trimmedName) {
      setFormError('El nombre de la fuente de gas es obligatorio.');
      return;
    }
    if (
      !Number.isFinite(molarMass) || molarMass <= 0 ||
      !Number.isFinite(criticalPressure) || criticalPressure <= 0 ||
      !Number.isFinite(criticalTemperature) || criticalTemperature <= 0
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
      specificGravity: Number.isFinite(gravity) && gravity > 0 ? gravity : null,
    };

    try {
      setFormError(null);
      if (isCreating) {
        await thermodynamicsService.createGasProfile(payload);
      } else if (isEditing) {
        await thermodynamicsService.updateGasProfile(isEditing, payload);
      }
      setIsCreating(false);
      setIsEditing(null);
      await fetchProfiles();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setFormError(apiErr.response?.data?.error || 'Error al guardar la fuente de gas');
    }
  };

  const handleCancel = () => {
    setFormError(null);
    setIsCreating(false);
    setIsEditing(null);
  };

  const renderNumberInput = (
    label: string,
    field: keyof Omit<GasProfileFormState, 'name'>,
    placeholder: string,
    required = true
  ) => (
    <div>
      <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
        {label} {required && <span className="text-[var(--color-accent)]">*</span>}
      </label>
      <input
        type="text"
        inputMode="decimal"
        value={formData[field]}
        placeholder={placeholder}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const sanitized = sanitizeDecimalInput(e.target.value);
          setFormData(prev => ({
            ...prev,
            [field]: sanitized,
          }));
        }}
        className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] font-mono text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
      />
    </div>
  );

  const renderForm = () => (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-6 space-y-6 animate-fade-in shadow-xs mb-6">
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

      {formError && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="space-y-6">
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
                value={formData.name}
                placeholder="Ej: EDS GNC Bonga - Mamey"
                onChange={(e) => {
                  const nextName = e.target.value;
                  setFormData(prev => ({ ...prev, name: nextName }));
                }}
                className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] font-sans text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>
            {renderNumberInput('Masa Molar (g/mol)', 'molarMass', 'Ej: 16.6708', true)}
            {renderNumberInput('Presión Crítica (bar)', 'criticalPressure', 'Ej: 46.0', true)}
            {renderNumberInput('Temp. Crítica (K)', 'criticalTemperature', 'Ej: 191.0', true)}
            {renderNumberInput('Factor Z Estándar', 'compressibilityFactor', 'Ej: 0.998006', false)}
          </div>
        </div>

        <div className="p-4 rounded-md border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
            <div className="flex-1 max-w-xs">
              {renderNumberInput('Gravedad Específica (Opcional)', 'specificGravity', 'Ej: 0.5756', false)}
            </div>
            <button
              type="button"
              onClick={handleEstimateFromGravity}
              className="flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer transition-colors w-full sm:w-auto"
            >
              <Calculator className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              Estimar desde gravedad específica
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-4 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={handleCancel}
          className="px-4 py-2 text-xs font-bold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer w-full sm:w-auto"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer transition-colors shadow-xs w-full sm:w-auto"
        >
          <Check className="w-4 h-4" />
          Guardar Fuente de Gas
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full space-y-6 animate-fade-in py-4 px-2 sm:px-4 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-[var(--color-border)] gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-accent)]">
            <Flame className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              Fuentes de Gas
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-bold">
              {profiles.length} Fuentes Registradas
            </span>
          </div>
        </div>

        {!isCreating && !isEditing && (
          <button
            type="button"
            onClick={handleCreateNew}
            className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer transition-colors w-full sm:w-auto shadow-xs"
          >
            <Plus className="w-4 h-4 stroke-[2px]" />
            Nueva Fuente de Gas
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {(isCreating || isEditing) && renderForm()}

      {!isCreating && !isEditing && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Listado de Fuentes Existentes
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-bold">
              {filteredProfiles.length} {filteredProfiles.length === 1 ? 'fuente' : 'fuentes'}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar fuente de gas..."
              className="w-full h-8 pl-8 pr-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {!isCreating && !isEditing && (
        <div>
          {loading ? (
            <div className="py-24 text-center text-[var(--color-text-secondary)] text-xs font-mono animate-pulse border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)]">
              [ Consultando fuentes de gas... ]
            </div>
          ) : profiles.length === 0 ? (
            <div className="py-16 text-center text-[var(--color-text-secondary)] text-xs border border-dashed border-[var(--color-border)] rounded-md bg-[var(--color-canvas)] font-mono">
              No hay fuentes de gas registradas en el sistema. Haz clic en "Nueva Fuente de Gas" para registrar una.
            </div>
          ) : filteredProfiles.length === 0 ? (
            <div className="py-16 text-center text-[var(--color-text-secondary)] text-xs border border-dashed border-[var(--color-border)] rounded-md bg-[var(--color-canvas)] font-mono space-y-2">
              <p>No se encontraron fuentes de gas coincidentes con "{searchQuery}".</p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[var(--color-accent)] font-semibold hover:underline cursor-pointer"
              >
                Limpiar búsqueda
              </button>
            </div>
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
                    <th className="py-3 px-4 font-bold text-right">Gravedad Esp.</th>
                    <th className="py-3 px-5 font-bold text-center w-24">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono">
                  {filteredProfiles.map(profile => (
                    <tr
                      key={profile.id}
                      className="hover:bg-[var(--color-surface-hover)] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-sans font-medium text-sm text-[var(--color-text-primary)]">
                        <div className="flex items-center gap-2">
                          <Flame className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                          <span>{profile.name}</span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-bold text-[var(--color-text-primary)]">
                        {profile.molarMass.toFixed(4)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)]">
                        {profile.criticalPressure.toFixed(2)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)]">
                        {profile.criticalTemperature.toFixed(2)}
                      </td>

                      <td className="py-3.5 px-4 text-right text-[var(--color-accent)] font-semibold">
                        {profile.compressibilityFactor ? profile.compressibilityFactor.toFixed(6) : 'Automático'}
                      </td>

                      <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)]">
                        {profile.specificGravity ? profile.specificGravity.toFixed(4) : '—'}
                      </td>

                      <td className="py-3.5 px-5 text-center">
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
                            onClick={() => handleDelete(profile.id, profile.name)}
                            className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] transition-colors cursor-pointer"
                            title="Eliminar Fuente de Gas"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
