import { Fragment, useState, useEffect, useMemo, useCallback } from 'react';
import {
  Gauge,
  Check,
  AlertCircle,
  Clock,
  Flame,
  RotateCcw,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import {
  StationDTO,
  StationInventorySnapshotDTO,
  StationService,
} from '../core/api/station.service';
import {
  AforoInstantResult,
  thermodynamicsService,
} from '../core/api/thermodynamic.service';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';
import { useAuth } from '../context/AuthContext';

export default function AforoCalculatorModule() {
  const { isAdmin } = useAuth();
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [selectedStationId, setSelectedStationId] = useState('');

  const [temperatureStr, setTemperatureStr] = useState('');
  const [bankPressures, setBankPressures] = useState<Record<string, string>>({});
  const [snapshotType, setSnapshotType] = useState<'' | 'ADHOC' | 'MIDNIGHT_CUTOFF'>('');
  const [notes, setNotes] = useState('');

  const [result, setResult] = useState<AforoInstantResult | null>(null);
  const [snapshots, setSnapshots] = useState<StationInventorySnapshotDTO[]>([]);
  const [expandedSnapshotId, setExpandedSnapshotId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? null,
    [stations, selectedStationId]
  );

  const initializeStationBanks = useCallback((station: StationDTO) => {
    const initial: Record<string, string> = {};
    station.banks.forEach((b) => {
      initial[b.id] = '';
    });
    setBankPressures(initial);
    setTemperatureStr('');
    setNotes('');
    setResult(null);
    setSaveMessage(null);
    setError(null);
  }, []);

  const loadSnapshots = useCallback(async (stationId: string) => {
    if (!stationId) {
      setSnapshots([]);
      return;
    }
    try {
      const data = await StationService.getSnapshots(stationId);
      setSnapshots(data);
    } catch {
      setSnapshots([]);
    }
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const stList = await StationService.getStations();
        setStations(stList);

        if (!isAdmin && stList.length === 1 && stList[0]) {
          setSelectedStationId(stList[0].id);
          initializeStationBanks(stList[0]);
          void loadSnapshots(stList[0].id);
        }
      } catch (err) {
        console.error(err);
        setError('Error cargando estaciones');
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [isAdmin, initializeStationBanks, loadSnapshots]);

  const handleStationChange = (nextId: string) => {
    setSelectedStationId(nextId);
    const st = stations.find((s) => s.id === nextId);
    if (st) {
      initializeStationBanks(st);
      void loadSnapshots(st.id);
    } else {
      setBankPressures({});
      setTemperatureStr('');
      setNotes('');
      setSnapshotType('');
      setResult(null);
      setSnapshots([]);
      setSaveMessage(null);
      setError(null);
    }
  };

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

  const runAforoCalculation = useCallback(
    async (saveSnapshot = false) => {
      if (!selectedStation || selectedStation.banks.length === 0) return;

      const tempVal = parseFloat(temperatureStr);
      if (!Number.isFinite(tempVal)) {
        if (saveSnapshot) setError('Ingresa la temperatura en °C antes de guardar el corte.');
        return;
      }

      if (saveSnapshot && !snapshotType) {
        setError('Selecciona el tipo de corte antes de guardar.');
        return;
      }

      const banksPayload = selectedStation.banks.map((b) => {
        const p = parseFloat(bankPressures[b.id] ?? '');
        return {
          bankId: b.id,
          label: b.label,
          pressureBar: Number.isFinite(p) && p >= 0 ? p : 0,
          totalCapacityLiters: b.totalCapacityLiters,
        };
      });

      try {
        if (saveSnapshot) setSaving(true);
        else setCalculating(true);
        setError(null);
        setSaveMessage(null);

        const res = await thermodynamicsService.calculateInstantAforo({
          stationId: selectedStation.id,
          temperatureC: tempVal,
          atmosphericPressureBar: selectedStation.atmosphericPressureBar,
          snapshotType: snapshotType || 'ADHOC',
          saveSnapshot,
          notes: notes.trim() || null,
          banks: banksPayload,
        });

        setResult(res);
        if (saveSnapshot) {
          setSaveMessage(
            `Corte guardado: ${selectedStation.name} — ${res.totalVolumeSm3.toLocaleString()} m³`
          );
          setNotes('');
          await loadSnapshots(selectedStation.id);
        }
      } catch (err: unknown) {
        const apiErr = err as { response?: { data?: { error?: string } } };
        setError(apiErr.response?.data?.error || 'Error calculando el aforo físico');
      } finally {
        setCalculating(false);
        setSaving(false);
      }
    },
    [
      selectedStation,
      temperatureStr,
      bankPressures,
      snapshotType,
      notes,
      loadSnapshots,
    ]
  );

  useEffect(() => {
    if (!selectedStation || selectedStation.banks.length === 0 || !hasAnyPressure || !hasValidTemperature) {
      if (!hasAnyPressure || !hasValidTemperature) setResult(null);
      return;
    }
    const timer = setTimeout(() => {
      void runAforoCalculation(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedStation, hasAnyPressure, hasValidTemperature, bankPressures, temperatureStr, runAforoCalculation]);

  const handleResetZero = () => {
    if (isAdmin) {
      handleStationChange('');
    } else if (selectedStation) {
      initializeStationBanks(selectedStation);
      setSnapshotType('');
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
            <Gauge className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              Cálculo de Aforo
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetZero}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded-md cursor-pointer w-full sm:w-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          Limpiar Campos
        </button>
      </div>

      {/* Barra de Estado Compacta (~40px) */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 min-h-[42px] rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Flame className="w-4 h-4 text-[var(--color-accent)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--color-text-primary)] font-mono tabular-nums">
            {result
              ? `Inventario estimado: ${result.totalVolumeSm3.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m³ · ${result.totalMassKg.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg`
              : calculating
              ? 'Calculando inventario...'
              : 'Calculadora en espera — ingresa temperatura y presiones'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedStation && (
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)] tabular-nums">
              P. atm {selectedStation.atmosphericPressureBar.toFixed(3)} bar
            </span>
          )}
          {result && (
            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)] tabular-nums">
              {result.occupancyPercent}% ocupación (250 bar)
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {saveMessage && (
        <div className="p-3 bg-[var(--color-alert-green-bg)] border border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Parámetros de Estación y Temperatura */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Estación
          </label>
          <select
            value={selectedStationId}
            onChange={(e) => handleStationChange(e.target.value)}
            disabled={loading || !isAdmin}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)] disabled:opacity-75"
          >
            {isAdmin && <option value="" className="bg-white dark:bg-[#18181b]" />}
            {stations.map((st) => (
              <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                {st.name} ({st.city} — {st.stationType})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Temperatura (°C)
          </label>
          <div className="flex items-center h-10 px-3 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)]">
            <input
              type="text"
              inputMode="decimal"
              value={temperatureStr}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTemperatureStr(sanitizeDecimalInput(e.target.value))}
              className="w-full bg-transparent text-xs font-mono text-[var(--color-text-primary)] focus:outline-none tabular-nums"
            />
            <span className="text-xs font-mono text-[var(--color-text-secondary)] ml-2">°C</span>
          </div>
        </div>
      </div>

      {/* Tabla de Manómetros por Módulo */}
      {selectedStation && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
          <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
              Lectura de Manómetros
            </span>
          </div>

          {selectedStation.banks.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--color-text-secondary)]">
              Esta estación no tiene módulos registrados. Configúralos en Estaciones.
            </div>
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
                <tbody className="divide-y divide-[var(--color-border)]">
                  {selectedStation.banks.map((bank) => {
                    const bankRes = result?.banks.find((r) => r.bankId === bank.id);
                    return (
                      <tr key={bank.id} className="hover:bg-[var(--color-surface-hover)]">
                        <td className="py-3 px-4 font-mono font-bold text-[var(--color-text-secondary)]">
                          #{bank.displayOrder}
                        </td>
                        <td className="py-3 px-4 font-semibold text-[var(--color-text-primary)]">
                          {bank.label}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] tabular-nums">
                          {bank.cylinderCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] tabular-nums">
                          {bank.totalCapacityLiters.toLocaleString()}
                        </td>
                        <td className="py-2 px-4">
                          <div className="flex items-center h-9 px-3 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)]">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={bankPressures[bank.id] ?? ''}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = sanitizeDecimalInput(e.target.value);
                                setBankPressures((prev) => ({ ...prev, [bank.id]: val }));
                              }}
                              className="w-full bg-transparent text-xs font-mono font-bold text-[var(--color-text-primary)] focus:outline-none tabular-nums"
                            />
                            <span className="text-[11px] font-mono text-[var(--color-text-secondary)] ml-1.5">
                              bar
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-[var(--color-accent)] tabular-nums">
                          {bankRes ? bankRes.volumeSm3.toFixed(2) : '0.00'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-primary)] tabular-nums">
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
          {selectedStation.banks.length > 0 && (
            <div className="p-4 bg-[var(--color-canvas)] border-t border-[var(--color-border)] flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-3">
              <div className="flex flex-col sm:flex-row gap-3 flex-1">
                <div>
                  <label className="block text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Tipo de Corte
                  </label>
                  <select
                    value={snapshotType}
                    onChange={(e) =>
                      setSnapshotType(e.target.value as '' | 'ADHOC' | 'MIDNIGHT_CUTOFF')
                    }
                    className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                  >
                    <option value="" className="bg-white dark:bg-[#18181b]" />
                    <option value="ADHOC" className="bg-white dark:bg-[#18181b]">
                      Verificación física en turno
                    </option>
                    <option value="MIDNIGHT_CUTOFF" className="bg-white dark:bg-[#18181b]">
                      Corte diario 12:00 a.m.
                    </option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="block text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                    Observaciones
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={!hasAnyPressure || !hasValidTemperature || !snapshotType || saving}
                onClick={() => void runAforoCalculation(true)}
                className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded cursor-pointer w-full lg:w-auto"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Historial de Cortes Recientes */}
      {selectedStation && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
          <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[var(--color-accent)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
              Últimos Cortes
            </span>
          </div>

          {snapshots.length === 0 ? (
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
                    <th className="py-2.5 px-4 font-bold">Tipo</th>
                    <th className="py-2.5 px-4 font-bold text-right">Temp. (°C)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Módulos</th>
                    <th className="py-2.5 px-4 font-bold text-right">Total (m³)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Total (kg)</th>
                    <th className="py-2.5 px-4 font-bold text-center w-20">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono">
                  {snapshots.map((snap) => {
                    const recorded = new Date(snap.recordedAt);
                    const isExpanded = expandedSnapshotId === snap.id;
                    return (
                      <Fragment key={snap.id}>
                        <tr
                          onClick={() => setExpandedSnapshotId(isExpanded ? null : snap.id)}
                          className="hover:bg-[var(--color-surface-hover)] cursor-pointer"
                        >
                          <td className="py-2.5 px-4 text-[var(--color-text-primary)] whitespace-nowrap tabular-nums">
                            {recorded.toLocaleDateString()}
                          </td>
                          <td className="py-2.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                            {recorded.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-2.5 px-4 font-sans whitespace-nowrap">
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                              {snap.snapshotType === 'MIDNIGHT_CUTOFF' ? 'Corte 12:00 a.m.' : 'Verificación'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right text-[var(--color-text-secondary)] tabular-nums">
                            {snap.temperatureC.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-[var(--color-text-secondary)] tabular-nums">
                            {snap.bankReadings.length}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                            {snap.totalVolumeSm3.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-4 text-right text-[var(--color-text-primary)] tabular-nums">
                            {snap.totalMassKg.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedSnapshotId(isExpanded ? null : snap.id);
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
                            <td colSpan={8} className="p-4">
                              <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-md overflow-hidden">
                                <div className="overflow-x-auto w-full">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                                        <th className="py-2 px-4 font-bold">Módulo</th>
                                        <th className="py-2 px-4 font-bold text-right">Presión (bar)</th>
                                        <th className="py-2 px-4 font-bold text-right">Volumen (m³)</th>
                                        <th className="py-2 px-4 font-bold text-right">Masa (kg)</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[var(--color-border)] font-mono">
                                      {snap.bankReadings.map((r) => (
                                        <tr key={r.id}>
                                          <td className="py-2 px-4 font-sans font-medium text-[var(--color-text-primary)]">
                                            {r.bankLabel}
                                          </td>
                                          <td className="py-2 px-4 text-right text-[var(--color-text-secondary)] tabular-nums">
                                            {r.pressureBar.toFixed(1)}
                                          </td>
                                          <td className="py-2 px-4 text-right font-semibold text-[var(--color-accent)] tabular-nums">
                                            {r.volumeSm3.toFixed(2)}
                                          </td>
                                          <td className="py-2 px-4 text-right text-[var(--color-text-primary)] tabular-nums">
                                            {r.massKg.toFixed(2)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                                {snap.notes && (
                                  <div className="px-4 py-2 border-t border-[var(--color-border)] font-sans text-xs text-[var(--color-text-secondary)]">
                                    <span className="font-semibold text-[var(--color-text-primary)]">Observaciones:</span>{' '}
                                    {snap.notes}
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
      )}
    </div>
  );
}
