import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Gauge,
  Check,
  AlertCircle,
  Clock,
  Flame,
  RotateCcw,
} from 'lucide-react';
import {
  StationDTO,
  StationInventorySnapshotDTO,
  StationService,
} from '../core/api/station.service';
import {
  AforoInstantResult,
  GasProfileDTO,
  thermodynamicsService,
} from '../core/api/thermodynamic.service';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';

export default function AforoCalculatorModule() {
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [gasProfiles, setGasProfiles] = useState<GasProfileDTO[]>([]);
  const [selectedStationId, setSelectedStationId] = useState('');
  const [selectedGasProfileId, setSelectedGasProfileId] = useState('');

  const [temperatureStr, setTemperatureStr] = useState('30');
  const [bankPressures, setBankPressures] = useState<Record<string, string>>({});
  const [snapshotType, setSnapshotType] = useState<'ADHOC' | 'MIDNIGHT_CUTOFF'>('ADHOC');
  const [notes, setNotes] = useState('');

  const [result, setResult] = useState<AforoInstantResult | null>(null);
  const [snapshots, setSnapshots] = useState<StationInventorySnapshotDTO[]>([]);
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
      initial[b.id] = '0';
    });
    setBankPressures(initial);
    setTemperatureStr(String(station.defaultTempC ?? 30));
    if (station.defaultGasProfileId) {
      setSelectedGasProfileId(station.defaultGasProfileId);
    }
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
        const [stList, gasList] = await Promise.all([
          StationService.getStations(),
          thermodynamicsService.getGasProfiles(),
        ]);
        setStations(stList);
        setGasProfiles(gasList);

        if (gasList.length > 0) {
          setSelectedGasProfileId(gasList[0].id);
        }

        const defaultStation =
          stList.find((s) => s.stationType === 'HIJA') ?? stList[0] ?? null;
        if (defaultStation) {
          setSelectedStationId(defaultStation.id);
          initializeStationBanks(defaultStation);
          void loadSnapshots(defaultStation.id);
        }
      } catch (err) {
        console.error(err);
        setError('Error cargando estaciones y fuentes de gas');
      } finally {
        setLoading(false);
      }
    };
    void init();
  }, [initializeStationBanks, loadSnapshots]);

  const handleStationChange = (nextId: string) => {
    setSelectedStationId(nextId);
    const st = stations.find((s) => s.id === nextId);
    if (st) {
      initializeStationBanks(st);
      void loadSnapshots(st.id);
    }
  };

  const hasAnyPressure = useMemo(() => {
    if (!selectedStation) return false;
    return selectedStation.banks.some((b) => {
      const p = parseFloat(bankPressures[b.id] ?? '0');
      return Number.isFinite(p) && p > 0;
    });
  }, [selectedStation, bankPressures]);

  const runAforoCalculation = useCallback(
    async (saveSnapshot = false) => {
      if (!selectedStation || selectedStation.banks.length === 0) return;

      const tempVal = parseFloat(temperatureStr);
      const safeTemp = Number.isFinite(tempVal) ? tempVal : selectedStation.defaultTempC;

      const banksPayload = selectedStation.banks.map((b) => {
        const p = parseFloat(bankPressures[b.id] ?? '0');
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
          gasProfileId: selectedGasProfileId || null,
          temperatureC: safeTemp,
          atmosphericPressureBar: selectedStation.atmosphericPressureBar,
          snapshotType,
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
      selectedGasProfileId,
      snapshotType,
      notes,
      loadSnapshots,
    ]
  );

  useEffect(() => {
    if (!selectedStation || selectedStation.banks.length === 0 || !hasAnyPressure) {
      if (!hasAnyPressure) setResult(null);
      return;
    }
    const timer = setTimeout(() => {
      void runAforoCalculation(false);
    }, 250);
    return () => clearTimeout(timer);
  }, [selectedStation, hasAnyPressure, bankPressures, temperatureStr, selectedGasProfileId, runAforoCalculation]);

  const handleResetZero = () => {
    if (!selectedStation) return;
    initializeStationBanks(selectedStation);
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
              Calculadora de Aforo Físico
            </h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Lectura de manómetros por módulo, temperatura real y corte de inventario en estación
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleResetZero}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] rounded-md cursor-pointer w-full sm:w-auto"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          Reiniciar a Cero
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
              : 'Calculadora en espera — ingresa presiones en bar'}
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

      {/* Parámetros de Estación, Temperatura y Gas */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Estación / EDS
          </label>
          <select
            value={selectedStationId}
            onChange={(e) => handleStationChange(e.target.value)}
            disabled={loading}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          >
            {stations.map((st) => (
              <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                {st.name} ({st.city} — {st.stationType})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Fuente de Gas (Cromatografía)
          </label>
          <select
            value={selectedGasProfileId}
            onChange={(e) => setSelectedGasProfileId(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
          >
            <option value="" className="bg-white dark:bg-[#18181b]">
              Gas estándar por defecto
            </option>
            {gasProfiles.map((gp) => (
              <option key={gp.id} value={gp.id} className="bg-white dark:bg-[#18181b]">
                {gp.name} ({gp.molarMass.toFixed(2)} g/mol)
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1.5">
            Temperatura Real (°C)
          </label>
          <div className="flex items-center h-10 px-3 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)]">
            <input
              type="text"
              inputMode="decimal"
              value={temperatureStr}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setTemperatureStr(sanitizeDecimalInput(e.target.value))}
              className="w-full bg-transparent text-xs font-mono text-[var(--color-text-primary)] focus:outline-none tabular-nums"
              placeholder="30"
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
              Lectura de Manómetros por Batería — {selectedStation.name}
            </span>
            <span className="text-xs font-mono text-[var(--color-text-secondary)] tabular-nums">
              {selectedStation.banks.length} módulos · Capacidad total{' '}
              {selectedStation.banks
                .reduce((acc, b) => acc + b.totalCapacityLiters, 0)
                .toLocaleString()}{' '}
              L
            </span>
          </div>

          {selectedStation.banks.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--color-text-secondary)]">
              Esta estación no tiene módulos registrados. Configúralos en Estaciones y Flota.
            </div>
          ) : (
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <th className="py-2.5 px-4 font-bold w-14">Orden</th>
                    <th className="py-2.5 px-4 font-bold">Módulo / Batería</th>
                    <th className="py-2.5 px-4 font-bold text-right">Configuración Física</th>
                    <th className="py-2.5 px-4 font-bold w-44">Presión Manómetro (bar)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Factor Z</th>
                    <th className="py-2.5 px-4 font-bold text-right">Volumen Est. (m³)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Masa Est. (kg)</th>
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
                          {bank.cylinderCount} cil · {bank.totalCapacityLiters.toLocaleString()} L
                        </td>
                        <td className="py-2 px-4">
                          <div className="flex items-center h-9 px-3 border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)]">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={bankPressures[bank.id] ?? '0'}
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
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] tabular-nums">
                          {bankRes ? bankRes.zFactor.toFixed(4) : '—'}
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
            <div className="p-4 bg-[var(--color-canvas)] border-t border-[var(--color-border)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row gap-3 flex-1">
                <select
                  value={snapshotType}
                  onChange={(e) =>
                    setSnapshotType(e.target.value as 'ADHOC' | 'MIDNIGHT_CUTOFF')
                  }
                  className="h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                >
                  <option value="ADHOC" className="bg-white dark:bg-[#18181b]">
                    Verificación física en turno
                  </option>
                  <option value="MIDNIGHT_CUTOFF" className="bg-white dark:bg-[#18181b]">
                    Corte diario 12:00 a.m.
                  </option>
                </select>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observaciones opcionales (ej. turno noche, operador)"
                  className="flex-1 h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
                />
              </div>

              <button
                type="button"
                disabled={!hasAnyPressure || saving}
                onClick={() => void runAforoCalculation(true)}
                className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50 disabled:cursor-not-allowed rounded cursor-pointer w-full lg:w-auto"
              >
                <Check className="w-4 h-4" />
                {saving ? 'Guardando corte...' : 'Guardar Corte de Manómetros'}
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
              Últimos Cortes de Manómetros — {selectedStation.name}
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
                    <th className="py-2.5 px-4 font-bold">Fecha y Hora</th>
                    <th className="py-2.5 px-4 font-bold">Tipo</th>
                    <th className="py-2.5 px-4 font-bold text-right">Temp. (°C)</th>
                    <th className="py-2.5 px-4 font-bold">Desglose por Módulo</th>
                    <th className="py-2.5 px-4 font-bold text-right">Total (m³)</th>
                    <th className="py-2.5 px-4 font-bold text-right">Total (kg)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono">
                  {snapshots.map((snap) => (
                    <tr key={snap.id} className="hover:bg-[var(--color-surface-hover)]">
                      <td className="py-2.5 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                        {new Date(snap.recordedAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-sans">
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                          {snap.snapshotType === 'MIDNIGHT_CUTOFF' ? 'Corte 12:00 a.m.' : 'Verificación'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--color-text-secondary)] tabular-nums">
                        {snap.temperatureC.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-4 font-sans text-[var(--color-text-secondary)]">
                        {snap.bankReadings
                          .map((r) => `${r.bankLabel}: ${r.pressureBar} bar (${r.volumeSm3.toFixed(0)} m³)`)
                          .join(' · ')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                        {snap.totalVolumeSm3.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[var(--color-text-primary)] tabular-nums">
                        {snap.totalMassKg.toFixed(2)}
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
