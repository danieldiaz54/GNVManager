import { useState, useEffect, useCallback, useMemo } from 'react';
import { Building2, Plus, Edit2, Trash2, Check, X, Layers } from 'lucide-react';
import {
  StationDTO,
  StationSummaryDTO,
  StationStorageBankDTO,
  StationService,
  StationUpsertInput,
} from '../../core/api/station.service';
import { GasProfileDTO, thermodynamicsService } from '../../core/api/thermodynamic.service';
import { useStationDetail } from '../../core/hooks/useStationDetail';
import { extractApiError } from '../../core/utils/apiError';
import { LoadingState, Spinner } from '../LoadingState';
import { PageHeader } from '../ui/PageHeader';
import { AlertBanner } from '../ui/AlertBanner';
import { StationSelect } from '../ui/StationSelect';
import { NumericInput } from '../ui/NumericInput';
import { EmptyState } from '../ui/EmptyState';

interface StationsPanelProps {
  canManage: boolean;
}

function toStationSummary(st: StationDTO): StationSummaryDTO {
  return {
    id: st.id,
    name: st.name,
    city: st.city,
    stationType: st.stationType,
    defaultGasProfileId: st.defaultGasProfileId ?? null,
    motherStationId: st.motherStationId ?? null,
    active: st.active,
  };
}

function sortByName<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name));
}

function sortBanks(list: StationStorageBankDTO[]): StationStorageBankDTO[] {
  return [...list].sort((a, b) => a.displayOrder - b.displayOrder);
}

export function StationsPanel({ canManage }: StationsPanelProps) {
  const [stationSummaries, setStationSummaries] = useState<StationSummaryDTO[]>([]);
  const [selectedStationId, setSelectedStationId] = useState('');
  const [gasProfiles, setGasProfiles] = useState<GasProfileDTO[]>([]);
  const [gasProfilesLoaded, setGasProfilesLoaded] = useState(false);
  const [loadingGasProfiles, setLoadingGasProfiles] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savingStation, setSavingStation] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [deletingStationId, setDeletingStationId] = useState<string | null>(null);
  const [deletingBankId, setDeletingBankId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const {
    station: selectedStation,
    setStation: setSelectedStation,
    loading: loadingStationDetail,
  } = useStationDetail(selectedStationId, {
    onError: (msg) => setError(msg),
  });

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

  // Bank inline form
  const [bankTargetStationId, setBankTargetStationId] = useState<string | null>(null);
  const [editingBankId, setEditingBankId] = useState<string | null>(null);
  const [bankForm, setBankForm] = useState({
    label: '',
    displayOrder: '',
    cylinderCount: '',
    cylinderCapacityLiters: '',
    workingPressureBar: '',
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const st = await StationService.getStationsSummary();
        if (active) setStationSummaries(st);
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error cargando el listado de estaciones.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const ensureGasProfilesLoaded = useCallback(async () => {
    if (gasProfilesLoaded || loadingGasProfiles || !canManage) return;
    setLoadingGasProfiles(true);
    try {
      const gp = await thermodynamicsService.getGasProfiles();
      setGasProfiles(gp);
      setGasProfilesLoaded(true);
    } catch {
      // No bloquear apertura del formulario
    } finally {
      setLoadingGasProfiles(false);
    }
  }, [gasProfilesLoaded, loadingGasProfiles, canManage]);

  const motherStations = useMemo(
    () => stationSummaries.filter((s) => s.stationType === 'MADRE' && s.id !== editingStationId),
    [stationSummaries, editingStationId]
  );

  const handleSelectStation = (nextId: string) => {
    setSelectedStationId(nextId);
    setBankTargetStationId(null);
    setEditingBankId(null);
    setError(null);
    setNotice(null);
  };

  const openNewStation = () => {
    void ensureGasProfilesLoaded();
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
    setError(null);
    setNotice(null);
    setShowStationForm(true);
  };

  const openEditStation = (st: StationDTO) => {
    void ensureGasProfilesLoaded();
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
    setError(null);
    setNotice(null);
    setShowStationForm(true);
  };

  const saveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingStation) return;

    if (!stationForm.name.trim() || !stationForm.city.trim() || !stationForm.stationType) {
      setError('Nombre, ciudad y tipo de estación son obligatorios.');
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
      setSavingStation(true);
      setError(null);
      setNotice(null);
      if (editingStationId) {
        const updated = await StationService.updateStation(editingStationId, payload);
        setStationSummaries((prev) =>
          sortByName(prev.map((s) => (s.id === updated.id ? toStationSummary(updated) : s)))
        );
        setSelectedStationId(updated.id);
        setSelectedStation(updated);
        setNotice(`Estación "${updated.name}" actualizada.`);
      } else {
        const created = await StationService.createStation(payload);
        setStationSummaries((prev) => sortByName([...prev, toStationSummary(created)]));
        setSelectedStationId(created.id);
        setSelectedStation(created);
        setNotice(`Estación "${created.name}" registrada.`);
      }
      setShowStationForm(false);
    } catch (err: unknown) {
      setError(extractApiError(err, 'Error guardando estación.'));
    } finally {
      setSavingStation(false);
    }
  };

  const deleteStation = async (id: string, name: string) => {
    if (deletingStationId) return;
    if (!window.confirm(`¿Eliminar la estación "${name}" y sus baterías asociadas?`)) return;
    setError(null);
    setNotice(null);
    setDeletingStationId(id);
    try {
      await StationService.deleteStation(id);
      setStationSummaries((prev) => prev.filter((s) => s.id !== id));
      if (selectedStationId === id) {
        setSelectedStationId('');
        setSelectedStation(null);
      }
      setNotice(`Estación "${name}" eliminada.`);
    } catch (err: unknown) {
      setError(
        extractApiError(
          err,
          'No se pudo eliminar la estación. Verifica que no tenga viajes asociados.'
        )
      );
    } finally {
      setDeletingStationId(null);
    }
  };

  const openBankForm = (stationId: string, existing?: StationStorageBankDTO) => {
    setBankTargetStationId(stationId);
    setError(null);
    setNotice(null);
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

  const saveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingBank) return;
    if (!bankTargetStationId || !bankForm.label.trim()) {
      setError('El nombre de la batería o módulo es obligatorio.');
      return;
    }
    const cylinderCount = parseInt(bankForm.cylinderCount, 10) || 1;
    const cylinderCapacityLiters = parseFloat(bankForm.cylinderCapacityLiters) || 150;

    try {
      setSavingBank(true);
      setError(null);
      setNotice(null);
      const payload = {
        label: bankForm.label.trim(),
        displayOrder: parseInt(bankForm.displayOrder, 10) || 1,
        cylinderCount,
        cylinderCapacityLiters,
        totalCapacityLiters: cylinderCount * cylinderCapacityLiters,
        workingPressureBar: parseFloat(bankForm.workingPressureBar) || 250,
      };
      if (editingBankId) {
        const updatedBank = await StationService.updateBank(
          bankTargetStationId,
          editingBankId,
          payload
        );
        setSelectedStation((prev) =>
          prev && prev.id === bankTargetStationId
            ? {
                ...prev,
                banks: sortBanks(
                  prev.banks.map((b) => (b.id === updatedBank.id ? updatedBank : b))
                ),
              }
            : prev
        );
        setNotice(`Batería "${updatedBank.label}" actualizada.`);
      } else {
        const createdBank = await StationService.createBank(bankTargetStationId, payload);
        setSelectedStation((prev) =>
          prev && prev.id === bankTargetStationId
            ? { ...prev, banks: sortBanks([...prev.banks, createdBank]) }
            : prev
        );
        setNotice(`Batería "${createdBank.label}" agregada.`);
      }
      setBankTargetStationId(null);
      setEditingBankId(null);
    } catch (err: unknown) {
      setError(extractApiError(err, 'Error guardando batería.'));
    } finally {
      setSavingBank(false);
    }
  };

  const deleteBank = async (stationId: string, bankId: string) => {
    if (deletingBankId) return;
    if (!window.confirm('¿Eliminar esta batería de la estación?')) return;
    setError(null);
    setNotice(null);
    setDeletingBankId(bankId);
    try {
      await StationService.deleteBank(stationId, bankId);
      setSelectedStation((prev) =>
        prev && prev.id === stationId
          ? { ...prev, banks: prev.banks.filter((b) => b.id !== bankId) }
          : prev
      );
      setNotice('Batería eliminada.');
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo eliminar la batería.'));
    } finally {
      setDeletingBankId(null);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader title="Estaciones" icon={Building2} count={stationSummaries.length} />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {loading ? (
        <LoadingState variant="panel" label="Cargando estaciones..." />
      ) : (
        <div className="space-y-5">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <StationSelect
              label="Estación"
              value={selectedStationId}
              onChange={handleSelectStation}
              stations={stationSummaries}
              className="w-full sm:max-w-sm"
            />

            {canManage && (
              <button
                type="button"
                onClick={openNewStation}
                className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto shrink-0"
              >
                <Plus className="w-4 h-4" />
                Nueva Estación
              </button>
            )}
          </div>

          {canManage && showStationForm && (
            <form
              onSubmit={saveStation}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4"
            >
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
                    autoFocus
                    value={stationForm.name}
                    onChange={(e) => setStationForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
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
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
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
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Tipo de Estación *
                  </label>
                  <select
                    value={stationForm.stationType}
                    onChange={(e) =>
                      setStationForm((p) => ({
                        ...p,
                        stationType: e.target.value as '' | 'MADRE' | 'HIJA',
                      }))
                    }
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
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
                  <NumericInput
                    value={stationForm.atmosphericPressureBar}
                    onChange={(val) =>
                      setStationForm((p) => ({ ...p, atmosphericPressureBar: val }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Temperatura Base (°C)
                  </label>
                  <NumericInput
                    value={stationForm.defaultTempC}
                    onChange={(val) => setStationForm((p) => ({ ...p, defaultTempC: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Densidad Surtidor
                  </label>
                  <NumericInput
                    value={stationForm.dispenserDensity}
                    onChange={(val) => setStationForm((p) => ({ ...p, dispenserDensity: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Tolerancia Interna (%)
                  </label>
                  <NumericInput
                    value={stationForm.tolerancePercent}
                    onChange={(val) => setStationForm((p) => ({ ...p, tolerancePercent: val }))}
                  />
                </div>

                {stationForm.stationType === 'MADRE' && (
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      <span>Fuente de Gas</span>
                      {loadingGasProfiles && (
                        <Spinner size="xs" className="text-[var(--color-accent)]" />
                      )}
                    </label>
                    <select
                      value={stationForm.defaultGasProfileId}
                      disabled={loadingGasProfiles}
                      onChange={(e) =>
                        setStationForm((p) => ({ ...p, defaultGasProfileId: e.target.value }))
                      }
                      className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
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
                  <StationSelect
                    label="Estación Madre (hereda su fuente de gas)"
                    value={stationForm.motherStationId}
                    onChange={(val) => setStationForm((p) => ({ ...p, motherStationId: val }))}
                    stations={motherStations}
                    className="sm:col-span-2"
                    selectClassName="h-9"
                  />
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowStationForm(false)}
                  className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingStation}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
                >
                  {savingStation ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
                  {savingStation ? 'Guardando...' : 'Guardar Estación'}
                </button>
              </div>
            </form>
          )}

          {!selectedStationId ? (
            !showStationForm && (
              <EmptyState message="Selecciona una estación para consultar sus parámetros y baterías." />
            )
          ) : loadingStationDetail ? (
            <LoadingState variant="panel" label="Cargando información de la estación..." />
          ) : selectedStation ? (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.name}
                  </span>
                  <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                    {selectedStation.stationType}
                  </span>
                  {selectedStation.ceco && (
                    <span className="text-[11px] font-mono text-[var(--color-text-secondary)]">
                      CECO {selectedStation.ceco}
                    </span>
                  )}
                </div>

                {canManage && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openBankForm(selectedStation.id)}
                      className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] rounded cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Agregar Batería
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditStation(selectedStation)}
                      className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      title="Editar Estación"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingStationId !== null}
                      onClick={() => void deleteStation(selectedStation.id, selectedStation.name)}
                      className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] cursor-pointer disabled:opacity-50"
                      title="Eliminar Estación"
                    >
                      {deletingStationId === selectedStation.id ? (
                        <Spinner size="xs" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 p-4 bg-[var(--color-surface)] border-b border-[var(--color-border)] text-xs tabular-nums">
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Ciudad
                  </span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.city}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    P. Atmosférica
                  </span>
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.atmosphericPressureBar} bar
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Temp. Base
                  </span>
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.defaultTempC} °C
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Densidad Surtidor
                  </span>
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.dispenserDensity}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Tolerancia Interna
                  </span>
                  <span className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.tolerancePercent}%
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    {selectedStation.stationType === 'HIJA' ? 'Estación Madre' : 'Baterías'}
                  </span>
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    {selectedStation.stationType === 'HIJA'
                      ? selectedStation.motherStation?.name || 'Sin asignar'
                      : selectedStation.banks.length}
                  </span>
                </div>
              </div>

              {canManage && bankTargetStationId === selectedStation.id && (
                <form
                  onSubmit={saveBank}
                  className="p-4 bg-[var(--color-canvas)] border-b border-[var(--color-border)] grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
                >
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Nombre de Batería / Módulo *
                    </label>
                    <input
                      type="text"
                      autoFocus
                      value={bankForm.label}
                      onChange={(e) => setBankForm((p) => ({ ...p, label: e.target.value }))}
                      className="w-full h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Orden Físico
                    </label>
                    <NumericInput
                      integerOnly
                      value={bankForm.displayOrder}
                      onChange={(val) => setBankForm((p) => ({ ...p, displayOrder: val }))}
                      className="bg-[var(--color-surface)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Cilindros
                    </label>
                    <NumericInput
                      integerOnly
                      value={bankForm.cylinderCount}
                      onChange={(val) => setBankForm((p) => ({ ...p, cylinderCount: val }))}
                      className="bg-[var(--color-surface)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                      Litros / Cilindro
                    </label>
                    <NumericInput
                      value={bankForm.cylinderCapacityLiters}
                      onChange={(val) =>
                        setBankForm((p) => ({ ...p, cylinderCapacityLiters: val }))
                      }
                      className="bg-[var(--color-surface)]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={savingBank}
                      className="flex-1 h-9 px-3 text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {savingBank && <Spinner size="xs" />}
                      {savingBank ? 'Guardando...' : 'Guardar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBankTargetStationId(null)}
                      className="h-9 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}

              {selectedStation.banks.length === 0 ? (
                <div className="p-8 text-center text-xs font-mono text-[var(--color-text-secondary)]">
                  Esta estación no tiene baterías registradas.
                </div>
              ) : (
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase text-[var(--color-text-secondary)] bg-[var(--color-surface)]">
                        <th className="py-2 px-4 w-16">Orden</th>
                        <th className="py-2 px-4">Módulo</th>
                        <th className="py-2 px-4 text-right">Cilindros</th>
                        <th className="py-2 px-4 text-right">Litros c/u</th>
                        <th className="py-2 px-4 text-right">Volumen Total</th>
                        {canManage && <th className="py-2 px-4 text-center w-24">Acciones</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                      {selectedStation.banks.map((b) => (
                        <tr key={b.id} className="hover:bg-[var(--color-surface-hover)]">
                          <td className="py-2.5 px-4 text-[var(--color-text-secondary)]">
                            #{b.displayOrder}
                          </td>
                          <td className="py-2.5 px-4 font-sans font-medium text-[var(--color-text-primary)]">
                            {b.label}
                          </td>
                          <td className="py-2.5 px-4 text-right">{b.cylinderCount}</td>
                          <td className="py-2.5 px-4 text-right">
                            {b.cylinderCapacityLiters.toLocaleString()} L
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)]">
                            {b.totalCapacityLiters.toLocaleString()} L
                          </td>
                          {canManage && (
                            <td className="py-2.5 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openBankForm(selectedStation.id, b)}
                                  className="p-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                                  title="Editar Batería"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingBankId !== null}
                                  onClick={() => void deleteBank(selectedStation.id, b.id)}
                                  className="p-1 text-[var(--color-alert-red-text)] cursor-pointer disabled:opacity-50"
                                  title="Eliminar Batería"
                                >
                                  {deletingBankId === b.id ? (
                                    <Spinner size="xs" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
