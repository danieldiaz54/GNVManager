import { useState, useEffect } from 'react';
import {
  Building2,
  Truck,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  AlertCircle,
  Layers,
} from 'lucide-react';
import {
  StationDTO,
  StationStorageBankDTO,
  StationService,
  StationUpsertInput,
} from '../core/api/station.service';
import { TrailerService, TrailerUnitDTO, TrailerUpsertInput } from '../core/api/trailer.service';
import { GasProfileDTO, thermodynamicsService } from '../core/api/thermodynamic.service';
import { StorageModuleDTO, StorageService } from '../core/api/storage.service';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';
import { useAuth } from '../context/AuthContext';

type ActiveTab = 'stations' | 'trailers';

interface StationsFleetModuleProps {
  mode?: ActiveTab;
}

export default function StationsFleetModule({ mode }: StationsFleetModuleProps) {
  const { canManageStationsAndFleet } = useAuth();
  const [activeTab, setActiveTab] = useState<ActiveTab>(mode ?? 'stations');

  useEffect(() => {
    if (mode) setActiveTab(mode);
  }, [mode]);
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [trailers, setTrailers] = useState<TrailerUnitDTO[]>([]);
  const [gasProfiles, setGasProfiles] = useState<GasProfileDTO[]>([]);
  const [storageCatalog, setStorageCatalog] = useState<StorageModuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Station form
  const [editingStationId, setEditingStationId] = useState<string | null>(null);
  const [showStationForm, setShowStationForm] = useState(false);
  const [stationForm, setStationForm] = useState({
    name: '',
    ceco: '',
    city: '',
    stationType: '' as '' | 'MADRE' | 'HIJA',
    atmosphericPressureBar: '',
    defaultTempC: '',
    dispenserDensity: '',
    tolerancePercent: '',
    defaultGasProfileId: '',
    motherStationId: '',
  });

  // Bank inline form per station
  const [bankTargetStationId, setBankTargetStationId] = useState<string | null>(null);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankForm, setBankForm] = useState({
    label: '',
    displayOrder: '',
    cylinderCount: '',
    cylinderCapacityLiters: '',
    workingPressureBar: '',
  });

  // Trailer form
  const [editingTrailerId, setEditingTrailerId] = useState<string | null>(null);
  const [showTrailerForm, setShowTrailerForm] = useState(false);
  const [trailerForm, setTrailerForm] = useState({
    plate: '',
    code: '',
    storageModuleId: '',
    cylinderCount: '',
    cylinderCapacityLiters: '',
    defaultValveGroups: '',
    workingPressureBar: '',
  });

  const loadAll = async () => {
    try {
      setLoading(true);
      const [st, tr, gp, sm] = await Promise.all([
        StationService.getStations(),
        TrailerService.getTrailers(),
        canManageStationsAndFleet ? thermodynamicsService.getGasProfiles() : Promise.resolve([]),
        canManageStationsAndFleet ? StorageService.getModules() : Promise.resolve([]),
      ]);
      setStations(st);
      setTrailers(tr);
      setGasProfiles(gp);
      setStorageCatalog(sm);
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Error cargando el catálogo de estaciones y flota');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [canManageStationsAndFleet]);

  const openNewStation = () => {
    setEditingStationId(null);
    setStationForm({
      name: '',
      ceco: '',
      city: '',
      stationType: '',
      atmosphericPressureBar: '',
      defaultTempC: '',
      dispenserDensity: '',
      tolerancePercent: '',
      defaultGasProfileId: '',
      motherStationId: '',
    });
    setShowStationForm(true);
  };

  const openEditStation = (st: StationDTO) => {
    setEditingStationId(st.id);
    setStationForm({
      name: st.name,
      ceco: st.ceco ?? '',
      city: st.city,
      stationType: st.stationType,
      atmosphericPressureBar: String(st.atmosphericPressureBar),
      defaultTempC: String(st.defaultTempC),
      dispenserDensity: String(st.dispenserDensity),
      tolerancePercent: String(st.tolerancePercent),
      defaultGasProfileId: st.defaultGasProfileId ?? '',
      motherStationId: st.motherStationId ?? '',
    });
    setShowStationForm(true);
  };

  const saveStation = async () => {
    if (!stationForm.name.trim() || !stationForm.city.trim() || !stationForm.stationType) {
      setError('Nombre, ciudad y tipo de estación son obligatorios');
      return;
    }

    const payload: StationUpsertInput = {
      name: stationForm.name.trim(),
      ceco: stationForm.ceco.trim() || null,
      city: stationForm.city.trim(),
      stationType: stationForm.stationType,
      atmosphericPressureBar: parseFloat(stationForm.atmosphericPressureBar) || 1.01325,
      defaultTempC: parseFloat(stationForm.defaultTempC) || 30,
      dispenserDensity: parseFloat(stationForm.dispenserDensity) || 0.703,
      tolerancePercent: parseFloat(stationForm.tolerancePercent) || 2,
      defaultGasProfileId:
        stationForm.stationType === 'MADRE' ? stationForm.defaultGasProfileId || null : null,
      motherStationId:
        stationForm.stationType === 'HIJA' ? stationForm.motherStationId || null : null,
    };

    try {
      setError(null);
      if (editingStationId) {
        await StationService.updateStation(editingStationId, payload);
      } else {
        await StationService.createStation(payload);
      }
      setShowStationForm(false);
      await loadAll();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando estación');
    }
  };

  const deleteStation = async (id: string, name: string) => {
    if (!window.confirm(`¿Eliminar la estación "${name}" y sus baterías asociadas?`)) return;
    try {
      await StationService.deleteStation(id);
      await loadAll();
    } catch {
      setError('No se pudo eliminar la estación. Verifica que no tenga viajes asociados.');
    }
  };

  const openBankForm = (stationId: string, existing?: StationStorageBankDTO) => {
    setBankTargetStationId(stationId);
    if (existing) {
      setEditingBankId(existing.id);
      setBankForm({
        label: existing.label,
        displayOrder: String(existing.displayOrder),
        cylinderCount: String(existing.cylinderCount),
        cylinderCapacityLiters: String(existing.cylinderCapacityLiters),
        workingPressureBar: String(existing.workingPressureBar),
      });
    } else {
      setEditingBankId(null);
      setBankForm({
        label: '',
        displayOrder: '',
        cylinderCount: '',
        cylinderCapacityLiters: '',
        workingPressureBar: '',
      });
    }
  };

  const saveBank = async () => {
    if (!bankTargetStationId || !bankForm.label.trim()) {
      setError('El nombre de la batería o módulo es obligatorio');
      return;
    }
    const cylinderCount = parseInt(bankForm.cylinderCount, 10) || 1;
    const cylinderCapacityLiters = parseFloat(bankForm.cylinderCapacityLiters) || 150;

    try {
      setError(null);
      const payload = {
        label: bankForm.label.trim(),
        displayOrder: parseInt(bankForm.displayOrder, 10) || 1,
        cylinderCount,
        cylinderCapacityLiters,
        totalCapacityLiters: cylinderCount * cylinderCapacityLiters,
        workingPressureBar: parseFloat(bankForm.workingPressureBar) || 250,
      };
      if (editingBankId) {
        await StationService.updateBank(bankTargetStationId, editingBankId, payload);
      } else {
        await StationService.createBank(bankTargetStationId, payload);
      }
      setBankTargetStationId(null);
      setEditingBankId(null);
      await loadAll();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando batería');
    }
  };

  const deleteBank = async (stationId: string, bankId: string) => {
    if (!window.confirm('¿Eliminar esta batería de la estación?')) return;
    try {
      await StationService.deleteBank(stationId, bankId);
      await loadAll();
    } catch {
      setError('No se pudo eliminar la batería');
    }
  };

  const openNewTrailer = () => {
    setEditingTrailerId(null);
    setTrailerForm({
      plate: '',
      code: '',
      storageModuleId: '',
      cylinderCount: '',
      cylinderCapacityLiters: '',
      defaultValveGroups: '',
      workingPressureBar: '',
    });
    setShowTrailerForm(true);
  };

  const openEditTrailer = (tr: TrailerUnitDTO) => {
    setEditingTrailerId(tr.id);
    setTrailerForm({
      plate: tr.plate,
      code: tr.code ?? '',
      storageModuleId: tr.storageModuleId ?? '',
      cylinderCount: String(tr.cylinderCount),
      cylinderCapacityLiters: String(tr.cylinderCapacityLiters),
      defaultValveGroups: String(tr.defaultValveGroups),
      workingPressureBar: String(tr.workingPressureBar),
    });
    setShowTrailerForm(true);
  };

  const applyStorageTemplateToTrailer = (moduleId: string) => {
    const mod = storageCatalog.find((m) => m.id === moduleId);
    if (!mod) {
      setTrailerForm((prev) => ({ ...prev, storageModuleId: '' }));
      return;
    }
    setTrailerForm((prev) => ({
      ...prev,
      storageModuleId: mod.id,
      cylinderCount: String(mod.cylinderCount),
      cylinderCapacityLiters: String(mod.cylinderCapacityLiters),
      workingPressureBar: String(mod.workingPressureBar),
    }));
  };

  const saveTrailer = async () => {
    if (!trailerForm.plate.trim()) {
      setError('La placa del tráiler es obligatoria');
      return;
    }
    const cylinderCount = parseInt(trailerForm.cylinderCount, 10) || 11;
    const cylinderCapacityLiters = parseFloat(trailerForm.cylinderCapacityLiters) || 2320;
    const payload: TrailerUpsertInput = {
      plate: trailerForm.plate.trim().toUpperCase(),
      code: trailerForm.code.trim() || null,
      storageModuleId: trailerForm.storageModuleId || null,
      cylinderCount,
      cylinderCapacityLiters,
      totalCapacityLiters: cylinderCount * cylinderCapacityLiters,
      defaultValveGroups: parseInt(trailerForm.defaultValveGroups, 10) || 4,
      workingPressureBar: parseFloat(trailerForm.workingPressureBar) || 250,
    };

    try {
      setError(null);
      if (editingTrailerId) {
        await TrailerService.updateTrailer(editingTrailerId, payload);
      } else {
        await TrailerService.createTrailer(payload);
      }
      setShowTrailerForm(false);
      await loadAll();
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando tráiler');
    }
  };

  const deleteTrailer = async (id: string, plate: string) => {
    if (!window.confirm(`¿Eliminar el tráiler "${plate}"?`)) return;
    try {
      await TrailerService.deleteTrailer(id);
      await loadAll();
    } catch {
      setError('No se pudo eliminar el tráiler porque tiene viajes registrados.');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
            {activeTab === 'stations' ? (
              <Building2 className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
            ) : (
              <Truck className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              {mode === 'stations'
                ? 'Estaciones'
                : mode === 'trailers'
                ? 'Flota UAT'
                : 'Estaciones y Flota UAT'}
            </h1>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-bold">
              {activeTab === 'stations' ? stations.length : trailers.length}
            </span>
          </div>
        </div>

        {!mode && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('stations')}
              className={`flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-md text-xs font-semibold border cursor-pointer ${
                activeTab === 'stations'
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border-[var(--color-accent-border)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Estaciones ({stations.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trailers')}
              className={`flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-md text-xs font-semibold border cursor-pointer ${
                activeTab === 'trailers'
                  ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border-[var(--color-accent-border)]'
                  : 'bg-[var(--color-surface)] text-[var(--color-text-secondary)] border-[var(--color-border)]'
              }`}
            >
              <Truck className="w-4 h-4" />
              Flota UAT ({trailers.length})
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-xs font-mono text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)]">
          Cargando configuración operativa...
        </div>
      ) : activeTab === 'stations' ? (
        <div className="space-y-5">
          {canManageStationsAndFleet && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewStation}
                className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Nueva Estación
              </button>
            </div>
          )}

          {canManageStationsAndFleet && showStationForm && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {editingStationId ? 'Editar Estación' : 'Registrar Nueva Estación'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowStationForm(false)}
                  className="p-1 text-[var(--color-text-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Nombre Estación *
                  </label>
                  <input
                    type="text"
                    value={stationForm.name}
                    onChange={(e) => setStationForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    CECO
                  </label>
                  <input
                    type="text"
                    value={stationForm.ceco}
                    onChange={(e) => setStationForm((p) => ({ ...p, ceco: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Ciudad / Plaza *
                  </label>
                  <input
                    type="text"
                    value={stationForm.city}
                    onChange={(e) => setStationForm((p) => ({ ...p, city: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Tipo de Estación
                  </label>
                  <select
                    value={stationForm.stationType}
                    onChange={(e) =>
                      setStationForm((p) => ({ ...p, stationType: e.target.value as '' | 'MADRE' | 'HIJA' }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)]"
                  >
                    <option value="" className="bg-white dark:bg-[#18181b]" />
                    <option value="MADRE" className="bg-white dark:bg-[#18181b]">
                      Estación Madre (Cargue)
                    </option>
                    <option value="HIJA" className="bg-white dark:bg-[#18181b]">
                      Estación Hija (Descargue)
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Presión Atmosférica (bar)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stationForm.atmosphericPressureBar}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setStationForm((p) => ({
                        ...p,
                        atmosphericPressureBar: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Temperatura Base (°C)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stationForm.defaultTempC}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setStationForm((p) => ({
                        ...p,
                        defaultTempC: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Densidad Surtidor
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stationForm.dispenserDensity}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setStationForm((p) => ({
                        ...p,
                        dispenserDensity: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Tolerancia Interna (%)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stationForm.tolerancePercent}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setStationForm((p) => ({
                        ...p,
                        tolerancePercent: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] tabular-nums"
                  />
                </div>
                {stationForm.stationType === 'MADRE' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Fuente de Gas
                    </label>
                    <select
                      value={stationForm.defaultGasProfileId}
                      onChange={(e) =>
                        setStationForm((p) => ({ ...p, defaultGasProfileId: e.target.value }))
                      }
                      className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)]"
                    >
                      <option value="" className="bg-white dark:bg-[#18181b]" />
                      {gasProfiles.map((g) => (
                        <option key={g.id} value={g.id} className="bg-white dark:bg-[#18181b]">
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {stationForm.stationType === 'HIJA' && (
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Estación Madre (hereda su fuente de gas)
                    </label>
                    <select
                      value={stationForm.motherStationId}
                      onChange={(e) =>
                        setStationForm((p) => ({ ...p, motherStationId: e.target.value }))
                      }
                      className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)]"
                    >
                      <option value="" className="bg-white dark:bg-[#18181b]" />
                      {stations
                        .filter((s) => s.stationType === 'MADRE' && s.id !== editingStationId)
                        .map((m) => (
                          <option key={m.id} value={m.id} className="bg-white dark:bg-[#18181b]">
                            {m.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowStationForm(false)}
                  className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void saveStation()}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer w-full sm:w-auto"
                >
                  <Check className="w-4 h-4" />
                  Guardar Estación
                </button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {stations.map((st) => (
              <div
                key={st.id}
                className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {st.name}
                    </span>
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                      {st.stationType}
                    </span>
                    {st.ceco && (
                      <span className="text-[11px] font-mono text-[var(--color-text-secondary)]">
                        CECO {st.ceco}
                      </span>
                    )}
                    <span className="text-xs text-[var(--color-text-secondary)]">
                      · {st.city} · P.atm {st.atmosphericPressureBar} bar · Tolerancia {st.tolerancePercent}%
                      {st.stationType === 'HIJA' && st.motherStation ? ` · Madre: ${st.motherStation.name}` : ''}
                    </span>
                  </div>

                  {canManageStationsAndFleet && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openBankForm(st.id)}
                        className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Agregar Batería
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditStation(st)}
                        className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        title="Editar Estación"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteStation(st.id, st.name)}
                        className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] cursor-pointer"
                        title="Eliminar Estación"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {canManageStationsAndFleet && bankTargetStationId === st.id && (
                  <div className="p-4 bg-[var(--color-canvas)] border-b border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                        Nombre de Batería / Módulo
                      </label>
                      <input
                        type="text"
                        value={bankForm.label}
                        onChange={(e) => setBankForm((p) => ({ ...p, label: e.target.value }))}
                        className="w-full h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                        Orden Físico
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={bankForm.displayOrder}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            displayOrder: sanitizeDecimalInput(e.target.value),
                          }))
                        }
                        className="w-full h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                        Cilindros
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={bankForm.cylinderCount}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            cylinderCount: sanitizeDecimalInput(e.target.value),
                          }))
                        }
                        className="w-full h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                        Litros / Cilindro
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={bankForm.cylinderCapacityLiters}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            cylinderCapacityLiters: sanitizeDecimalInput(e.target.value),
                          }))
                        }
                        className="w-full h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void saveBank()}
                        className="flex-1 h-9 px-3 text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer"
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        onClick={() => setBankTargetStationId(null)}
                        className="h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase text-[var(--color-text-secondary)] bg-[var(--color-surface)]">
                        <th className="py-2 px-4 w-16">Orden</th>
                        <th className="py-2 px-4">Módulo</th>
                        <th className="py-2 px-4 text-right">Cilindros</th>
                        <th className="py-2 px-4 text-right">Litros c/u</th>
                        <th className="py-2 px-4 text-right">Volumen Total</th>
                        {canManageStationsAndFleet && (
                          <th className="py-2 px-4 text-center w-24">Acciones</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] font-mono">
                      {st.banks.map((b) => (
                        <tr key={b.id} className="hover:bg-[var(--color-surface-hover)]">
                          <td className="py-2.5 px-4 text-[var(--color-text-secondary)]">#{b.displayOrder}</td>
                          <td className="py-2.5 px-4 font-sans font-medium text-[var(--color-text-primary)]">
                            {b.label}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">{b.cylinderCount}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            {b.cylinderCapacityLiters.toLocaleString()} L
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                            {b.totalCapacityLiters.toLocaleString()} L
                          </td>
                          {canManageStationsAndFleet && (
                            <td className="py-2.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openBankForm(st.id, b)}
                                  className="p-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteBank(st.id, b.id)}
                                  className="p-1 text-[var(--color-alert-red-text)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {canManageStationsAndFleet && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={openNewTrailer}
                className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" />
                Nuevo Tráiler UAT
              </button>
            </div>
          )}

          {canManageStationsAndFleet && showTrailerForm && (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {editingTrailerId ? 'Editar Tráiler UAT' : 'Registrar Tráiler UAT'}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowTrailerForm(false)}
                  className="p-1 text-[var(--color-text-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Placa del Tráiler *
                  </label>
                  <input
                    type="text"
                    value={trailerForm.plate}
                    onChange={(e) => setTrailerForm((p) => ({ ...p, plate: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Código Interno
                  </label>
                  <input
                    type="text"
                    value={trailerForm.code}
                    onChange={(e) => setTrailerForm((p) => ({ ...p, code: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Plantilla Técnica
                  </label>
                  <select
                    value={trailerForm.storageModuleId}
                    onChange={(e) => applyStorageTemplateToTrailer(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded"
                  >
                    <option value="" className="bg-white dark:bg-[#18181b]" />
                    {storageCatalog
                      .filter((m) => m.type === 'TRANSPORTE')
                      .map((m) => (
                        <option key={m.id} value={m.id} className="bg-white dark:bg-[#18181b]">
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Cantidad de Cilindros / Tubos
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={trailerForm.cylinderCount}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setTrailerForm((p) => ({
                        ...p,
                        cylinderCount: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Litros por Cilindro
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={trailerForm.cylinderCapacityLiters}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setTrailerForm((p) => ({
                        ...p,
                        cylinderCapacityLiters: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Llaves / Bancos de Válvulas
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={trailerForm.defaultValveGroups}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) =>
                      setTrailerForm((p) => ({
                        ...p,
                        defaultValveGroups: sanitizeDecimalInput(e.target.value),
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowTrailerForm(false)}
                  className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void saveTrailer()}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer w-full sm:w-auto"
                >
                  <Check className="w-4 h-4" />
                  Guardar Tráiler
                </button>
              </div>
            </div>
          )}

          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <th className="py-3 px-4 font-bold">Placa Tráiler</th>
                    <th className="py-3 px-4 font-bold">Código</th>
                    <th className="py-3 px-4 font-bold text-right">Tubos</th>
                    <th className="py-3 px-4 font-bold text-right">Litros / Tubo</th>
                    <th className="py-3 px-4 font-bold text-right">Volumen Total</th>
                    <th className="py-3 px-4 font-bold text-right">Llaves</th>
                    {canManageStationsAndFleet && (
                      <th className="py-3 px-4 font-bold text-center w-24">Acciones</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono">
                  {trailers.map((tr) => (
                    <tr key={tr.id} className="hover:bg-[var(--color-surface-hover)]">
                      <td className="py-3 px-4 font-bold text-[var(--color-text-primary)]">{tr.plate}</td>
                      <td className="py-3 px-4 text-[var(--color-text-secondary)]">{tr.code || '—'}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{tr.cylinderCount}</td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {tr.cylinderCapacityLiters.toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                        {tr.totalCapacityLiters.toLocaleString()} L
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{tr.defaultValveGroups}</td>
                      {canManageStationsAndFleet && (
                        <td className="py-3 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTrailer(tr)}
                              className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteTrailer(tr.id, tr.plate)}
                              className="p-1.5 text-[var(--color-alert-red-text)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
