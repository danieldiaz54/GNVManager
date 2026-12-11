import React, { useState, useEffect, useMemo } from 'react';
import {
  StorageService,
  StorageModuleDTO,
  CreateStorageModuleDTO,
} from '../core/api/storage.service';
import { extractApiError } from '../core/utils/apiError';
import { scrollMainTop } from '../core/utils/dom';
import StorageDetailModal from '../components/StorageDetailModal';
import { LoadingState, Spinner } from '../components/LoadingState';
import { PageHeader } from '../components/ui/PageHeader';
import { AlertBanner } from '../components/ui/AlertBanner';
import { SearchInput } from '../components/ui/SearchInput';
import { NumericInput } from '../components/ui/NumericInput';
import { EmptyState } from '../components/ui/EmptyState';
import {
  Plus,
  X,
  Box,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronRight,
  Eye,
  Check,
} from 'lucide-react';

type FilterType = 'ALL' | 'ESTACIONARIA' | 'TRANSPORTE';

const EMPTY_FORM = {
  name: '',
  type: '' as '' | 'ESTACIONARIA' | 'TRANSPORTE',
  cylinderCount: '',
  cylinderCapacityLiters: '',
  workingPressureBar: '',
  testPressureBar: '',
  safetyReliefPressureBar: '',
  minOperatingTempC: '',
  maxOperatingTempC: '',
  tareWeightKg: '',
  maxPayloadKg: '',
  grossWeightKg: '',
  chassisType: '',
  tubeMaterial: '',
  tubeOuterDiameterMm: '',
  tubeLengthMm: '',
  plugConfiguration: '',
  valveManufacturer: '',
  manufacturingStandard: '',
  certificationAgency: '',
  designLifeYears: '',
};

const optNum = (raw: string): number | null => {
  if (!raw.trim()) return null;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
};

const optInt = (raw: string): number | null => {
  if (!raw.trim()) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

const optStr = (raw: string): string | null => {
  const s = raw.trim();
  return s ? s : null;
};

export default function StorageModulesModule() {
  const [modules, setModules] = useState<StorageModuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [filterType, setFilterType] = useState<FilterType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModule, setSelectedModule] = useState<StorageModuleDTO | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEngineering, setShowEngineering] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const data = await StorageService.getModules();
        if (active) setModules(data);
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error cargando los almacenamientos.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    let stationary = 0;
    let transport = 0;
    for (const m of modules) {
      if (m.type === 'ESTACIONARIA') stationary++;
      else transport++;
    }
    return { total: modules.length, stationary, transport };
  }, [modules]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredModules = useMemo(() => {
    return modules
      .filter((m) => {
        if (filterType !== 'ALL' && m.type !== filterType) return false;
        if (!normalizedQuery) return true;
        return (
          m.name.toLowerCase().includes(normalizedQuery) ||
          m.type.toLowerCase().includes(normalizedQuery) ||
          String(m.cylinderCount).includes(normalizedQuery) ||
          String(m.totalCapacityLiters).includes(normalizedQuery)
        );
      })
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'ESTACIONARIA' ? -1 : 1;
        return a.totalCapacityLiters - b.totalCapacityLiters;
      });
  }, [modules, filterType, normalizedQuery]);

  const handleOpenCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowEngineering(false);
    setFormError(null);
    setNotice(null);
    setIsFormOpen(true);
    scrollMainTop();
  };

  const handleOpenEdit = (mod: StorageModuleDTO, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedModule(null);
    setEditingId(mod.id);
    setForm({
      name: mod.name,
      type: mod.type,
      cylinderCount: String(mod.cylinderCount),
      cylinderCapacityLiters: String(mod.cylinderCapacityLiters),
      workingPressureBar: String(mod.workingPressureBar),
      testPressureBar: String(mod.testPressureBar),
      safetyReliefPressureBar: String(mod.safetyReliefPressureBar),
      minOperatingTempC: String(mod.minOperatingTempC),
      maxOperatingTempC: String(mod.maxOperatingTempC),
      tareWeightKg: mod.tareWeightKg != null ? String(mod.tareWeightKg) : '',
      maxPayloadKg: mod.maxPayloadKg != null ? String(mod.maxPayloadKg) : '',
      grossWeightKg: mod.grossWeightKg != null ? String(mod.grossWeightKg) : '',
      chassisType: mod.chassisType ?? '',
      tubeMaterial: mod.tubeMaterial ?? '',
      tubeOuterDiameterMm: mod.tubeOuterDiameterMm != null ? String(mod.tubeOuterDiameterMm) : '',
      tubeLengthMm: mod.tubeLengthMm != null ? String(mod.tubeLengthMm) : '',
      plugConfiguration: mod.plugConfiguration ?? '',
      valveManufacturer: mod.valveManufacturer ?? '',
      manufacturingStandard: mod.manufacturingStandard ?? '',
      certificationAgency: mod.certificationAgency ?? '',
      designLifeYears: mod.designLifeYears != null ? String(mod.designLifeYears) : '',
    });
    setShowEngineering(false);
    setFormError(null);
    setNotice(null);
    setIsFormOpen(true);
    scrollMainTop();
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setFormError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cylCount = parseInt(form.cylinderCount, 10);
    const cylLiters = parseFloat(form.cylinderCapacityLiters);

    if (!form.name.trim() || !form.type) {
      setFormError('El nombre del modelo y el tipo son obligatorios.');
      return;
    }
    if (!Number.isFinite(cylCount) || cylCount <= 0 || !Number.isFinite(cylLiters) || cylLiters <= 0) {
      setFormError('La cantidad de cilindros y litros por cilindro deben ser mayores a 0.');
      return;
    }

    const payload: CreateStorageModuleDTO = {
      name: form.name.trim(),
      type: form.type,
      cylinderCount: cylCount,
      cylinderCapacityLiters: cylLiters,
      workingPressureBar: optNum(form.workingPressureBar) ?? 250,
      testPressureBar: optNum(form.testPressureBar) ?? 375,
      safetyReliefPressureBar: optNum(form.safetyReliefPressureBar) ?? 273,
      minOperatingTempC: optNum(form.minOperatingTempC) ?? -40,
      maxOperatingTempC: optNum(form.maxOperatingTempC) ?? 60,
      tareWeightKg: optNum(form.tareWeightKg),
      maxPayloadKg: optNum(form.maxPayloadKg),
      grossWeightKg: optNum(form.grossWeightKg),
      chassisType: optStr(form.chassisType),
      tubeMaterial: optStr(form.tubeMaterial),
      tubeOuterDiameterMm: optNum(form.tubeOuterDiameterMm),
      tubeLengthMm: optNum(form.tubeLengthMm),
      plugConfiguration: optStr(form.plugConfiguration),
      valveManufacturer: optStr(form.valveManufacturer),
      manufacturingStandard: optStr(form.manufacturingStandard),
      certificationAgency: optStr(form.certificationAgency),
      designLifeYears: optInt(form.designLifeYears),
    };

    try {
      setSaving(true);
      setFormError(null);
      if (editingId) {
        const updated = await StorageService.updateModule(editingId, payload);
        setModules((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setNotice(`Almacenamiento "${updated.name}" actualizado.`);
      } else {
        const created = await StorageService.createModule(payload);
        setModules((prev) => [...prev, created]);
        setNotice(`Almacenamiento "${created.name}" registrado.`);
      }
      handleCloseForm();
    } catch (err: unknown) {
      setFormError(extractApiError(err, 'Error guardando el almacenamiento.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (deletingId !== null) return;
    if (!window.confirm(`¿Eliminar el tipo de almacenamiento "${name}"?`)) return;

    try {
      setDeletingId(id);
      setError(null);
      setNotice(null);
      await StorageService.deleteModule(id);
      setModules((prev) => prev.filter((m) => m.id !== id));
      if (selectedModule?.id === id) setSelectedModule(null);
      setNotice(`Almacenamiento "${name}" eliminado.`);
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo eliminar el almacenamiento.'));
    } finally {
      setDeletingId(null);
    }
  };

  const calculatedTotalLiters =
    (parseInt(form.cylinderCount, 10) || 0) * (parseFloat(form.cylinderCapacityLiters) || 0);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader
        title="Almacenamientos"
        icon={Box}
        count={modules.length}
        actions={
          !isFormOpen ? (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md cursor-pointer transition-colors w-full sm:w-auto shadow-xs"
            >
              <Plus className="w-4 h-4 stroke-[2px]" />
              Nuevo Almacenamiento
            </button>
          ) : undefined
        }
      />

      {error && <AlertBanner variant="error" message={error} />}
      {notice && <AlertBanner variant="success" message={notice} />}

      {/* Formulario Inline con despliegue progresivo */}
      {isFormOpen && (
        <form
          onSubmit={handleSave}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4 shadow-xs"
        >
          <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
            <span className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider">
              {editingId ? 'Editar Tipo de Almacenamiento' : 'Nuevo Tipo de Almacenamiento'}
            </span>
            <button
              type="button"
              onClick={handleCloseForm}
              className="p-1 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && <AlertBanner variant="error" message={formError} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Modelo / Nombre *
              </label>
              <input
                type="text"
                autoFocus
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] font-semibold focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Tipo *
              </label>
              <select
                value={form.type}
                onChange={(e) =>
                  setForm((p) => ({ ...p, type: e.target.value as '' | 'ESTACIONARIA' | 'TRANSPORTE' }))
                }
                className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)] cursor-pointer"
              >
                <option value="" className="bg-white dark:bg-[#18181b]" />
                <option value="ESTACIONARIA" className="bg-white dark:bg-[#18181b]">
                  Estacionaria
                </option>
                <option value="TRANSPORTE" className="bg-white dark:bg-[#18181b]">
                  Transporte
                </option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Cilindros *
              </label>
              <NumericInput
                integerOnly
                value={form.cylinderCount}
                onChange={(val) => setForm((p) => ({ ...p, cylinderCount: val }))}
                ariaLabel="Cilindros"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Litros / Cilindro *
              </label>
              <NumericInput
                value={form.cylinderCapacityLiters}
                onChange={(val) => setForm((p) => ({ ...p, cylinderCapacityLiters: val }))}
                ariaLabel="Litros por Cilindro"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Presión (bar)
              </label>
              <NumericInput
                value={form.workingPressureBar}
                onChange={(val) => setForm((p) => ({ ...p, workingPressureBar: val }))}
                ariaLabel="Presión de trabajo"
              />
            </div>
          </div>

          {calculatedTotalLiters > 0 && (
            <div className="text-xs font-mono text-[var(--color-text-secondary)] tabular-nums">
              Capacidad total calculada:{' '}
              <span className="font-bold text-[var(--color-text-primary)]">
                {calculatedTotalLiters.toLocaleString()} L
              </span>
            </div>
          )}

          {/* Bloque colapsable opcional de ingeniería */}
          <div className="border-t border-[var(--color-border)] pt-3">
            <button
              type="button"
              onClick={() => setShowEngineering((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
            >
              {showEngineering ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
              <span>Ficha de ingeniería y normativa (opcional)</span>
            </button>

            {showEngineering && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Diámetro Externo (mm)
                  </label>
                  <NumericInput
                    value={form.tubeOuterDiameterMm}
                    onChange={(val) => setForm((p) => ({ ...p, tubeOuterDiameterMm: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Longitud Tubo (mm)
                  </label>
                  <NumericInput
                    value={form.tubeLengthMm}
                    onChange={(val) => setForm((p) => ({ ...p, tubeLengthMm: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Material del Tubo
                  </label>
                  <input
                    type="text"
                    value={form.tubeMaterial}
                    onChange={(e) => setForm((p) => ({ ...p, tubeMaterial: e.target.value }))}
                    className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Norma de Fabricación
                  </label>
                  <input
                    type="text"
                    value={form.manufacturingStandard}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, manufacturingStandard: e.target.value }))
                    }
                    className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Presión de Prueba (bar)
                  </label>
                  <NumericInput
                    value={form.testPressureBar}
                    onChange={(val) => setForm((p) => ({ ...p, testPressureBar: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Presión de Alivio (bar)
                  </label>
                  <NumericInput
                    value={form.safetyReliefPressureBar}
                    onChange={(val) => setForm((p) => ({ ...p, safetyReliefPressureBar: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Peso Tara (kg)
                  </label>
                  <NumericInput
                    value={form.tareWeightKg}
                    onChange={(val) => setForm((p) => ({ ...p, tareWeightKg: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Carga Máxima (kg)
                  </label>
                  <NumericInput
                    value={form.maxPayloadKg}
                    onChange={(val) => setForm((p) => ({ ...p, maxPayloadKg: val }))}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Fabricante Válvulas
                  </label>
                  <input
                    type="text"
                    value={form.valveManufacturer}
                    onChange={(e) => setForm((p) => ({ ...p, valveManufacturer: e.target.value }))}
                    className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Entidad Certificadora
                  </label>
                  <input
                    type="text"
                    value={form.certificationAgency}
                    onChange={(e) => setForm((p) => ({ ...p, certificationAgency: e.target.value }))}
                    className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Estructura / Chasis
                  </label>
                  <input
                    type="text"
                    value={form.chassisType}
                    onChange={(e) => setForm((p) => ({ ...p, chassisType: e.target.value }))}
                    className="w-full h-9 px-3 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-primary)] focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                    Vida Útil (años)
                  </label>
                  <NumericInput
                    integerOnly
                    value={form.designLifeYears}
                    onChange={(val) => setForm((p) => ({ ...p, designLifeYears: val }))}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={handleCloseForm}
              className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center justify-center gap-1.5 px-5 py-2 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
            >
              {saving ? <Spinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
              <span>{saving ? 'Guardando...' : 'Guardar'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Barra compacta de filtros en fila única */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] p-1 w-full sm:w-auto">
          {(
            [
              { key: 'ALL', label: 'Todos', count: counts.total },
              { key: 'ESTACIONARIA', label: 'Estacionarias', count: counts.stationary },
              { key: 'TRANSPORTE', label: 'Transporte', count: counts.transport },
            ] as const
          ).map((tab) => {
            const active = filterType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterType(tab.key)}
                className={`flex-1 sm:flex-none px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>

        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            ariaLabel="Buscar almacenamiento"
          />
        </div>
      </div>

      {/* Tabla atómica unificada */}
      {loading ? (
        <LoadingState label="Cargando catálogo de almacenamientos..." />
      ) : filteredModules.length === 0 ? (
        <EmptyState
          message={
            normalizedQuery
              ? `No se encontraron almacenamientos para "${searchQuery}".`
              : 'No hay tipos de almacenamiento registrados.'
          }
          action={
            normalizedQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[var(--color-accent)] font-semibold hover:underline cursor-pointer"
              >
                Limpiar búsqueda
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden shadow-2xs">
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-sans tabular-nums">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-2.5 px-4 font-bold">Modelo</th>
                  <th className="py-2.5 px-4 font-bold">Tipo</th>
                  <th className="py-2.5 px-4 font-bold text-right">Cilindros</th>
                  <th className="py-2.5 px-4 font-bold text-right">L / Cilindro</th>
                  <th className="py-2.5 px-4 font-bold text-right">Total (L)</th>
                  <th className="py-2.5 px-4 font-bold text-right">Presión (bar)</th>
                  <th className="py-2.5 px-4 font-bold text-center w-28">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredModules.map((mod) => {
                  const isDeletingThis = deletingId === mod.id;
                  return (
                    <tr
                      key={mod.id}
                      onClick={() => setSelectedModule(mod)}
                      className="hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer group"
                      title="Ver ficha técnica completa"
                    >
                      <td className="py-3 px-4 font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors whitespace-nowrap">
                        {mod.name}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                          {mod.type === 'ESTACIONARIA' ? 'Estacionaria' : 'Transporte'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {mod.cylinderCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                        {mod.cylinderCapacityLiters.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                        {mod.totalCapacityLiters.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                        {mod.workingPressureBar}
                      </td>
                      <td
                        className="py-3 px-4 text-center whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedModule(mod)}
                            className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-canvas)] transition-colors cursor-pointer"
                            title="Ver ficha técnica"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleOpenEdit(mod, e)}
                            className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-canvas)] transition-colors cursor-pointer"
                            title="Editar"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId !== null}
                            onClick={(e) => void handleDelete(mod.id, mod.name, e)}
                            className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] transition-colors cursor-pointer disabled:opacity-50"
                            title="Eliminar"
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
        </div>
      )}

      <StorageDetailModal
        module={selectedModule}
        onClose={() => setSelectedModule(null)}
        onEdit={(m) => handleOpenEdit(m)}
        onDelete={(id, name) => void handleDelete(id, name)}
        deleting={Boolean(selectedModule && deletingId === selectedModule.id)}
      />
    </div>
  );
}
