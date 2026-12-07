import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Truck,
  Check,
  X,
  AlertCircle,
  Eye,
  Trash2,
  Droplets,
  Flame,
} from 'lucide-react';
import { StationDTO, StationService } from '../core/api/station.service';
import { TrailerService, TrailerUnitDTO } from '../core/api/trailer.service';
import { TripService, UatTripDTO, UnloadingPreviewResult } from '../core/api/trip.service';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';
import { useAuth } from '../context/AuthContext';
import DatePicker from '../components/DatePicker';
import { LoadingState, Spinner } from '../components/LoadingState';

type TripTab = 'list' | 'loading' | 'unloading';

interface UatTripsModuleProps {
  initialTab?: TripTab;
}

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

export default function UatTripsModule({ initialTab = 'list' }: UatTripsModuleProps) {
  const {
    isSuperAdmin,
    isAdminOrSuper,
    canOperateLoading,
    canOperateUnloading,
  } = useAuth();
  const navigate = useNavigate();
  const canLoad = canOperateLoading;
  const canUnload = canOperateUnloading;

  const [activeTab, setActiveTab] = useState<TripTab>(initialTab);

  useEffect(() => {
    if (initialTab === 'loading' && !canLoad) {
      navigate('/app/viajes', { replace: true });
      return;
    }
    if (initialTab === 'unloading' && !canUnload) {
      navigate('/app/viajes', { replace: true });
      return;
    }
    setActiveTab(initialTab);
  }, [initialTab, canLoad, canUnload, navigate]);
  const [dateFilter, setDateFilter] = useState<string>('');
  const [originStationFilter, setOriginStationFilter] = useState<string>('');

  const [trips, setTrips] = useState<UatTripDTO[]>([]);
  const [stations, setStations] = useState<StationDTO[]>([]);
  const [trailers, setTrailers] = useState<TrailerUnitDTO[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingBalanceId, setLoadingBalanceId] = useState<string | null>(null);
  const [loadingUnloadTrip, setLoadingUnloadTrip] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Selected trip detail / balance
  const [selectedTripDetail, setSelectedTripDetail] = useState<UatTripDTO | null>(null);

  // Tab 2: Loading / Requinte state
  const [loadingMode, setLoadingMode] = useState<'new' | 'requinte'>('new');
  const [targetTripForRequinteId, setTargetTripForRequinteId] = useState('');
  const [loadForm, setLoadForm] = useState({
    remisionNumber: '',
    originStationId: '',
    trailerId: '',
    tractorPlate: '',
    driverName: '',
    initialPressureBar: '',
    finalPressureBar: '',
    initialTempC: '',
    finalTempC: '',
    towerMeterInitial: '',
    towerMeterFinal: '',
    cvMeterInitial: '',
    cvMeterFinal: '',
    notes: '',
  });

  // Tab 3: Unloading Stop state
  const [unloadTripId, setUnloadTripId] = useState('');
  const [unloadStationId, setUnloadStationId] = useState('');
  const [isFinalStop, setIsFinalStop] = useState(false);
  const [uatTempC, setUatTempC] = useState('');
  const [administratorName, setAdministratorName] = useState('');
  const [massMeterKg, setMassMeterKg] = useState('');
  const [observations, setObservations] = useState('');
  const [cylinderRows, setCylinderRows] = useState<CylinderFormRow[]>([]);
  const [bankRows, setBankRows] = useState<BankFormRow[]>([]);
  const [unloadPreview, setUnloadPreview] = useState<UnloadingPreviewResult | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [trp, st, trl] = await Promise.all([
        TripService.getTrips(activeTab === 'unloading' ? { forUnloading: true } : undefined),
        StationService.getStations(),
        TrailerService.getTrailers(),
      ]);
      setTrips(trp);
      setStations(st);
      setTrailers(trl);

      if (!isAdminOrSuper && st.length === 1 && st[0]) {
        const ownStation = st[0];
        if (ownStation.stationType === 'MADRE') {
          setLoadForm((prev) => ({
            ...prev,
            originStationId: prev.originStationId || ownStation.id,
          }));
        } else {
          setUnloadStationId((prev) => prev || ownStation.id);
        }
      }
      setError(null);
    } catch (err) {
      console.error(err);
      setError('Error cargando viajes UAT y catálogos');
    } finally {
      setLoading(false);
    }
  }, [isAdminOrSuper, activeTab]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openForRequinteTrips = useMemo(
    () => trips.filter((t) => t.status === 'ABIERTO'),
    [trips]
  );

  const activeForUnloadingTrips = useMemo(
    () => trips.filter((t) => t.status !== 'CERRADO'),
    [trips]
  );

  const originStationOptions = useMemo(() => {
    const map = new Map<string, string>();
    stations
      .filter((s) => s.stationType === 'MADRE')
      .forEach((s) => map.set(s.id, s.name));
    trips.forEach((t) => {
      if (t.originStation?.id && t.originStation?.name) {
        map.set(t.originStation.id, t.originStation.name);
      }
    });
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [stations, trips]);

  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (originStationFilter && t.originStationId !== originStationFilter) {
        return false;
      }
      if (dateFilter) {
        const d = new Date(t.startedAt);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const localDateStr = `${yyyy}-${mm}-${dd}`;
        if (localDateStr !== dateFilter) return false;
      }
      return true;
    });
  }, [trips, originStationFilter, dateFilter]);

  const initUnloadingForTripAndStation = useCallback(
    async (tripId: string, stationId: string) => {
      const trip = trips.find((t) => t.id === tripId);
      const station = stations.find((s) => s.id === stationId);

      if (station) {
        setUatTempC('');
        setBankRows(
          station.banks.map((b) => ({
            bankId: b.id,
            bankLabel: b.label,
            totalCapacityLiters: b.totalCapacityLiters,
            pi: '',
            pf: '',
          }))
        );
      }

      if (trip) {
        const count = trip.trailer.cylinderCount;
        let lastStop =
          trip.unloadingStops.length > 0
            ? trip.unloadingStops[trip.unloadingStops.length - 1]
            : null;

        // Si el viaje tiene paradas previas pero el listado ligero no trajo lecturas de cilindros, consultar detalle bajo demanda
        if (lastStop && !lastStop.cylinderReadings) {
          try {
            setLoadingUnloadTrip(true);
            const fullTrip = await TripService.getTripById(trip.id);
            lastStop =
              fullTrip.unloadingStops.length > 0
                ? fullTrip.unloadingStops[fullTrip.unloadingStops.length - 1]
                : null;
          } catch {
            lastStop = null;
          } finally {
            setLoadingUnloadTrip(false);
          }
        }

        const nextRows: CylinderFormRow[] = Array.from({ length: count }, (_, idx) => {
          const cylNum = idx + 1;
          const prevReading = lastStop?.cylinderReadings?.find(
            (r) => r.cylinderNumber === cylNum
          );
          const initialPi = prevReading ? String(prevReading.finalPressureBar) : '';
          return {
            cylinderNumber: cylNum,
            pi: initialPi,
            pf: '',
          };
        });
        setCylinderRows(nextRows);
      }
    },
    [trips, stations]
  );

  useEffect(() => {
    if (activeTab === 'unloading') {
      if (unloadTripId || unloadStationId) {
        void initUnloadingForTripAndStation(unloadTripId, unloadStationId);
      }
    }
  }, [activeTab, unloadTripId, unloadStationId, initUnloadingForTripAndStation]);

  useEffect(() => {
    if (activeTab !== 'unloading' || !unloadTripId || !unloadStationId || cylinderRows.length === 0) {
      setUnloadPreview(null);
      setPreviewLoading(false);
      return;
    }

    const tempVal = parseFloat(uatTempC);
    if (!Number.isFinite(tempVal)) {
      setUnloadPreview(null);
      setPreviewLoading(false);
      return;
    }

    const hasAnyInput =
      cylinderRows.some((c) => (parseFloat(c.pi) || 0) > (parseFloat(c.pf) || 0)) ||
      bankRows.some((b) => (parseFloat(b.pf) || 0) > (parseFloat(b.pi) || 0));

    if (!hasAnyInput) {
      setUnloadPreview(null);
      setPreviewLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setPreviewLoading(true);
      void TripService.previewUnloadingStop(
        unloadTripId,
        {
          stationId: unloadStationId,
          isFinalStop,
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
        controller.signal
      )
        .then((res) => {
          if (!controller.signal.aborted) setUnloadPreview(res);
        })
        .catch(() => {
          if (!controller.signal.aborted) setUnloadPreview(null);
        })
        .finally(() => {
          if (!controller.signal.aborted) setPreviewLoading(false);
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activeTab, unloadTripId, unloadStationId, uatTempC, isFinalStop, cylinderRows, bankRows]);

  const handleOpenBalance = async (tripId: string) => {
    try {
      setError(null);
      setLoadingBalanceId(tripId);
      const detail = await TripService.getTripById(tripId);
      setSelectedTripDetail(detail);
    } catch {
      setError('No se pudo cargar el balance consolidado del viaje');
    } finally {
      setLoadingBalanceId(null);
    }
  };

  const handleSaveLoading = async () => {
    setError(null);
    setSuccessMsg(null);

    const pi = parseFloat(loadForm.initialPressureBar) || 0;
    const pf = parseFloat(loadForm.finalPressureBar) || 0;
    const ti = parseFloat(loadForm.initialTempC) || 0;
    const tf = parseFloat(loadForm.finalTempC) || 0;

    if (pf <= 0) {
      setError('La presión final de cargue debe ser mayor a 0.');
      return;
    }

    const optNum = (s: string): number | null => {
      const v = parseFloat(s);
      return Number.isFinite(v) && s.trim() !== '' ? v : null;
    };

    try {
      setSubmitting(true);
      if (loadingMode === 'new') {
        if (!loadForm.remisionNumber.trim() || !loadForm.originStationId || !loadForm.trailerId) {
          setError('Número de remisión, estación madre y placa de tráiler son obligatorios.');
          setSubmitting(false);
          return;
        }
        const created = await TripService.createTrip({
          remisionNumber: loadForm.remisionNumber.trim(),
          originStationId: loadForm.originStationId,
          trailerId: loadForm.trailerId,
          tractorPlate: loadForm.tractorPlate.trim() || null,
          driverName: loadForm.driverName.trim() || null,
          notes: loadForm.notes.trim() || null,
          initialLoading: {
            eventType: 'CARGUE_INICIAL',
            initialPressureBar: pi,
            finalPressureBar: pf,
            initialTempC: ti,
            finalTempC: tf,
            towerMeterInitial: optNum(loadForm.towerMeterInitial),
            towerMeterFinal: optNum(loadForm.towerMeterFinal),
            cvMeterInitial: optNum(loadForm.cvMeterInitial),
            cvMeterFinal: optNum(loadForm.cvMeterFinal),
            notes: loadForm.notes.trim() || null,
          },
        });
        setSuccessMsg(
          `Viaje remisión ${created.remisionNumber} creado (${created.totalCalculatedLoadedSm3.toFixed(1)} m³ estimados).`
        );
      } else {
        if (!targetTripForRequinteId) {
          setError('Selecciona el viaje al que deseas sumar el requinte.');
          setSubmitting(false);
          return;
        }
        const updated = await TripService.addLoadingEvent(targetTripForRequinteId, {
          eventType: 'REQUINTE',
          initialPressureBar: pi,
          finalPressureBar: pf,
          initialTempC: ti,
          finalTempC: tf,
          towerMeterInitial: optNum(loadForm.towerMeterInitial),
          towerMeterFinal: optNum(loadForm.towerMeterFinal),
          cvMeterInitial: optNum(loadForm.cvMeterInitial),
          cvMeterFinal: optNum(loadForm.cvMeterFinal),
          notes: loadForm.notes.trim() || null,
        });
        setSuccessMsg(
          `Requinte agregado a remisión ${updated.remisionNumber}. Total cargado: ${updated.totalCalculatedLoadedSm3.toFixed(1)} m³.`
        );
      }

      setTargetTripForRequinteId('');

      setLoadForm((prev) => ({
        ...prev,
        remisionNumber: '',
        initialPressureBar: '',
        finalPressureBar: '',
        initialTempC: '',
        finalTempC: '',
        towerMeterInitial: '',
        towerMeterFinal: '',
        cvMeterInitial: '',
        cvMeterFinal: '',
        notes: '',
      }));
      await loadData();
      navigate('/app/viajes');
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando operación de cargue');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveUnloading = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!unloadTripId || !unloadStationId || cylinderRows.length === 0) {
      setError('Selecciona viaje activo y estación destino.');
      return;
    }

    const tempVal = parseFloat(uatTempC);
    if (!Number.isFinite(tempVal)) {
      setError('Ingresa la temperatura de la UAT en °C.');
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

      setSuccessMsg(
        `Descargue registrado en remisión ${updated.remisionNumber}. Total UAT descargado: ${updated.totalUnloadedUatSm3.toFixed(1)} m³.`
      );
      setIsFinalStop(false);
      setAdministratorName('');
      setMassMeterKg('');
      setObservations('');
      await loadData();
      navigate('/app/viajes');
      void handleOpenBalance(updated.id);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setError(apiErr.response?.data?.error || 'Error guardando parada de descargue');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTrip = async (trip: UatTripDTO) => {
    if (!window.confirm(`¿Eliminar viaje remisión ${trip.remisionNumber} (${trip.trailer.plate})?`)) {
      return;
    }
    try {
      await TripService.deleteTrip(trip.id);
      if (selectedTripDetail?.id === trip.id) setSelectedTripDetail(null);
      await loadData();
    } catch {
      setError('No se pudo eliminar el viaje');
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === 'CERRADO') {
      return (
        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
          CERRADO
        </span>
      );
    }
    return (
      <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)]">
        {status}
      </span>
    );
  };

  const renderVariationBadge = (status: 'OK' | 'WARNING' | 'ALERT', pct: number) => {
    if (status === 'OK') {
      return (
        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-[var(--color-alert-green-bg)] border border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)] tabular-nums">
          {pct > 0 ? `+${pct}%` : `${pct}%`} · Dentro de rango
        </span>
      );
    }
    if (status === 'WARNING') {
      return (
        <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-[var(--color-alert-yellow-bg)] border border-[var(--color-alert-yellow-border)] text-[var(--color-alert-yellow-text)] tabular-nums">
          {pct > 0 ? `+${pct}%` : `${pct}%`} · Margen regulatorio
        </span>
      );
    }
    return (
      <span className="text-xs font-mono font-bold px-2.5 py-1 rounded bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] tabular-nums">
        {pct > 0 ? `+${pct}%` : `${pct}%`} · Fuera de tolerancia
      </span>
    );
  };

  const headerTitle =
    activeTab === 'loading'
      ? 'Cargue'
      : activeTab === 'unloading'
      ? 'Descargue'
      : 'Historial';

  const HeaderIcon =
    activeTab === 'loading' ? Flame : activeTab === 'unloading' ? Droplets : Truck;

  return (
    <div className="w-full max-w-7xl mx-auto space-y-6 py-4 px-2 sm:px-4 font-sans overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-[var(--color-border)] gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-accent)]">
            <HeaderIcon className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              {headerTitle}
            </h1>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 bg-[var(--color-alert-green-bg)] border border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)] rounded-md flex items-center gap-2 text-xs font-bold">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: LISTADO Y BALANCE */}
      {activeTab === 'list' && (
        <div className="space-y-5">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
                Fecha
              </label>
              <DatePicker
                value={dateFilter}
                onChange={setDateFilter}
                ariaLabel="Filtrar por fecha"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-1.5">
                Estación de Origen
              </label>
              <select
                value={originStationFilter}
                onChange={(e) => setOriginStationFilter(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] rounded focus:outline-none focus:border-[var(--color-accent)]"
              >
                <option value="" className="bg-white dark:bg-[#18181b]" />
                {originStationOptions.map((st) => (
                  <option key={st.id} value={st.id} className="bg-white dark:bg-[#18181b]">
                    {st.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <LoadingState variant="panel" label="Cargando viajes UAT..." />
          ) : filteredTrips.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-[var(--color-text-secondary)] border border-dashed border-[var(--color-border)] rounded-lg bg-[var(--color-surface)]">
              No hay viajes registrados para este filtro. Inicia un cargue en Estación Madre.
            </div>
          ) : (
            <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Remisión</th>
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Fecha</th>
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Placa UAT</th>
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Origen</th>
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Destino 1</th>
                      <th className="py-3 px-4 font-bold whitespace-nowrap">Destino 2</th>
                      <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Medido Torre (m³)</th>
                      <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Cargado Est. (m³)</th>
                      <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Descargado UAT (m³)</th>
                      <th className="py-3 px-4 font-bold text-center whitespace-nowrap">Estado</th>
                      <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {filteredTrips.map((trip) => (
                      <tr key={trip.id} className="hover:bg-[var(--color-surface-hover)]">
                        <td className="py-3 px-4 font-mono font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                          #{trip.remisionNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                          {new Date(trip.startedAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-[var(--color-accent)] whitespace-nowrap">
                          {trip.trailer.plate}
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-primary)] whitespace-nowrap">
                          {trip.originStation.name}
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                          {trip.unloadingStops[0]?.station?.name || '—'}
                        </td>
                        <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                          {trip.unloadingStops[1]?.station?.name || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)] whitespace-nowrap tabular-nums">
                          {trip.totalMeteredVolumeSm3 > 0
                            ? trip.totalMeteredVolumeSm3.toFixed(1)
                            : '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--color-text-primary)] whitespace-nowrap tabular-nums">
                          {trip.totalCalculatedLoadedSm3.toFixed(1)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[var(--color-accent)] whitespace-nowrap tabular-nums">
                          {trip.totalUnloadedUatSm3.toFixed(1)}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">{renderStatusBadge(trip.status)}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              type="button"
                              disabled={loadingBalanceId === trip.id}
                              onClick={() => void handleOpenBalance(trip.id)}
                              className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-accent)] cursor-pointer disabled:opacity-60"
                              title="Ver Balance del Viaje"
                            >
                              {loadingBalanceId === trip.id ? (
                                <Spinner size="xs" className="text-[var(--color-accent)]" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </button>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteTrip(trip)}
                                className="p-1.5 rounded text-[var(--color-alert-red-text)] hover:bg-[var(--color-alert-red-bg)] cursor-pointer"
                                title="Eliminar Viaje"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Panel de Balance Consolidado (Superficie 100% Sólida) */}
          {selectedTripDetail && selectedTripDetail.balance && (
            <div className="bg-[var(--color-surface)] border-2 border-[var(--color-accent-border)] rounded-lg p-5 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2.5">
                  <Flame className="w-5 h-5 text-[var(--color-accent)]" />
                  <div>
                    <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                      Balance Consolidado — Remisión #{selectedTripDetail.remisionNumber} ({selectedTripDetail.trailer.plate})
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      Origen: {selectedTripDetail.originStation.name} · Conductor:{' '}
                      {selectedTripDetail.driverName || 'No registrado'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {renderVariationBadge(
                    selectedTripDetail.balance.variation.status,
                    selectedTripDetail.balance.variation.variationPct
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedTripDetail(null)}
                    className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-secondary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
                  <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Medido Torre / CV
                  </span>
                  <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1 tabular-nums">
                    {selectedTripDetail.balance.meteredLoadedSm3.toFixed(1)} m³
                  </div>
                </div>
                <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
                  <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Cargado Estimado
                  </span>
                  <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1 tabular-nums">
                    {selectedTripDetail.balance.calculatedLoadedSm3.toFixed(1)} m³
                  </div>
                </div>
                <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
                  <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Descargado UAT
                  </span>
                  <div className="text-lg font-mono font-bold text-[var(--color-accent)] mt-1 tabular-nums">
                    {selectedTripDetail.balance.totalUnloadedUatSm3.toFixed(1)} m³
                  </div>
                </div>
                <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
                  <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Recibido Baterías EDS
                  </span>
                  <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1 tabular-nums">
                    {selectedTripDetail.balance.totalUnloadedBanksSm3.toFixed(1)} m³
                  </div>
                </div>
                <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
                  <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
                    Colchón Residual
                  </span>
                  <div className="text-lg font-mono font-bold text-[var(--color-text-secondary)] mt-1 tabular-nums">
                    {selectedTripDetail.balance.residualHeelSm3.toFixed(1)} m³
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-[var(--color-border)] rounded bg-[var(--color-canvas)] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[var(--color-border)]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                      Cargues en Estación Madre
                    </h4>
                  </div>
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                          <th className="py-2 px-3 font-bold">Evento</th>
                          <th className="py-2 px-3 font-bold text-right">P. Inicial (bar)</th>
                          <th className="py-2 px-3 font-bold text-right">P. Final (bar)</th>
                          <th className="py-2 px-3 font-bold text-right">Temp. (°C)</th>
                          <th className="py-2 px-3 font-bold text-right">Volumen (m³)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)] font-mono">
                        {selectedTripDetail.loadingEvents.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-2 px-3 font-sans font-medium text-[var(--color-text-primary)] whitespace-nowrap">
                              {ev.eventType === 'REQUINTE' ? 'Requinte' : 'Cargue Inicial'}
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--color-text-secondary)] tabular-nums">
                              {ev.initialPressureBar}
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--color-text-primary)] tabular-nums">
                              {ev.finalPressureBar}
                            </td>
                            <td className="py-2 px-3 text-right text-[var(--color-text-secondary)] tabular-nums">
                              {ev.finalTempC}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-[var(--color-accent)] tabular-nums">
                              {ev.calculatedVolumeSm3.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="border border-[var(--color-border)] rounded bg-[var(--color-canvas)] overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-[var(--color-border)]">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                      Paradas de Descargue en EDS
                    </h4>
                  </div>
                  {selectedTripDetail.unloadingStops.length === 0 ? (
                    <p className="p-4 text-xs text-[var(--color-text-secondary)]">Sin descargues aún.</p>
                  ) : (
                    <div className="overflow-x-auto w-full">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                            <th className="py-2 px-3 font-bold">Parada</th>
                            <th className="py-2 px-3 font-bold">Estación</th>
                            <th className="py-2 px-3 font-bold text-right">Temp. (°C)</th>
                            <th className="py-2 px-3 font-bold text-right">UAT (m³)</th>
                            <th className="py-2 px-3 font-bold text-right">Baterías (m³)</th>
                            <th className="py-2 px-3 font-bold text-center">Cierre</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)] font-mono">
                          {selectedTripDetail.unloadingStops.map((stop) => (
                            <tr key={stop.id}>
                              <td className="py-2 px-3 text-[var(--color-text-secondary)] tabular-nums">
                                #{stop.stopOrder}
                              </td>
                              <td className="py-2 px-3 font-sans font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                                {stop.station?.name || '—'}
                              </td>
                              <td className="py-2 px-3 text-right text-[var(--color-text-secondary)] tabular-nums">
                                {stop.uatTempC}
                              </td>
                              <td className="py-2 px-3 text-right font-bold text-[var(--color-accent)] tabular-nums">
                                {stop.totalUatVolumeSm3.toFixed(1)}
                              </td>
                              <td className="py-2 px-3 text-right text-[var(--color-text-primary)] tabular-nums">
                                {stop.totalBankVolumeSm3.toFixed(1)}
                              </td>
                              <td className="py-2 px-3 text-center font-sans">
                                {stop.isFinalStop ? (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)]">
                                    Último
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CARGUE Y REQUINTE */}
      {activeTab === 'loading' && (
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--color-border)]">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              Cargue y Requinte en Estación Madre
            </h2>
            <div className="grid grid-cols-2 gap-1 p-1 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
              <button
                type="button"
                onClick={() => setLoadingMode('new')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  loadingMode === 'new'
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                Nuevo Viaje
              </button>
              <button
                type="button"
                onClick={() => setLoadingMode('requinte')}
                className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer ${
                  loadingMode === 'requinte'
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              >
                Agregar Requinte
              </button>
            </div>
          </div>

          {loadingMode === 'new' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Número de Remisión *
                </label>
                <input
                  type="text"
                  value={loadForm.remisionNumber}
                  onChange={(e) => setLoadForm((p) => ({ ...p, remisionNumber: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Estación Madre *
                </label>
                <select
                  value={loadForm.originStationId}
                  onChange={(e) => setLoadForm((p) => ({ ...p, originStationId: e.target.value }))}
                  disabled={!isAdminOrSuper}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded disabled:opacity-75"
                >
                  {isAdminOrSuper && <option value="" className="bg-white dark:bg-[#18181b]" />}
                  {stations.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white dark:bg-[#18181b]">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Placa Tráiler UAT *
                </label>
                <select
                  value={loadForm.trailerId}
                  onChange={(e) => setLoadForm((p) => ({ ...p, trailerId: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
                >
                  <option value="" className="bg-white dark:bg-[#18181b]" />
                  {trailers.map((t) => (
                    <option key={t.id} value={t.id} className="bg-white dark:bg-[#18181b]">
                      {t.plate} ({t.cylinderCount} tubos)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Placa Cabezote
                </label>
                <input
                  type="text"
                  value={loadForm.tractorPlate}
                  onChange={(e) => setLoadForm((p) => ({ ...p, tractorPlate: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Conductor
                </label>
                <input
                  type="text"
                  value={loadForm.driverName}
                  onChange={(e) => setLoadForm((p) => ({ ...p, driverName: e.target.value }))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Viaje Activo para Agregar Requinte *
              </label>
              <select
                value={targetTripForRequinteId}
                onChange={(e) => setTargetTripForRequinteId(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
              >
                <option value="" className="bg-white dark:bg-[#18181b]" />
                {openForRequinteTrips.map((t) => (
                  <option key={t.id} value={t.id} className="bg-white dark:bg-[#18181b]">
                    #{t.remisionNumber} — {t.trailer.plate} ({t.totalCalculatedLoadedSm3.toFixed(1)} m³ cargados)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-2 border-t border-[var(--color-border)] grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Presión Inicial (bar)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.initialPressureBar}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    initialPressureBar: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Presión Final (bar) *
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.finalPressureBar}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    finalPressureBar: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Temp. Inicial (°C)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.initialTempC}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    initialTempC: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Temp. Final Salida (°C)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.finalTempC}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    finalTempC: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Torre Cargue Inicial
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.towerMeterInitial}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    towerMeterInitial: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Torre Cargue Final
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.towerMeterFinal}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    towerMeterFinal: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Corrector CV Inicial
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.cvMeterInitial}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    cvMeterInitial: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                Corrector CV Final
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={loadForm.cvMeterFinal}
                onFocus={(e) => e.target.select()}
                onChange={(e) =>
                  setLoadForm((p) => ({
                    ...p,
                    cvMeterFinal: sanitizeDecimalInput(e.target.value),
                  }))
                }
                className="w-full h-9 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => navigate('/app/viajes')}
              className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSaveLoading()}
              className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
            >
              {submitting ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
              {submitting
                ? 'Guardando...'
                : loadingMode === 'new'
                ? 'Crear Viaje y Cargue Inicial'
                : 'Guardar Requinte en el Viaje'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: DESCARGUE EN EDS (LLAVE POR LLAVE) */}
      {activeTab === 'unloading' && (
        <div className="space-y-6">
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-5 space-y-4">
            <h2 className="text-base font-semibold text-[var(--color-text-primary)] pb-3 border-b border-[var(--color-border)]">
              Datos de Parada y Descargue en Estación
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Viaje Activo *
                </label>
                <select
                  value={unloadTripId}
                  onChange={(e) => {
                    setUnloadTripId(e.target.value);
                    initUnloadingForTripAndStation(e.target.value, unloadStationId);
                  }}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono"
                >
                  <option value="" className="bg-white dark:bg-[#18181b]" />
                  {activeForUnloadingTrips.map((t) => (
                    <option key={t.id} value={t.id} className="bg-white dark:bg-[#18181b]">
                      #{t.remisionNumber} — {t.trailer.plate} ({t.unloadingStops.length} paradas)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Estación Destino *
                </label>
                <select
                  value={unloadStationId}
                  onChange={(e) => {
                    setUnloadStationId(e.target.value);
                    initUnloadingForTripAndStation(unloadTripId, e.target.value);
                  }}
                  disabled={!isAdminOrSuper}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded disabled:opacity-75"
                >
                  {isAdminOrSuper && <option value="" className="bg-white dark:bg-[#18181b]" />}
                  {stations.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white dark:bg-[#18181b]">
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Temp. UAT (°C) *
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={uatTempC}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setUatTempC(sanitizeDecimalInput(e.target.value))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Administrador EDS
                </label>
                <input
                  type="text"
                  value={administratorName}
                  onChange={(e) => setAdministratorName(e.target.value)}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
                  Lectura Medidor Másico
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={massMeterKg}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setMassMeterKg(sanitizeDecimalInput(e.target.value))}
                  className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono tabular-nums"
                />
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

            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[10px] font-mono uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <th className="py-2 px-4 w-24">Cilindro No.</th>
                    <th className="py-2 px-4">Presión Inicial (bar)</th>
                    <th className="py-2 px-4">Presión Final (bar)</th>
                    <th className="py-2 px-4 text-right">Presión Descargada (bar)</th>
                    <th className="py-2 px-4 text-right">Descargado (m³)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] font-mono">
                  {cylinderRows.map((row) => {
                    const piNum = parseFloat(row.pi) || 0;
                    const pfNum = parseFloat(row.pf) || 0;
                    const diff = Math.max(0, piNum - pfNum);
                    const cylVol = unloadPreview?.cylinders.find(
                      (c) => c.cylinderNumber === row.cylinderNumber
                    );
                    return (
                      <tr key={row.cylinderNumber} className="hover:bg-[var(--color-surface-hover)]">
                        <td className="py-2 px-4 font-bold text-[var(--color-text-primary)]">
                          Cilindro {row.cylinderNumber}
                        </td>
                        <td className="py-1.5 px-4">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.pi}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const val = sanitizeDecimalInput(e.target.value);
                              setCylinderRows((prev) =>
                                prev.map((c) =>
                                  c.cylinderNumber === row.cylinderNumber ? { ...c, pi: val } : c
                                )
                              );
                            }}
                            className="w-28 h-8 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded tabular-nums"
                          />
                        </td>
                        <td className="py-1.5 px-4">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.pf}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const val = sanitizeDecimalInput(e.target.value);
                              setCylinderRows((prev) =>
                                prev.map((c) =>
                                  c.cylinderNumber === row.cylinderNumber ? { ...c, pf: val } : c
                                )
                              );
                            }}
                            className="w-28 h-8 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-bold tabular-nums"
                          />
                        </td>
                        <td className="py-2 px-4 text-right font-semibold text-[var(--color-text-secondary)] tabular-nums">
                          {diff.toFixed(1)} bar
                        </td>
                        <td className="py-2 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                          {cylVol ? cylVol.volumeSm3.toFixed(2) : '0.00'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Captura de Almacenajes Locales de la EDS */}
          <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg overflow-hidden">
            <div className="px-5 py-3 bg-[var(--color-canvas)] border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                Almacenajes Locales de la Estación Receptora
              </span>
              {unloadPreview && bankRows.length > 0 && (
                <span className="text-xs font-mono font-bold text-[var(--color-accent)] tabular-nums">
                  Total ganado: {unloadPreview.totalBankVolumeSm3.toFixed(2)} m³
                </span>
              )}
            </div>

            {bankRows.length === 0 ? (
              <div className="p-6 text-xs text-[var(--color-text-secondary)]">
                Esta estación no tiene baterías configuradas. Se registrará únicamente el descargue de la UAT.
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
                  <tbody className="divide-y divide-[var(--color-border)] font-mono">
                    {bankRows.map((b) => {
                      const piNum = parseFloat(b.pi) || 0;
                      const pfNum = parseFloat(b.pf) || 0;
                      const diff = Math.max(0, pfNum - piNum);
                      const bankVol = unloadPreview?.banks.find(
                        (bk) => bk.bankId === b.bankId || bk.bankLabel === b.bankLabel
                      );
                      return (
                        <tr key={b.bankId} className="hover:bg-[var(--color-surface-hover)]">
                          <td className="py-2 px-4 font-sans font-semibold text-[var(--color-text-primary)]">
                            {b.bankLabel}
                          </td>
                          <td className="py-2 px-4 text-right text-[var(--color-text-secondary)] tabular-nums">
                            {b.totalCapacityLiters.toLocaleString()} L
                          </td>
                          <td className="py-1.5 px-4">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={b.pi}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = sanitizeDecimalInput(e.target.value);
                                setBankRows((prev) =>
                                  prev.map((row) =>
                                    row.bankId === b.bankId ? { ...row, pi: val } : row
                                  )
                                );
                              }}
                              className="w-28 h-8 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded tabular-nums"
                            />
                          </td>
                          <td className="py-1.5 px-4">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={b.pf}
                              onFocus={(e) => e.target.select()}
                              onChange={(e) => {
                                const val = sanitizeDecimalInput(e.target.value);
                                setBankRows((prev) =>
                                  prev.map((row) =>
                                    row.bankId === b.bankId ? { ...row, pf: val } : row
                                  )
                                );
                              }}
                              className="w-28 h-8 px-2.5 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-bold tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-4 text-right font-semibold text-[var(--color-text-secondary)] tabular-nums">
                            +{diff.toFixed(1)} bar
                          </td>
                          <td className="py-2 px-4 text-right font-bold text-[var(--color-accent)] tabular-nums">
                            {bankVol ? bankVol.calculatedVolumeSm3.toFixed(2) : '0.00'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
            <button
              type="button"
              onClick={() => navigate('/app/viajes')}
              className="px-4 py-2 text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={submitting || !unloadTripId}
              onClick={() => void handleSaveUnloading()}
              className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
            >
              {submitting ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
              {submitting ? 'Registrando descargue...' : 'Guardar Parada de Descargue'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
