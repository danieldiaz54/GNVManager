import { Fragment, memo, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Gauge,
  Check,
  Clock,
  Flame,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  StationDTO,
  StationInventorySnapshotDTO,
  StationService,
  StationSummaryDTO,
} from '../core/api/station.service';
import {
  AforoInstantBankResult,
  AforoInstantResult,
  thermodynamicsService,
} from '../core/api/thermodynamic.service';
import { useAuth } from '../context/AuthContext';
import { useDebouncedAbortable } from '../core/hooks/useDebouncedAbortable';
import { useEnterNavigation } from '../core/hooks/useEnterNavigation';
import { extractApiError, isCanceledError } from '../core/utils/apiError';
import { formatDate, formatTime } from '../core/utils/formatters';
import { LoadingState, Spinner } from '../components/LoadingState';
import { PageHeader } from '../components/ui/PageHeader';
import { AlertBanner } from '../components/ui/AlertBanner';
import { StationSelect } from '../components/ui/StationSelect';
import { NumericInput } from '../components/ui/NumericInput';
import { EmptyState } from '../components/ui/EmptyState';

interface AforoSnapshotsTableProps {
  stationId: string;
  snapshots: StationInventorySnapshotDTO[];
  loading: boolean;
  snapshotDetails: Record<string, StationInventorySnapshotDTO>;
  onLoadSnapshotDetail: (stationId: string, snapshotId: string) => Promise<void>;
  loadingSnapshotDetailId: string | null;
}

/**
 * Tabla memoizada de cortes recientes con expansión bajo demanda (`GET /snapshots/:id`).
 * Aislada para que digitar presiones en el formulario nunca re-renderice el historial.
 */
const AforoSnapshotsTable = memo(function AforoSnapshotsTable({
  stationId,
  snapshots,
  loading,
  snapshotDetails,
  onLoadSnapshotDetail,
  loadingSnapshotDetailId,
}: AforoSnapshotsTableProps) {
  const [expandedSnapshotId, setExpandedSnapshotId] = useState<string | null>(null);

  // Al cambiar de estación, colapsar cualquier fila expandida
  useEffect(() => {
    setExpandedSnapshotId(null);
  }, [stationId]);

  const toggleExpand = (snap: StationInventorySnapshotDTO) => {
    if (expandedSnapshotId === snap.id) {
      setExpandedSnapshotId(null);
      return;
    }
    setExpandedSnapshotId(snap.id);
    const hasDetails = Boolean(snap.bankReadings) || Boolean(snapshotDetails[snap.id]?.bankReadings);
    if (!hasDetails) {
      void onLoadSnapshotDetail(stationId, snap.id);
    }
  };

  return (
    <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
      <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex items-center gap-2">
        <Clock className="w-4 h-4 text-[var(--color-accent)]" />
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
          Últimos Cortes
        </span>
      </div>

      {loading ? (
        <div className="py-8 flex justify-center">
          <LoadingState variant="inline" label="Cargando cortes recientes..." />
        </div>
      ) : snapshots.length === 0 ? (
        <div className="p-6 text-center text-xs font-mono text-[var(--color-text-secondary)]">
          Aún no hay cortes físicos guardados para esta estación.
        </div>
      ) : (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                <th className="py-2.5 px-4 font-bold">Fecha</th>
                <th className="py-2.5 px-4 font-bold">Hora</th>
                <th className="py-2.5 px-4 font-bold text-right">Temp. (°C)</th>
                <th className="py-2.5 px-4 font-bold text-right">Módulos</th>
                <th className="py-2.5 px-4 font-bold text-right">Total (m³)</th>
                <th className="py-2.5 px-4 font-bold text-right">Total (kg)</th>
                <th className="py-2.5 px-4 font-bold text-center w-20">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
              {snapshots.map((snap) => {
                const isExpanded = expandedSnapshotId === snap.id;
                const detailed = snapshotDetails[snap.id] ?? snap;
                const readings = detailed.bankReadings ?? [];
                const modulesCount =
                  detailed.bankReadings?.length ?? snap.bankReadingsCount ?? 0;
                const isLoadingDetail = loadingSnapshotDetailId === snap.id;

                return (
                  <Fragment key={snap.id}>
                    <tr
                      onClick={() => toggleExpand(snap)}
                      className="hover:bg-[var(--color-surface-hover)] cursor-pointer"
                    >
                      <td className="py-2.5 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                        {formatDate(snap.recordedAt)}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {formatTime(snap.recordedAt)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--color-text-secondary)]">
                        {snap.temperatureC.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--color-text-secondary)]">
                        {modulesCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)]">
                        {snap.totalVolumeSm3.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--color-text-primary)]">
                        {snap.totalMassKg.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(snap);
                          }}
                          className="p-1 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] cursor-pointer"
                          aria-label={isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[var(--color-canvas)]">
                        <td colSpan={7} className="p-4">
                          {isLoadingDetail ? (
                            <div className="py-4 flex justify-center">
                              <LoadingState variant="inline" label="Cargando lecturas del corte..." />
                            </div>
                          ) : (
                            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md overflow-hidden">
                              <div className="overflow-x-auto w-full">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                                      <th className="py-2 px-4 font-bold">Módulo</th>
                                      <th className="py-2 px-4 font-bold text-right">
                                        Presión (bar)
                                      </th>
                                      <th className="py-2 px-4 font-bold text-right">
                                        Volumen (m³)
                                      </th>
                                      <th className="py-2 px-4 font-bold text-right">Masa (kg)</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                                    {readings.map((r) => (
                                      <tr key={r.id}>
                                        <td className="py-2 px-4 font-sans font-medium text-[var(--color-text-primary)]">
                                          {r.bankLabel}
                                        </td>
                                        <td className="py-2 px-4 text-right text-[var(--color-text-secondary)]">
                                          {r.pressureBar.toFixed(1)}
                                        </td>
                                        <td className="py-2 px-4 text-right font-semibold text-[var(--color-accent)]">
                                          {r.volumeSm3.toFixed(2)}
                                        </td>
                                        <td className="py-2 px-4 text-right text-[var(--color-text-primary)]">
                                          {r.massKg.toFixed(2)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                              {detailed.notes && (
                                <div className="px-4 py-2 border-t border-[var(--color-border)] font-sans text-xs text-[var(--color-text-secondary)]">
                                  <span className="font-semibold text-[var(--color-text-primary)]">
                                    Observaciones:
                                  </span>{' '}
                                  {detailed.notes}
                                </div>
                              )}
                            </div>
                          )}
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
  );
});

export default function AforoCalculatorModule() {
  const { isAdminOrSuper, canSaveAforo } = useAuth();
  const [stationSummaries, setStationSummaries] = useState<StationSummaryDTO[]>([]);
  const [selectedStationId, setSelectedStationId] = useState('');
  const [selectedStation, setSelectedStation] = useState<StationDTO | null>(null);

  const [temperatureStr, setTemperatureStr] = useState('');
  const [bankPressures, setBankPressures] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');

  const [result, setResult] = useState<AforoInstantResult | null>(null);
  const [snapshots, setSnapshots] = useState<StationInventorySnapshotDTO[]>([]);
  const [snapshotDetails, setSnapshotDetails] = useState<
    Record<string, StationInventorySnapshotDTO>
  >({});
  const [loadingSnapshotDetailId, setLoadingSnapshotDetailId] = useState<string | null>(null);

  const [loadingStations, setLoadingStations] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const stationAbortRef = useRef<AbortController | null>(null);
  const { registerField, focusField, focusNextOrRun } = useEnterNavigation();

  const loadStationWorkspace = useCallback(
    async (stationId: string) => {
      stationAbortRef.current?.abort();

      if (!stationId) {
        setSelectedStation(null);
        setBankPressures({});
        setTemperatureStr('');
        setNotes('');
        setResult(null);
        setSnapshots([]);
        setSnapshotDetails({});
        setSaveMessage(null);
        setError(null);
        setLoadingDetail(false);
        setLoadingSnapshots(false);
        return;
      }

      const controller = new AbortController();
      stationAbortRef.current = controller;

      setLoadingDetail(true);
      setLoadingSnapshots(true);
      setSelectedStation(null);
      setBankPressures({});
      setTemperatureStr('');
      setNotes('');
      setResult(null);
      setSaveMessage(null);
      setError(null);
      setSnapshotDetails({});

      const detailPromise = StationService.getStationById(stationId, {
        activeBanksOnly: true,
        signal: controller.signal,
      })
        .then((st) => {
          if (controller.signal.aborted) return;
          setSelectedStation(st);
          const initial: Record<string, string> = {};
          for (const b of st.banks) {
            initial[b.id] = '';
          }
          setBankPressures(initial);
          // Enfocar temperatura automáticamente para captura rápida con teclado
          window.setTimeout(() => focusField('temp'), 0);
        })
        .catch((err: unknown) => {
          if (!isCanceledError(err)) {
            setError(extractApiError(err, 'Error cargando módulos de la estación.'));
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingDetail(false);
        });

      const snapshotsPromise = StationService.getSnapshots(stationId, {
        summary: true,
        signal: controller.signal,
      })
        .then((list) => {
          if (!controller.signal.aborted) setSnapshots(list);
        })
        .catch((err: unknown) => {
          if (!isCanceledError(err) && !controller.signal.aborted) {
            setSnapshots([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingSnapshots(false);
        });

      await Promise.all([detailPromise, snapshotsPromise]);
    },
    [focusField]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        setLoadingStations(true);
        const list = await StationService.getStationsSummary({ activeOnly: true });
        if (!active) return;
        setStationSummaries(list);

        if (!isAdminOrSuper && list.length === 1 && list[0]) {
          setSelectedStationId(list[0].id);
          void loadStationWorkspace(list[0].id);
        }
      } catch (err: unknown) {
        if (active) setError(extractApiError(err, 'Error cargando estaciones.'));
      } finally {
        if (active) setLoadingStations(false);
      }
    };

    void init();
    return () => {
      active = false;
      stationAbortRef.current?.abort();
    };
  }, [isAdminOrSuper, loadStationWorkspace]);

  const handleStationChange = (nextId: string) => {
    setSelectedStationId(nextId);
    void loadStationWorkspace(nextId);
  };

  const handleLoadSnapshotDetail = useCallback(async (stationId: string, snapshotId: string) => {
    setLoadingSnapshotDetailId(snapshotId);
    try {
      const detail = await StationService.getSnapshotById(stationId, snapshotId);
      setSnapshotDetails((prev) => ({ ...prev, [snapshotId]: detail }));
    } catch (err: unknown) {
      if (!isCanceledError(err)) {
        setError(extractApiError(err, 'No se pudo cargar el detalle del corte.'));
      }
    } finally {
      setLoadingSnapshotDetailId((curr) => (curr === snapshotId ? null : curr));
    }
  }, []);

  const hasAnyPressure = useMemo(() => {
    if (!selectedStation) return false;
    return selectedStation.banks.some((b) => {
      const p = parseFloat(bankPressures[b.id] ?? '');
      return Number.isFinite(p) && p > 0;
    });
  }, [selectedStation, bankPressures]);

  const hasValidTemperature = useMemo(() => {
    if (temperatureStr.trim() === '') return false;
    return Number.isFinite(parseFloat(temperatureStr));
  }, [temperatureStr]);

  // Mapa O(1) para lectura de resultados por módulo
  const resultBankMap = useMemo(() => {
    const map = new Map<string, AforoInstantBankResult>();
    if (result) {
      for (const b of result.banks) {
        if (b.bankId) map.set(b.bankId, b);
      }
    }
    return map;
  }, [result]);

  const orderedFieldKeys = useMemo(() => {
    if (!selectedStation) return ['temp'];
    const keys = ['temp', ...selectedStation.banks.map((b) => `bank-${b.id}`)];
    if (canSaveAforo) keys.push('notes');
    return keys;
  }, [selectedStation, canSaveAforo]);

  const buildBanksPayload = useCallback(() => {
    if (!selectedStation) return [];
    return selectedStation.banks.map((b) => {
      const p = parseFloat(bankPressures[b.id] ?? '');
      return {
        bankId: b.id,
        label: b.label,
        pressureBar: Number.isFinite(p) && p >= 0 ? p : 0,
        totalCapacityLiters: b.totalCapacityLiters,
      };
    });
  }, [selectedStation, bankPressures]);

  // Cálculo en vivo desacoplado de `notes` (escribir observaciones nunca dispara cálculos API)
  const canCalculateLive =
    Boolean(selectedStation) &&
    (selectedStation?.banks.length ?? 0) > 0 &&
    hasAnyPressure &&
    hasValidTemperature;

  useDebouncedAbortable({
    enabled: canCalculateLive,
    delayMs: 300,
    deps: [selectedStation, temperatureStr, bankPressures],
    onDisabled: () => {
      setResult(null);
      setCalculating(false);
    },
    effect: async (signal) => {
      if (!selectedStation) return;
      const tempVal = parseFloat(temperatureStr);
      if (!Number.isFinite(tempVal)) return;

      setCalculating(true);
      setError(null);
      try {
        const res = await thermodynamicsService.calculateInstantAforo(
          {
            stationId: selectedStation.id,
            temperatureC: tempVal,
            atmosphericPressureBar: selectedStation.atmosphericPressureBar,
            saveSnapshot: false,
            banks: buildBanksPayload(),
          },
          signal
        );
        if (!signal.aborted) setResult(res);
      } catch (err: unknown) {
        if (!isCanceledError(err) && !signal.aborted) {
          setError(extractApiError(err, 'Error calculando el aforo físico.'));
        }
      } finally {
        if (!signal.aborted) setCalculating(false);
      }
    },
  });

  const handleSaveSnapshot = useCallback(async () => {
    if (!selectedStation || selectedStation.banks.length === 0 || saving) return;
    const tempVal = parseFloat(temperatureStr);
    if (!Number.isFinite(tempVal)) {
      setError('Ingresa la temperatura en °C antes de guardar el corte.');
      return;
    }

    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const res = await thermodynamicsService.calculateInstantAforo({
        stationId: selectedStation.id,
        temperatureC: tempVal,
        atmosphericPressureBar: selectedStation.atmosphericPressureBar,
        saveSnapshot: true,
        notes: notes.trim() || null,
        banks: buildBanksPayload(),
      });

      setResult(res);
      setSaveMessage(
        `Corte guardado: ${selectedStation.name} — ${res.totalVolumeSm3.toLocaleString()} m³`
      );
      setNotes('');

      // Reutilizar el snapshot devuelto por el POST sin disparar un GET extra
      if (res.snapshot) {
        const savedSnap = res.snapshot;
        setSnapshots((prev) => [savedSnap, ...prev.filter((s) => s.id !== savedSnap.id)].slice(0, 20));
        setSnapshotDetails((prev) => ({ ...prev, [savedSnap.id]: savedSnap }));
      }
    } catch (err: unknown) {
      setError(extractApiError(err, 'Error guardando el corte físico.'));
    } finally {
      setSaving(false);
    }
  }, [selectedStation, saving, temperatureStr, notes, buildBanksPayload]);

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <PageHeader title="Cálculo de Aforo" icon={Gauge} />

      {/* Barra de Estado Compacta (~42px) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 min-h-[42px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          {calculating || loadingStations || loadingDetail ? (
            <Spinner size="sm" className="text-[var(--color-accent)]" />
          ) : (
            <Flame className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
          )}
          <span className="text-xs font-semibold text-[var(--color-text-primary)] font-mono tabular-nums">
            {loadingStations
              ? 'Cargando estaciones...'
              : loadingDetail
              ? 'Cargando módulos de la estación...'
              : calculating
              ? 'Calculando inventario...'
              : result
              ? `Inventario estimado: ${result.totalVolumeSm3.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} m³ · ${result.totalMassKg.toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} kg`
              : 'Calculadora en espera — ingresa temperatura y presiones'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          {selectedStation && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
              P. atm {selectedStation.atmosphericPressureBar.toFixed(3)} bar
            </span>
          )}
          {result && (
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)]">
              {result.occupancyPercent}% ocupación (250 bar)
            </span>
          )}
        </div>
      </div>

      {error && <AlertBanner variant="error" message={error} />}
      {saveMessage && <AlertBanner variant="success" message={saveMessage} />}

      {/* Parámetros de Estación y Temperatura */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <StationSelect
          label="Estación"
          value={selectedStationId}
          onChange={handleStationChange}
          stations={stationSummaries}
          disabled={loadingStations || !isAdminOrSuper}
          allowEmpty={isAdminOrSuper}
        />

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Temperatura (°C)
          </label>
          <NumericInput
            ref={registerField('temp')}
            value={temperatureStr}
            onChange={setTemperatureStr}
            unit="°C"
            ariaLabel="Temperatura en grados Celsius"
            onEnter={() => focusNextOrRun(orderedFieldKeys, 'temp')}
          />
        </div>
      </div>

      {loadingDetail && (
        <LoadingState variant="panel" label="Cargando módulos de la estación..." />
      )}

      {/* Tabla de Manómetros por Módulo */}
      {!loadingDetail && selectedStation && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
          <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
              Lectura de Manómetros
            </span>
          </div>

          {selectedStation.banks.length === 0 ? (
            <EmptyState
              dashed={false}
              message="Esta estación no tiene módulos activos registrados. Configúralos en Estaciones."
              className="border-0 rounded-none"
            />
          ) : (
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <th className="py-2.5 px-4 font-bold w-14">Orden</th>
                    <th className="py-2.5 px-4 font-bold">Módulo</th>
                    <th className="py-2.5 px-4 font-bold text-right">Cilindros</th>
                    <th className="py-2.5 px-4 font-bold text-right">Capacidad (L)</th>
                    <th className="py-2.5 px-4 font-bold w-44">Presión</th>
                    <th className="py-2.5 px-4 font-bold text-right">Volumen (m³)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Masa (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] tabular-nums">
                  {selectedStation.banks.map((bank) => {
                    const bankRes = resultBankMap.get(bank.id);
                    const fieldKey = `bank-${bank.id}`;
                    return (
                      <tr key={bank.id} className="hover:bg-[var(--color-surface-hover)]">
                        <td className="py-3 px-4 font-mono font-bold text-[var(--color-text-secondary)]">
                          #{bank.displayOrder}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[var(--color-text-primary)]">
                          {bank.label}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)]">
                          {bank.cylinderCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)]">
                          {bank.totalCapacityLiters.toLocaleString()}
                        </td>
                        <td className="py-2 px-4">
                          <NumericInput
                            ref={registerField(fieldKey)}
                            value={bankPressures[bank.id] ?? ''}
                            onChange={(val) =>
                              setBankPressures((prev) => ({ ...prev, [bank.id]: val }))
                            }
                            unit="bar"
                            ariaLabel={`Presión ${bank.label}`}
                            className="h-9"
                            inputClassName="font-bold"
                            onEnter={() => focusNextOrRun(orderedFieldKeys, fieldKey)}
                          />
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[var(--color-accent)]">
                          {bankRes ? bankRes.volumeSm3.toFixed(2) : '0.00'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-primary)]">
                          {bankRes ? bankRes.massKg.toFixed(2) : '0.00'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Barra de Guardado de Corte */}
          {canSaveAforo && selectedStation.banks.length > 0 && (
            <div className="p-4 bg-[var(--color-canvas)] border-t border-[var(--color-border)] flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
              <div className="flex-1">
                <label className="block text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Observaciones
                </label>
                <input
                  ref={registerField('notes')}
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && hasAnyPressure && hasValidTemperature && !saving) {
                      e.preventDefault();
                      void handleSaveSnapshot();
                    }
                  }}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                />
              </div>

              <button
                type="button"
                disabled={!hasAnyPressure || !hasValidTemperature || saving}
                onClick={() => void handleSaveSnapshot()}
                className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded cursor-pointer w-full lg:w-auto"
              >
                {saving ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Historial de Cortes Recientes (Memoizado + Expansión bajo demanda) */}
      {selectedStationId && !loadingDetail && selectedStation && (
        <AforoSnapshotsTable
          stationId={selectedStation.id}
          snapshots={snapshots}
          loading={loadingSnapshots}
          snapshotDetails={snapshotDetails}
          onLoadSnapshotDetail={handleLoadSnapshotDetail}
          loadingSnapshotDetailId={loadingSnapshotDetailId}
        />
      )}
    </div>
  );
}
