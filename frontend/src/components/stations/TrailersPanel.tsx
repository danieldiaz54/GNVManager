import { useState, useEffect, useCallback, useMemo } from 'react';
import { Truck, Plus, Edit2, Trash2, Check, X } from 'lucide-react';
import {
  TrailerService,
  TrailerUnitDTO,
  TrailerUpsertInput,
} from '../../core/api/trailer.service';
import { StorageModuleDTO, StorageService } from '../../core/api/storage.service';
import { extractApiError } from '../../core/utils/apiError';
import { LoadingState, Spinner } from '../LoadingState';
import { PageHeader } from '../ui/PageHeader';
import { AlertBanner } from '../ui/AlertBanner';
import { NumericInput } from '../ui/NumericInput';
import { EmptyState } from '../ui/EmptyState';

interface TrailersPanelProps {
  canManage: boolean;
}

export function TrailersPanel({ canManage }: TrailersPanelProps) {
  const [trailers, setTrailers] = useState<TrailerUnitDTO[]>([]);
  const [storageCatalog, setStorageCatalog] = useState<StorageModuleDTO[]>([]);
  const [storageCatalogLoaded, setStorageCatalogLoaded] = useState(false);
  const [loadingStorageCatalog, setLoadingStorageCatalog] = useState(false);

  const [loading, setLoading] = useState(true);
  const [savingTrailer, setSavingTrailer] = useState(false);
  const [deletingTrailerId, setDeletingTrailerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const tr = await TrailerService.getTrailers();
        if (active) setTrailers(tr);
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error cargando la flota UAT.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const ensureStorageCatalogLoaded = useCallback(async () => {
    if (storageCatalogLoaded || loadingStorageCatalog || !canManage) return;
    setLoadingStorageCatalog(true);
    try {
      const sm = await StorageService.getModules();
      setStorageCatalog(sm);
      setStorageCatalogLoaded(true);
    } catch {
      // No bloquear apertura del formulario
    } finally {
      setLoadingStorageCatalog(false);
    }
  }, [storageCatalogLoaded, loadingStorageCatalog, canManage]);

  const transportStorageModules = useMemo(
    () => storageCatalog.filter((m) => m.type === 'TRANSPORTE'),
    [storageCatalog]
  );

  const openNewTrailer = () => {
    void ensureStorageCatalogLoaded();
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
    setError(null);
    setNotice(null);
    setShowTrailerForm(true);
  };

  const openEditTrailer = (tr: TrailerUnitDTO) => {
    void ensureStorageCatalogLoaded();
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
    setError(null);
    setNotice(null);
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

  const saveTrailer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingTrailer) return;
    if (!trailerForm.plate.trim()) {
      setError('La placa del tráiler es obligatoria.');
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
      setSavingTrailer(true);
      setError(null);
      setNotice(null);
      if (editingTrailerId) {
        const updated = await TrailerService.updateTrailer(editingTrailerId, payload);
        setTrailers((prev) =>
          prev
            .map((t) => (t.id === updated.id ? updated : t))
            .sort((a, b) => a.plate.localeCompare(b.plate))
        );
        setNotice(`Tráiler ${updated.plate} actualizado.`);
      } else {
        const created = await TrailerService.createTrailer(payload);
        setTrailers((prev) =>
          [...prev, created].sort((a, b) => a.plate.localeCompare(b.plate))
        );
        setNotice(`Tráiler ${created.plate} registrado.`);
      }
      setShowTrailerForm(false);
    } catch (err: unknown) {
      setError(extractApiError(err, 'Error guardando tráiler.'));
    } finally {
      setSavingTrailer(false);
    }
  };

  const deleteTrailer = async (id: string, plate: string) => {
    if (deletingTrailerId) return;
    if (!window.confirm(`¿Eliminar el tráiler "${plate}"?`)) return;
    setError(null);
    setNotice(null);
    setDeletingTrailerId(id);
    try {
      await TrailerService.deleteTrailer(id);
      setTrailers((prev) => prev.filter((t) => t.id !== id));
      setNotice(`Tráiler ${plate} eliminado.`);
    } catch (err: unknown) {
      setError(
        extractApiError(err, 'No se pudo eliminar el tráiler porque tiene viajes registrados.')
      );
    } finally {
      setDeletingTrailerId(null);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader
        title="Flota UAT"
        icon={Truck}
        count={trailers.length}
        actions={
          canManage ? (
            <button
              type="button"
              onClick={openNewTrailer}
              className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              Nuevo Tráiler UAT
            </button>
          ) : undefined
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {loading ? (
        <LoadingState variant="panel" label="Cargando flota UAT..." />
      ) : (
        <div className="space-y-5">
          {canManage && showTrailerForm && (
            <form
              onSubmit={saveTrailer}
              className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4"
            >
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
                    autoFocus
                    value={trailerForm.plate}
                    onChange={(e) => setTrailerForm((p) => ({ ...p, plate: e.target.value }))}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono uppercase focus:outline-none focus:border-[var(--color-accent)]"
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
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    <span>Plantilla Técnica</span>
                    {loadingStorageCatalog && (
                      <Spinner size="xs" className="text-[var(--color-accent)]" />
                    )}
                  </label>
                  <select
                    value={trailerForm.storageModuleId}
                    disabled={loadingStorageCatalog}
                    onChange={(e) => applyStorageTemplateToTrailer(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                  >
                    <option value="" className="bg-white dark:bg-[#18181b]" />
                    {transportStorageModules.map((m) => (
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
                  <NumericInput
                    integerOnly
                    value={trailerForm.cylinderCount}
                    onChange={(val) => setTrailerForm((p) => ({ ...p, cylinderCount: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Litros por Cilindro
                  </label>
                  <NumericInput
                    value={trailerForm.cylinderCapacityLiters}
                    onChange={(val) =>
                      setTrailerForm((p) => ({ ...p, cylinderCapacityLiters: val }))
                    }
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Llaves / Bancos de Válvulas
                  </label>
                  <NumericInput
                    integerOnly
                    value={trailerForm.defaultValveGroups}
                    onChange={(val) => setTrailerForm((p) => ({ ...p, defaultValveGroups: val }))}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setShowTrailerForm(false)}
                  className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTrailer}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
                >
                  {savingTrailer ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
                  {savingTrailer ? 'Guardando...' : 'Guardar Tráiler'}
                </button>
              </div>
            </form>
          )}

          {trailers.length === 0 ? (
            <EmptyState message="No hay tráileres UAT registrados en la flota." />
          ) : (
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
                      {canManage && <th className="py-3 px-4 font-bold text-center w-24">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                    {trailers.map((tr) => (
                      <tr key={tr.id} className="hover:bg-[var(--color-surface-hover)]">
                        <td className="py-3 px-4 font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                          {tr.plate}
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                          {tr.code || '—'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {tr.cylinderCount}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {tr.cylinderCapacityLiters.toLocaleString()} L
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)] whitespace-nowrap">
                          {tr.totalCapacityLiters.toLocaleString()} L
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {tr.defaultValveGroups}
                        </td>
                        {canManage && (
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditTrailer(tr)}
                                className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                                title="Editar Tráiler"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingTrailerId !== null}
                                onClick={() => void deleteTrailer(tr.id, tr.plate)}
                                className="p-1.5 text-[var(--color-alert-red-text)] cursor-pointer disabled:opacity-50"
                                title="Eliminar Tráiler"
                              >
                                {deletingTrailerId === tr.id ? (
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
            </div>
          )}
        </div>
      )}
    </div>
  );
}
