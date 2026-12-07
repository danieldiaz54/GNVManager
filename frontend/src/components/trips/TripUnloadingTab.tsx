import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Droplets, Copy } from 'lucide-react';
import { StationService, StationSummaryDTO } from '../../core/api/station.service';
import { TripService, UatTripDTO, UnloadingPreviewResult } from '../../core/api/trip.service';
import { useDebouncedAbortable } from '../../core/hooks/useDebouncedAbortable';
import { useEnterNavigation } from '../../core/hooks/useEnterNavigation';
import { useStationDetail } from '../../core/hooks/useStationDetail';
import { extractApiError, isCanceledError } from '../../core/utils/apiError';
import { LoadingState, Spinner } from '../LoadingState';
import { AlertBanner } from '../ui/AlertBanner';
import { StationSelect } from '../ui/StationSelect';
import { NumericInput } from '../ui/NumericInput';

interface CylinderFormRow {
  cylinderNumber: number;
  pi: string;
  pf: string;
}

interface BankFormRow {
  bankId: string;
  bankLabel: string;
  totalCapacityLiters: number;
  pi: string;
  pf: string;
}

interface TripUnloadingTabProps {
  isAdminOrSuper: boolean;
  preselectedTripId?: string | null;
  onError: (message: string | null) => void;
  onSuccessNavigate: (message: string, openBalanceTripId?: string) => void;
}

export function TripUnloadingTab({
  isAdminOrSuper,
  preselectedTripId,
  onError,
  onSuccessNavigate,
}: TripUnloadingTabProps) {
  const navigate = useNavigate();

  const [activeTrips, setActiveTrips] = useState<UatTripDTO[]>([]);
  const [stations, setStations] = useState<StationSummaryDTO[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);

  const [unloadTripId, setUnloadTripId] = useState(preselectedTripId ?? '');
  const [unloadStationId, setUnloadStationId] = useState('');
  const [isFinalStop, setIsFinalStop] = useState(false);
  const [uatTempC, setUatTempC] = useState('');
  const [administratorName, setAdministratorName] = useState('');
  const [massMeterKg, setMassMeterKg] = useState('');
  const [observations, setObservations] = useState('');

  const [cylinderRows, setCylinderRows] = useState<CylinderFormRow[]>([]);
  const [bankRows, setBankRows] = useState<BankFormRow[]>([]);
  const [loadingUnloadTrip, setLoadingUnloadTrip] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [unloadPreview, setUnloadPreview] = useState<UnloadingPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const tripAbortRef = useRef<AbortController | null>(null);
  const { registerField, focusNextOrRun } = useEnterNavigation();

  // Reutiliza el hook desacoplado `useStationDetail` para cargar baterías activas bajo demanda
  const { loading: loadingStationBanks } = useStationDetail(unloadStationId, {
    activeBanksOnly: true,
    onLoaded: (station) => {
      setBankRows(
        station.banks.map((b) => ({
          bankId: b.id,
          bankLabel: b.label,
          totalCapacityLiters: b.totalCapacityLiters,
          pi: '',
          pf: '',
        }))
      );
    },
    onError: (msg) => {
      setBankRows([]);
      onError(msg);
    },
  });

  // Limpiar filas de bancos si se deselecciona la estación destino
  const handleStationSelectChange = (nextStationId: string) => {
    setUnloadStationId(nextStationId);
    if (!nextStationId) setBankRows([]);
  };

  // Carga inicial mínima: solo viajes abiertos para descargue + resumen de estaciones activas
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const load = async () => {
      try {
        setLoadingCatalogs(true);
        const [trp, st] = await Promise.all([
          TripService.getTrips({ forUnloading: true }, controller.signal),
          StationService.getStationsSummary({ activeOnly: true }),
        ]);
        if (!active) return;
        setActiveTrips(trp);
        setStations(st);

        if (!isAdminOrSuper && st.length === 1 && st[0] && st[0].stationType !== 'MADRE') {
          setUnloadStationId((prev) => prev || st[0]!.id);
        }
        onError(null);
      } catch (err: unknown) {
        if (active && !isCanceledError(err)) {
          onError(extractApiError(err, 'Error cargando viajes activos y estaciones.'));
        }
      } finally {
        if (active) setLoadingCatalogs(false);
      }
    };
    void load();
    return () => {
      active = false;
      controller.abort();
      tripAbortRef.current?.abort();
    };
  }, [isAdminOrSuper, onError]);

  // Efecto B (aislado): inicializar filas de cilindros al cambiar viaje (sin doble llamada)
  useEffect(() => {
    tripAbortRef.current?.abort();
    if (!unloadTripId) {
      setCylinderRows([]);
      setLoadingUnloadTrip(false);
      return;
    }

    const trip = activeTrips.find((t) => t.id === unloadTripId);
    if (!trip) {
      setCylinderRows([]);
      return;
    }

    const controller = new AbortController();
    tripAbortRef.current = controller;

    const initCylinders = async () => {
      const count = trip.trailer.cylinderCount;
      let lastStop =
        trip.unloadingStops.length > 0
          ? trip.unloadingStops[trip.unloadingStops.length - 1]
          : null;

      if (lastStop && !lastStop.cylinderReadings) {
        try {
          setLoadingUnloadTrip(true);
          const fullTrip = await TripService.getTripById(trip.id, controller.signal);
          if (controller.signal.aborted) return;
          lastStop =
            fullTrip.unloadingStops.length > 0
              ? fullTrip.unloadingStops[fullTrip.unloadingStops.length - 1]
              : null;
        } catch (err: unknown) {
          if (isCanceledError(err)) return;
          lastStop = null;
        } finally {
          if (!controller.signal.aborted) setLoadingUnloadTrip(false);
        }
      }

      if (controller.signal.aborted) return;

      // Mapa O(1) para precargar la presión final de la parada anterior como inicial de esta parada
      const prevPressureByCyl = new Map<number, number>();
      if (lastStop?.cylinderReadings) {
        for (const r of lastStop.cylinderReadings) {
          prevPressureByCyl.set(r.cylinderNumber, r.finalPressureBar);
        }
      }

      setCylinderRows(
        Array.from({ length: count }, (_, idx) => {
          const cylNum = idx + 1;
          const prevFinal = prevPressureByCyl.get(cylNum);
          return {
            cylinderNumber: cylNum,
            pi: prevFinal !== undefined ? String(prevFinal) : '',
            pf: '',
          };
        })
      );
    };

    void initCylinders();
  }, [unloadTripId, activeTrips]);

  const hasValidTemp = uatTempC.trim() !== '' && Number.isFinite(parseFloat(uatTempC));

  const hasAnyUnloadingInput = useMemo(
    () =>
      cylinderRows.some((c) => (parseFloat(c.pi) || 0) > (parseFloat(c.pf) || 0)) ||
      bankRows.some((b) => (parseFloat(b.pf) || 0) > (parseFloat(b.pi) || 0)),
    [cylinderRows, bankRows]
  );

  // Preview en vivo desacoplado de `isFinalStop` (marcar cierre nunca dispara recálculo inútil)
  const canPreview =
    Boolean(unloadTripId) &&
    Boolean(unloadStationId) &&
    cylinderRows.length > 0 &&
    hasValidTemp &&
    hasAnyUnloadingInput;

  useDebouncedAbortable({
    enabled: canPreview,
    delayMs: 300,
    deps: [unloadTripId, unloadStationId, uatTempC, cylinderRows, bankRows],
    onDisabled: () => {
      setUnloadPreview(null);
      setPreviewError(null);
      setPreviewLoading(false);
    },
    effect: async (signal) => {
      const tempVal = parseFloat(uatTempC);
      if (!Number.isFinite(tempVal)) return;

      setPreviewLoading(true);
      setPreviewError(null);
      try {
        const res = await TripService.previewUnloadingStop(
          unloadTripId,
          {
            stationId: unloadStationId,
            isFinalStop: false,
            uatTempC: tempVal,
            ambientTempC: tempVal,
            cylinders: cylinderRows.map((c) => ({
              cylinderNumber: c.cylinderNumber,
              initialPressureBar: parseFloat(c.pi) || 0,
              finalPressureBar: parseFloat(c.pf) || 0,
            })),
            banks: bankRows.map((b) => ({
              bankId: b.bankId,
              bankLabel: b.bankLabel,
              totalCapacityLiters: b.totalCapacityLiters,
              initialPressureBar: parseFloat(b.pi) || 0,
              finalPressureBar: parseFloat(b.pf) || 0,
            })),
          },
          signal
        );
        if (!signal.aborted) setUnloadPreview(res);
      } catch (err: unknown) {
        if (!isCanceledError(err) && !signal.aborted) {
          setUnloadPreview(null);
          setPreviewError(
            extractApiError(err, 'No fue posible estimar el volumen con las presiones ingresadas.')
          );
        }
      } finally {
        if (!signal.aborted) setPreviewLoading(false);
      }
    },
  });

  // Mapas O(1) para render de volúmenes estimados por cilindro y por batería
  const previewCylinderMap = useMemo(() => {
    const map = new Map<number, number>();
    if (unloadPreview) {
      for (const c of unloadPreview.cylinders) {
        map.set(c.cylinderNumber, c.volumeSm3);
      }
    }
    return map;
  }, [unloadPreview]);

  const previewBankMap = useMemo(() => {
    const map = new Map<string, number>();
    if (unloadPreview) {
      for (const bk of unloadPreview.banks) {
        if (bk.bankId) map.set(bk.bankId, bk.calculatedVolumeSm3);
        map.set(bk.bankLabel, bk.calculatedVolumeSm3);
      }
    }
    return map;
  }, [unloadPreview]);

  // Orden de navegación con Enter: Temp -> Cilindros (Pi -> Pf) -> Baterías (Pi -> Pf)
  const orderedFieldKeys = useMemo(() => {
    const keys: string[] = ['uatTemp'];
    for (const c of cylinderRows) {
      keys.push(`cyl-pi-${c.cylinderNumber}`, `cyl-pf-${c.cylinderNumber}`);
    }
    for (const b of bankRows) {
      keys.push(`bank-pi-${b.bankId}`, `bank-pf-${b.bankId}`);
    }
    return keys;
  }, [cylinderRows, bankRows]);

  // Atajo 1 clic: aplicar P. Inicial del cilindro #1 a todos los cilindros (ahorra 10+ digitaciones)
  const firstCylinderPi = cylinderRows[0]?.pi ?? '';
  const handleApplyInitialPressureToAll = () => {
    if (!firstCylinderPi.trim()) return;
    setCylinderRows((prev) => prev.map((c) => ({ ...c, pi: firstCylinderPi })));
  };

  const handleSaveUnloading = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    onError(null);

    if (!unloadTripId || !unloadStationId || cylinderRows.length === 0) {
      onError('Selecciona viaje activo y estación destino.');
      return;
    }

    const tempVal = parseFloat(uatTempC);
    if (!Number.isFinite(tempVal)) {
      onError('Ingresa la temperatura de la UAT en °C.');
      return;
    }

    const massVal = parseFloat(massMeterKg);

    try {
      setSubmitting(true);
      const updated = await TripService.addUnloadingStop(unloadTripId, {
        stationId: unloadStationId,
        isFinalStop,
        uatTempC: tempVal,
        ambientTempC: tempVal,
        massMeterKg: Number.isFinite(massVal) && massVal > 0 ? massVal : null,
        administratorName: administratorName.trim() || null,
        observations: observations.trim() || null,
        cylinders: cylinderRows.map((c) => ({
          cylinderNumber: c.cylinderNumber,
          initialPressureBar: parseFloat(c.pi) || 0,
          finalPressureBar: parseFloat(c.pf) || 0,
        })),
        banks: bankRows.map((b) => ({
          bankId: b.bankId,
          bankLabel: b.bankLabel,
          totalCapacityLiters: b.totalCapacityLiters,
          initialPressureBar: parseFloat(b.pi) || 0,
          finalPressureBar: parseFloat(b.pf) || 0,
        })),
      });

      onSuccessNavigate(
        `Descargue registrado en remisión ${updated.remisionNumber}. Total UAT descargado: ${updated.totalUnloadedUatSm3.toFixed(1)} m³.`,
        updated.id
      );
    } catch (err: unknown) {
      onError(extractApiError(err, 'Error guardando parada de descargue.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCatalogs) {
    return <LoadingState variant="panel" label="Cargando viajes activos y estaciones..." />;
  }

  return (
    <form onSubmit={handleSaveUnloading} className="space-y-6">
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
        <h2 className="text-base font-semibold text-[var(--color-text-primary)] pb-3 border-b border-[var(--color-border)]">
          Datos de Parada y Descargue en Estación
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1.5">
              Viaje Activo *
            </label>
            <select
              value={unloadTripId}
              onChange={(e) => setUnloadTripId(e.target.value)}
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono focus:outline-none focus:border-[var(--color-accent)]"
            >
              <option value="" className="bg-white dark:bg-[#18181b]" />
              {activeTrips.map((t) => (
                <option key={t.id} value={t.id} className="bg-white dark:bg-[#18181b]">
                  #{t.remisionNumber} — {t.trailer.plate} ({t.unloadingStops.length} paradas)
                </option>
              ))}
            </select>
          </div>

          <StationSelect
            label="Estación Destino"
            required
            value={unloadStationId}
            onChange={handleStationSelectChange}
            stations={stations}
            disabled={!isAdminOrSuper}
            allowEmpty={isAdminOrSuper}
          />

          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1.5">
              Temp. UAT (°C) *
            </label>
            <NumericInput
              ref={registerField('uatTemp')}
              value={uatTempC}
              onChange={setUatTempC}
              className="h-10"
              onEnter={() => focusNextOrRun(orderedFieldKeys, 'uatTemp')}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1.5">
              Administrador EDS
            </label>
            <input
              type="text"
              value={administratorName}
              onChange={(e) => setAdministratorName(e.target.value)}
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1.5">
              Lectura Medidor Másico
            </label>
            <NumericInput value={massMeterKg} onChange={setMassMeterKg} className="h-10" />
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isFinalStop}
                onChange={(e) => setIsFinalStop(e.target.checked)}
                className="accent-[var(--color-accent)] w-4 h-4"
              />
              Último traslado (cierre de viaje UAT)
            </label>
          </div>
        </div>
      </div>

      {previewError && <AlertBanner variant="error" message={previewError} />}

      {/* Captura Cilindro por Cilindro de la UAT */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
        <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {previewLoading || loadingUnloadTrip ? (
              <Spinner size="sm" className="text-[var(--color-accent)]" />
            ) : (
              <Droplets className="w-4 h-4 text-[var(--color-accent)]" />
            )}
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
              Presiones de la UAT
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cylinderRows.length > 1 && firstCylinderPi.trim() !== '' && (
              <button
                type="button"
                onClick={handleApplyInitialPressureToAll}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border border-[var(--color-accent-border)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)] hover:opacity-90 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Aplicar {firstCylinderPi} bar a todos
              </button>
            )}

            {loadingUnloadTrip ? (
              <span className="text-xs font-mono text-[var(--color-text-secondary)]">
                Cargando lecturas previas...
              </span>
            ) : previewLoading ? (
              <span className="text-xs font-mono text-[var(--color-text-secondary)]">
                Estimando descargue...
              </span>
            ) : unloadPreview ? (
              <span className="text-xs font-mono font-bold text-[var(--color-accent)] tabular-nums">
                Total descargado: {unloadPreview.totalUatVolumeSm3.toFixed(2)} m³
              </span>
            ) : null}
          </div>
        </div>

        {cylinderRows.length === 0 ? (
          <div className="p-6 text-xs font-mono text-[var(--color-text-secondary)]">
            Selecciona un viaje activo para habilitar los manómetros de los cilindros de la UAT.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-2 px-4 w-28">Cilindro No.</th>
                  <th className="py-2 px-4">Presión Inicial (bar)</th>
                  <th className="py-2 px-4">Presión Final (bar)</th>
                  <th className="py-2 px-4 text-right">Presión Descargada (bar)</th>
                  <th className="py-2 px-4 text-right">Descargado (m³)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                {cylinderRows.map((row) => {
                  const piNum = parseFloat(row.pi) || 0;
                  const pfNum = parseFloat(row.pf) || 0;
                  const diff = Math.max(0, piNum - pfNum);
                  const cylVol = previewCylinderMap.get(row.cylinderNumber);
                  const piKey = `cyl-pi-${row.cylinderNumber}`;
                  const pfKey = `cyl-pf-${row.cylinderNumber}`;
                  return (
                    <tr key={row.cylinderNumber} className="hover:bg-[var(--color-surface-hover)]">
                      <td className="py-2 px-4 font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                        Cilindro {row.cylinderNumber}
                      </td>
                      <td className="py-1.5 px-4">
                        <NumericInput
                          ref={registerField(piKey)}
                          value={row.pi}
                          onChange={(val) =>
                            setCylinderRows((prev) =>
                              prev.map((c) =>
                                c.cylinderNumber === row.cylinderNumber ? { ...c, pi: val } : c
                              )
                            )
                          }
                          ariaLabel={`Presión inicial cilindro ${row.cylinderNumber}`}
                          className="w-28 h-8 px-2.5"
                          onEnter={() => focusNextOrRun(orderedFieldKeys, piKey)}
                        />
                      </td>
                      <td className="py-1.5 px-4">
                        <NumericInput
                          ref={registerField(pfKey)}
                          value={row.pf}
                          onChange={(val) =>
                            setCylinderRows((prev) =>
                              prev.map((c) =>
                                c.cylinderNumber === row.cylinderNumber ? { ...c, pf: val } : c
                              )
                            )
                          }
                          ariaLabel={`Presión final cilindro ${row.cylinderNumber}`}
                          className="w-28 h-8 px-2.5"
                          inputClassName="font-bold"
                          onEnter={() => focusNextOrRun(orderedFieldKeys, pfKey)}
                        />
                      </td>
                      <td className="py-2 px-4 text-right font-semibold text-[var(--color-text-secondary)]">
                        {diff.toFixed(1)} bar
                      </td>
                      <td className="py-2 px-4 text-right font-bold text-[var(--color-accent)]">
                        {cylVol !== undefined ? cylVol.toFixed(2) : '0.00'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Captura de Almacenajes Locales de la EDS */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
        <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {loadingStationBanks && <Spinner size="xs" className="text-[var(--color-accent)]" />}
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
              Almacenajes Locales de la Estación Receptora
            </span>
          </div>
          {unloadPreview && bankRows.length > 0 && (
            <span className="text-xs font-mono font-bold text-[var(--color-accent)] tabular-nums">
              Total ganado: {unloadPreview.totalBankVolumeSm3.toFixed(2)} m³
            </span>
          )}
        </div>

        {loadingStationBanks ? (
          <div className="py-6 flex justify-center">
            <LoadingState variant="inline" label="Cargando baterías de la estación..." />
          </div>
        ) : bankRows.length === 0 ? (
          <div className="p-6 text-xs text-[var(--color-text-secondary)]">
            {unloadStationId
              ? 'Esta estación no tiene baterías activas configuradas. Se registrará únicamente el descargue de la UAT.'
              : 'Selecciona una estación destino para cargar sus almacenajes locales.'}
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                  <th className="py-2 px-4">Almacenaje EDS</th>
                  <th className="py-2 px-4 text-right">Capacidad</th>
                  <th className="py-2 px-4">Presión Inicial (bar)</th>
                  <th className="py-2 px-4">Presión Final (bar)</th>
                  <th className="py-2 px-4 text-right">Presión Ganada (bar)</th>
                  <th className="py-2 px-4 text-right">Ganado (m³)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                {bankRows.map((b) => {
                  const piNum = parseFloat(b.pi) || 0;
                  const pfNum = parseFloat(b.pf) || 0;
                  const diff = Math.max(0, pfNum - piNum);
                  const bankVol =
                    previewBankMap.get(b.bankId) ?? previewBankMap.get(b.bankLabel);
                  const piKey = `bank-pi-${b.bankId}`;
                  const pfKey = `bank-pf-${b.bankId}`;
                  return (
                    <tr key={b.bankId} className="hover:bg-[var(--color-surface-hover)]">
                      <td className="py-2 px-4 font-sans font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {b.bankLabel}
                      </td>
                      <td className="py-2 px-4 text-right text-[var(--color-text-secondary)] whitespace-nowrap">
                        {b.totalCapacityLiters.toLocaleString()} L
                      </td>
                      <td className="py-1.5 px-4">
                        <NumericInput
                          ref={registerField(piKey)}
                          value={b.pi}
                          onChange={(val) =>
                            setBankRows((prev) =>
                              prev.map((row) =>
                                row.bankId === b.bankId ? { ...row, pi: val } : row
                              )
                            )
                          }
                          ariaLabel={`Presión inicial ${b.bankLabel}`}
                          className="w-28 h-8 px-2.5"
                          onEnter={() => focusNextOrRun(orderedFieldKeys, piKey)}
                        />
                      </td>
                      <td className="py-1.5 px-4">
                        <NumericInput
                          ref={registerField(pfKey)}
                          value={b.pf}
                          onChange={(val) =>
                            setBankRows((prev) =>
                              prev.map((row) =>
                                row.bankId === b.bankId ? { ...row, pf: val } : row
                              )
                            )
                          }
                          ariaLabel={`Presión final ${b.bankLabel}`}
                          className="w-28 h-8 px-2.5"
                          inputClassName="font-bold"
                          onEnter={() => focusNextOrRun(orderedFieldKeys, pfKey)}
                        />
                      </td>
                      <td className="py-2 px-4 text-right font-semibold text-[var(--color-text-secondary)]">
                        +{diff.toFixed(1)} bar
                      </td>
                      <td className="py-2 px-4 text-right font-bold text-[var(--color-accent)]">
                        {bankVol !== undefined ? bankVol.toFixed(2) : '0.00'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Observaciones */}
      <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4">
        <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1.5">
          Observaciones
        </label>
        <input
          type="text"
          value={observations}
          onChange={(e) => setObservations(e.target.value)}
          className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
        />
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
        <button
          type="button"
          onClick={() => navigate('/app/viajes')}
          className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting || !unloadTripId}
          className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
        >
          {submitting ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
          {submitting ? 'Registrando descargue...' : 'Guardar Parada de Descargue'}
        </button>
      </div>
    </form>
  );
}
