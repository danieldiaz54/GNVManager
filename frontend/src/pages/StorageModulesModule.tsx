import React, { useState, useEffect, useMemo } from 'react';
import {
  StorageService,
  StorageModuleDTO,
  CreateStorageModuleDTO,
} from '../core/api/storage.service';
import { extractApiError } from '../core/utils/apiError';
import { stripVolumeSuffix } from '../core/utils/formatters';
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
  Building2,
  Truck,
  Edit2,
  Trash2,
  ChevronDown,
  ChevronRight,
  Layers,
  Eye,
  Sliders,
  Check,
} from 'lucide-react';

type MainTab = 'ESTACIONARIA' | 'TRANSPORTE';

interface StorageModuleTableProps {
  modules: StorageModuleDTO[];
  isTransport: boolean;
  deletingId: string | null;
  onSelect: (mod: StorageModuleDTO) => void;
  onEdit: (mod: StorageModuleDTO, e: React.MouseEvent) => void;
  onDelete: (id: string, name: string, e: React.MouseEvent) => void;
}

/**
 * Tabla atómica unificada para cascadas estacionarias y módulos de transporte (elimina duplicación).
 */
function StorageModuleTable({
  modules,
  isTransport,
  deletingId,
  onSelect,
  onEdit,
  onDelete,
}: StorageModuleTableProps) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs font-sans">
        <thead>
          <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
            <th className="py-2.5 px-5 font-bold">
              {isTransport ? 'Tráiler / Módulo de Transporte' : 'Identificación del Equipo'}
            </th>
            <th className="py-2.5 px-4 font-bold text-center">
              {isTransport ? 'N° Tubos Jumbo' : 'N° Tubos'}
            </th>
            <th className="py-2.5 px-4 font-bold text-right">Capacidad Total (L)</th>
            <th className="py-2.5 px-4 font-bold text-right">Volumen (m³)</th>
            <th className="py-2.5 px-5 font-bold text-center w-28">Acciones</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
          {modules.map((mod) => {
            const volumeM3 = (mod.totalCapacityLiters / 1000).toFixed(2);
            const isDeletingThis = deletingId === mod.id;
            return (
              <tr
                key={mod.id}
                onClick={() => onSelect(mod)}
                className="hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer group"
                title="Ver información técnica completa"
              >
                <td className="py-3 px-5 font-sans font-semibold text-sm text-[var(--color-text-primary)] group-hover:text-[var(--color-accent)] transition-colors whitespace-nowrap">
                  {isTransport ? stripVolumeSuffix(mod.name) : mod.name}
                </td>
                <td className="py-3 px-4 text-center font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                  {mod.cylinderCount}
                </td>
                <td className="py-3 px-4 text-right font-bold text-[var(--color-text-primary)] text-sm whitespace-nowrap">
                  {mod.totalCapacityLiters.toLocaleString()} L
                </td>
                <td className="py-3 px-4 text-right font-bold text-[var(--color-accent)] text-xs whitespace-nowrap">
                  {volumeM3} m³
                </td>
                <td
                  className="py-3 px-5 text-center whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelect(mod)}
                      className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-accent)] hover:bg-[var(--color-canvas)] transition-colors cursor-pointer"
                      title="Ver Información Completa"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => onEdit(mod, e)}
                      className="p-1.5 rounded text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-canvas)] transition-colors cursor-pointer"
                      title="Editar"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId !== null}
                      onClick={(e) => onDelete(mod.id, mod.name, e)}
                      className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] transition-colors cursor-pointer disabled:opacity-50"
                      title="Eliminar"
                    >
                      {isDeletingThis ? <Spinner size="xs" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const EMPTY_NUM_INPUTS = {
  cylinderCount: '',
  cylinderCapacityLiters: '',
  workingPressureBar: '',
  testPressureBar: '',
  tareWeightKg: '',
  maxPayloadKg: '',
};

export default function StorageModulesModule() {
  const [modules, setModules] = useState<StorageModuleDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('ESTACIONARIA');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [selectedModuleForDetail, setSelectedModuleForDetail] = useState<StorageModuleDTO | null>(
    null
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAdvancedSpecs, setShowAdvancedSpecs] = useState(false);

  const [formData, setFormData] = useState<
    Omit<CreateStorageModuleDTO, 'type'> & { type: '' | MainTab }
  >({
    name: '',
    type: '',
    cylinderCount: 0,
    cylinderCapacityLiters: 0,
    workingPressureBar: 250,
    testPressureBar: 375,
    tubeMaterial: '',
    manufacturingStandard: '',
  });
  const [numInputs, setNumInputs] = useState(EMPTY_NUM_INPUTS);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const data = await StorageService.getModules();
        if (active) {
          setModules(data);
          setError(null);
        }
      } catch (err: unknown) {
        if (active) {
          setError(extractApiError(err, 'Error al conectar con el inventario de almacenamientos.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const { stationaryModules, transportModules } = useMemo(() => {
    const stat: StorageModuleDTO[] = [];
    const trans: StorageModuleDTO[] = [];
    for (const m of modules) {
      if (m.type === 'ESTACIONARIA') stat.push(m);
      else trans.push(m);
    }
    return { stationaryModules: stat, transportModules: trans };
  }, [modules]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const stationaryGroups = useMemo(() => {
    const groups = new Map<number, StorageModuleDTO[]>();
    for (const mod of stationaryModules) {
      if (
        normalizedQuery &&
        !mod.name.toLowerCase().includes(normalizedQuery) &&
        !String(mod.cylinderCount).includes(normalizedQuery)
      ) {
        continue;
      }
      const cap = mod.cylinderCapacityLiters;
      const list = groups.get(cap);
      if (list) list.push(mod);
      else groups.set(cap, [mod]);
    }
    const sortedKeys = Array.from(groups.keys()).sort((a, b) => b - a);
    return sortedKeys.map((cap) => {
      const groupMods = (groups.get(cap) ?? []).sort((a, b) => a.cylinderCount - b.cylinderCount);
      const groupCapacity = groupMods.reduce((acc, m) => acc + m.totalCapacityLiters, 0);
      return {
        capacity: cap,
        key: `${cap}`,
        label: `Baterías de Cilindros de ${cap} Litros`,
        unitCapText: `${cap} L / cilindro`,
        totalCapacityLiters: groupCapacity,
        modules: groupMods,
      };
    });
  }, [stationaryModules, normalizedQuery]);

  const { filteredTransportModules, transportTotalLiters } = useMemo(() => {
    const filtered = normalizedQuery
      ? transportModules.filter(
          (m) =>
            m.name.toLowerCase().includes(normalizedQuery) ||
            String(m.cylinderCount).includes(normalizedQuery)
        )
      : transportModules;
    const total = filtered.reduce((acc, m) => acc + m.totalCapacityLiters, 0);
    return { filteredTransportModules: filtered, transportTotalLiters: total };
  }, [transportModules, normalizedQuery]);

  const toggleGroup = (groupKey: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  // Cero valores por defecto al crear nuevo equipo
  const handleOpenCreate = () => {
    setFormData({
      name: '',
      type: '',
      cylinderCount: 0,
      cylinderCapacityLiters: 0,
      workingPressureBar: 250,
      testPressureBar: 375,
      tubeMaterial: '',
      manufacturingStandard: '',
    });
    setNumInputs(EMPTY_NUM_INPUTS);
    setEditingId(null);
    setFormError(null);
    setError(null);
    setNotice(null);
    setShowAdvancedSpecs(false);
    setIsFormOpen(true);
    scrollMainTop();
  };

  const handleOpenEdit = (mod: StorageModuleDTO, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFormData({
      name: mod.name,
      type: mod.type,
      cylinderCount: mod.cylinderCount,
      cylinderCapacityLiters: mod.cylinderCapacityLiters,
      workingPressureBar: mod.workingPressureBar || 250,
      testPressureBar: mod.testPressureBar || 375,
      safetyReliefPressureBar: mod.safetyReliefPressureBar,
      minOperatingTempC: mod.minOperatingTempC,
      maxOperatingTempC: mod.maxOperatingTempC,
      tareWeightKg: mod.tareWeightKg,
      maxPayloadKg: mod.maxPayloadKg,
      grossWeightKg: mod.grossWeightKg,
      chassisType: mod.chassisType,
      tubeMaterial: mod.tubeMaterial ?? '',
      tubeOuterDiameterMm: mod.tubeOuterDiameterMm,
      tubeLengthMm: mod.tubeLengthMm,
      plugConfiguration: mod.plugConfiguration,
      valveManufacturer: mod.valveManufacturer,
      manufacturingStandard: mod.manufacturingStandard ?? '',
      certificationAgency: mod.certificationAgency,
      designLifeYears: mod.designLifeYears,
    });
    setNumInputs({
      cylinderCount: String(mod.cylinderCount),
      cylinderCapacityLiters: String(mod.cylinderCapacityLiters),
      workingPressureBar: String(mod.workingPressureBar || 250),
      testPressureBar: String(mod.testPressureBar || 375),
      tareWeightKg: mod.tareWeightKg != null ? String(mod.tareWeightKg) : '',
      maxPayloadKg: mod.maxPayloadKg != null ? String(mod.maxPayloadKg) : '',
    });
    setEditingId(mod.id);
    setFormError(null);
    setError(null);
    setNotice(null);
    setIsFormOpen(true);
    setSelectedModuleForDetail(null);
    scrollMainTop();
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setFormError(null);
    setShowAdvancedSpecs(false);
  };

  const handleDeleteModule = async (id: string, name: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (deletingId) return;
    if (!window.confirm(`¿Estás seguro de que deseas eliminar el módulo "${name}"?`)) return;
    setError(null);
    setNotice(null);
    setDeletingId(id);
    try {
      await StorageService.deleteModule(id);
      setModules((prev) => prev.filter((m) => m.id !== id));
      setSelectedModuleForDetail(null);
      setNotice(`Módulo "${name}" eliminado.`);
    } catch (err: unknown) {
      setError(
        extractApiError(
          err,
          'No se pudo eliminar el módulo. Puede estar referenciado en operaciones.'
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = formData.name.trim();
    const cylinderCount = parseInt(numInputs.cylinderCount, 10);
    const cylinderCapacityLiters = parseFloat(numInputs.cylinderCapacityLiters);
    const workingPressureBar = parseFloat(numInputs.workingPressureBar);
    const testPressureBar = parseFloat(numInputs.testPressureBar);
    const tareWeightKg = parseFloat(numInputs.tareWeightKg);
    const maxPayloadKg = parseFloat(numInputs.maxPayloadKg);

    if (!trimmedName) {
      setFormError('Ingresa un nombre para el módulo.');
      return;
    }
    if (!formData.type) {
      setFormError('Selecciona el tipo de almacenamiento.');
      return;
    }
    if (!Number.isFinite(cylinderCount) || cylinderCount < 1) {
      setFormError('La cantidad de tubos debe ser al menos 1.');
      return;
    }
    if (!Number.isFinite(cylinderCapacityLiters) || cylinderCapacityLiters <= 0) {
      setFormError('Los litros por tubo deben ser mayores a 0.');
      return;
    }

    const payload: CreateStorageModuleDTO = {
      ...formData,
      type: formData.type,
      name: trimmedName,
      cylinderCount,
      cylinderCapacityLiters,
      workingPressureBar:
        Number.isFinite(workingPressureBar) && workingPressureBar > 0 ? workingPressureBar : 250,
      testPressureBar:
        Number.isFinite(testPressureBar) && testPressureBar > 0 ? testPressureBar : 375,
      tareWeightKg: Number.isFinite(tareWeightKg) && tareWeightKg > 0 ? tareWeightKg : null,
      maxPayloadKg: Number.isFinite(maxPayloadKg) && maxPayloadKg > 0 ? maxPayloadKg : null,
      tubeMaterial: formData.tubeMaterial?.trim() || null,
      manufacturingStandard: formData.manufacturingStandard?.trim() || null,
    };

    try {
      setSaving(true);
      setFormError(null);
      setError(null);
      if (editingId) {
        const updated = await StorageService.updateModule(editingId, payload);
        setModules((prev) => prev.map((m) => (m.id === editingId ? updated : m)));
        setNotice(`Módulo "${updated.name}" actualizado.`);
      } else {
        const created = await StorageService.createModule(payload);
        setModules((prev) => [created, ...prev]);
        setActiveTab(created.type);
        setNotice(`Módulo "${created.name}" registrado.`);
      }
      setIsFormOpen(false);
      setEditingId(null);
      setShowAdvancedSpecs(false);
    } catch (err: unknown) {
      setFormError(extractApiError(err, 'Error al guardar el módulo.'));
    } finally {
      setSaving(false);
    }
  };

  const calculatedTotalLiters =
    (parseInt(numInputs.cylinderCount, 10) || 0) *
    (parseFloat(numInputs.cylinderCapacityLiters) || 0);

  return (
    <div className="w-full space-y-6 py-4 px-2 sm:px-4 font-sans">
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

      {/* Formulario Inline */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveForm}
          className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 sm:p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
            <span className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider">
              {editingId ? 'Editar Almacenamiento' : 'Registrar Nuevo Equipo de Almacenamiento'}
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-sans">
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                Identificación / Nombre del Equipo *
              </label>
              <input
                type="text"
                autoFocus
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full h-9 px-3 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-semibold focus:outline-none focus:border-[var(--color-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                Tipo *
              </label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, type: e.target.value as '' | MainTab }))
                }
                className="w-full h-9 px-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-semibold focus:outline-none focus:border-[var(--color-accent)] cursor-pointer"
              >
                <option value="" className="bg-white dark:bg-[#18181b]" />
                <option value="ESTACIONARIA" className="bg-white dark:bg-[#18181b]">
                  Cascada Estacionaria
                </option>
                <option value="TRANSPORTE" className="bg-white dark:bg-[#18181b]">
                  Módulo de Transporte
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                Cantidad de Tubos *
              </label>
              <NumericInput
                integerOnly
                value={numInputs.cylinderCount}
                onChange={(val) => setNumInputs((prev) => ({ ...prev, cylinderCount: val }))}
                ariaLabel="Cantidad de Tubos"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                Litros por Tubo *
              </label>
              <NumericInput
                value={numInputs.cylinderCapacityLiters}
                onChange={(val) =>
                  setNumInputs((prev) => ({ ...prev, cylinderCapacityLiters: val }))
                }
                ariaLabel="Litros por Tubo"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setShowAdvancedSpecs((prev) => !prev)}
              className="text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] flex items-center gap-1.5 cursor-pointer select-none"
            >
              <Sliders className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              <span>
                {showAdvancedSpecs
                  ? 'Ocultar Parámetros Avanzados'
                  : 'Especificaciones Técnicas Avanzadas (Opcional)'}
              </span>
            </button>

            {showAdvancedSpecs && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-sans mt-3 p-4 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)]">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Presión Trabajo (bar)
                  </label>
                  <NumericInput
                    value={numInputs.workingPressureBar}
                    onChange={(val) =>
                      setNumInputs((prev) => ({ ...prev, workingPressureBar: val }))
                    }
                    className="bg-[var(--color-surface)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Presión Prueba (bar)
                  </label>
                  <NumericInput
                    value={numInputs.testPressureBar}
                    onChange={(val) => setNumInputs((prev) => ({ ...prev, testPressureBar: val }))}
                    className="bg-[var(--color-surface)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Tara Vacío (kg)
                  </label>
                  <NumericInput
                    value={numInputs.tareWeightKg}
                    onChange={(val) => setNumInputs((prev) => ({ ...prev, tareWeightKg: val }))}
                    className="bg-[var(--color-surface)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Carga Máx. GNV (kg)
                  </label>
                  <NumericInput
                    value={numInputs.maxPayloadKg}
                    onChange={(val) => setNumInputs((prev) => ({ ...prev, maxPayloadKg: val }))}
                    className="bg-[var(--color-surface)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Material del Tubo
                  </label>
                  <input
                    type="text"
                    value={formData.tubeMaterial ?? ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, tubeMaterial: e.target.value }))
                    }
                    className="w-full h-9 px-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-semibold focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase block">
                    Norma Técnica
                  </label>
                  <input
                    type="text"
                    value={formData.manufacturingStandard ?? ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, manufacturingStandard: e.target.value }))
                    }
                    className="w-full h-9 px-3 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-semibold focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="p-3 bg-[var(--color-canvas)] border border-[var(--color-border)] rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono tabular-nums">
            <span className="text-[var(--color-text-secondary)]">
              Capacidad Estimada:{' '}
              <strong className="text-[var(--color-text-primary)]">
                {calculatedTotalLiters.toLocaleString()} Litros
              </strong>{' '}
              ({(calculatedTotalLiters / 1000).toFixed(2)} m³)
            </span>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
              <button
                type="button"
                onClick={handleCloseForm}
                className="px-3 py-2 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer font-sans"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white font-sans font-semibold cursor-pointer shadow-xs disabled:opacity-50"
              >
                {saving ? <Spinner size="xs" /> : <Check className="w-3.5 h-3.5" />}
                <span>
                  {saving
                    ? 'Guardando...'
                    : editingId
                    ? 'Actualizar Ficha'
                    : 'Guardar Almacenamiento'}
                </span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Selector de Categoría Principal y Buscador */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-2">
        <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas)] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('ESTACIONARIA')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'ESTACIONARIA'
                ? 'bg-white dark:bg-[#18181b] text-[var(--color-accent)] shadow-xs font-bold'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Building2 className="w-4 h-4 stroke-[2px]" />
            <span>Cascadas Estacionarias</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--color-surface)] border border-[var(--color-border)] tabular-nums">
              {stationaryModules.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TRANSPORTE')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
              activeTab === 'TRANSPORTE'
                ? 'bg-white dark:bg-[#18181b] text-[var(--color-accent)] shadow-xs font-bold'
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Truck className="w-4 h-4 stroke-[2px]" />
            <span>Módulos de Transporte</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-[var(--color-surface)] border border-[var(--color-border)] tabular-nums">
              {transportModules.length}
            </span>
          </button>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          ariaLabel="Buscar almacenamiento"
          className="w-full sm:w-72"
        />
      </div>

      {/* Tablas */}
      <div className="space-y-4">
        {loading ? (
          <LoadingState variant="panel" label="Cargando almacenamientos..." />
        ) : activeTab === 'ESTACIONARIA' ? (
          stationaryGroups.length === 0 ? (
            <EmptyState
              message={
                normalizedQuery
                  ? `No se encontraron cascadas estacionarias para "${searchQuery}".`
                  : 'No hay cascadas estacionarias registradas.'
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
            stationaryGroups.map((group) => {
              // Al buscar, auto-expandir grupos con coincidencias para evitar clics innecesarios
              const isExpanded = Boolean(normalizedQuery) || Boolean(expandedGroups[group.key]);

              return (
                <div
                  key={group.key}
                  className="border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] overflow-hidden shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className={`w-full flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[var(--color-canvas)] hover:bg-[var(--color-surface-hover)] ${
                      isExpanded ? 'border-b border-[var(--color-border)]' : ''
                    } transition-colors text-left cursor-pointer select-none`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-[var(--color-text-secondary)]">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                      <div className="flex items-center gap-2 min-w-0 truncate">
                        <Layers className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                        <h3 className="font-sans font-semibold text-sm text-[var(--color-text-primary)] truncate">
                          {group.label}
                        </h3>
                      </div>
                      <span className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] font-medium shrink-0 tabular-nums">
                        {group.unitCapText}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 font-mono text-xs text-[var(--color-text-secondary)] shrink-0 tabular-nums">
                      <span>{group.modules.length} equipos</span>
                      <span className="hidden md:inline font-bold text-[var(--color-text-primary)]">
                        {group.totalCapacityLiters.toLocaleString()} L
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <StorageModuleTable
                      modules={group.modules}
                      isTransport={false}
                      deletingId={deletingId}
                      onSelect={setSelectedModuleForDetail}
                      onEdit={handleOpenEdit}
                      onDelete={handleDeleteModule}
                    />
                  )}
                </div>
              );
            })
          )
        ) : filteredTransportModules.length === 0 ? (
          <EmptyState
            message={
              normalizedQuery
                ? `No se encontraron módulos de transporte para "${searchQuery}".`
                : 'No hay módulos de transporte registrados.'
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
          <div className="border border-[var(--color-border)] rounded-lg bg-[var(--color-surface)] overflow-hidden shadow-2xs">
            <button
              type="button"
              onClick={() => toggleGroup('transporte')}
              className={`w-full flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[var(--color-canvas)] hover:bg-[var(--color-surface-hover)] ${
                normalizedQuery || expandedGroups['transporte']
                  ? 'border-b border-[var(--color-border)]'
                  : ''
              } transition-colors text-left cursor-pointer select-none`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[var(--color-text-secondary)]">
                  {normalizedQuery || expandedGroups['transporte'] ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </span>
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <Truck className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
                  <h3 className="font-sans font-semibold text-sm text-[var(--color-text-primary)] truncate">
                    Semirremolques y Tráilers de Transporte Carretero
                  </h3>
                </div>
                <span className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] font-medium shrink-0">
                  Tubos Jumbo 40 ft
                </span>
              </div>

              <div className="flex items-center gap-4 font-mono text-xs text-[var(--color-text-secondary)] shrink-0 tabular-nums">
                <span>{filteredTransportModules.length} tráilers</span>
                <span className="hidden md:inline font-bold text-[var(--color-text-primary)]">
                  {transportTotalLiters.toLocaleString()} L
                </span>
              </div>
            </button>

            {(Boolean(normalizedQuery) || Boolean(expandedGroups['transporte'])) && (
              <StorageModuleTable
                modules={filteredTransportModules}
                isTransport
                deletingId={deletingId}
                onSelect={setSelectedModuleForDetail}
                onEdit={handleOpenEdit}
                onDelete={handleDeleteModule}
              />
            )}
          </div>
        )}
      </div>

      <StorageDetailModal
        module={selectedModuleForDetail}
        onClose={() => setSelectedModuleForDetail(null)}
        onEdit={(m) => handleOpenEdit(m)}
        onDelete={(id, name) => void handleDeleteModule(id, name)}
        deleting={Boolean(selectedModuleForDetail && deletingId === selectedModuleForDetail.id)}
      />
    </div>
  );
}
