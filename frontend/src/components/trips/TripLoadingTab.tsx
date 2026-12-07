import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { StationService, StationSummaryDTO } from '../../core/api/station.service';
import { TrailerService, TrailerUnitDTO } from '../../core/api/trailer.service';
import { TripService, UatTripDTO } from '../../core/api/trip.service';
import { extractApiError, isCanceledError } from '../../core/utils/apiError';
import { useEnterNavigation } from '../../core/hooks/useEnterNavigation';
import { LoadingState, Spinner } from '../LoadingState';
import { StationSelect } from '../ui/StationSelect';
import { NumericInput } from '../ui/NumericInput';

interface TripLoadingTabProps {
  isAdminOrSuper: boolean;
  preselectedRequinteTripId?: string | null;
  onError: (message: string | null) => void;
  onSuccessNavigate: (message: string, openBalanceTripId?: string) => void;
}

const LOADING_NUMERIC_KEYS = [
  'pi',
  'pf',
  'ti',
  'tf',
  'towerInit',
  'towerFinal',
  'cvInit',
  'cvFinal',
] as const;

export function TripLoadingTab({
  isAdminOrSuper,
  preselectedRequinteTripId,
  onError,
  onSuccessNavigate,
}: TripLoadingTabProps) {
  const navigate = useNavigate();
  const [loadingMode, setLoadingMode] = useState<'new' | 'requinte'>(
    preselectedRequinteTripId ? 'requinte' : 'new'
  );
  const [targetTripForRequinteId, setTargetTripForRequinteId] = useState(
    preselectedRequinteTripId ?? ''
  );

  const [stations, setStations] = useState<StationSummaryDTO[]>([]);
  const [trailers, setTrailers] = useState<TrailerUnitDTO[]>([]);
  const [openTrips, setOpenTrips] = useState<UatTripDTO[]>([]);
  const [openTripsLoaded, setOpenTripsLoaded] = useState(false);

  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [loadingOpenTrips, setLoadingOpenTrips] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { registerField, focusNextOrRun } = useEnterNavigation();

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

  // Solo cargar estaciones madre activas y tráileres activos
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoadingCatalogs(true);
        const [st, trl] = await Promise.all([
          StationService.getStationsSummary({ activeOnly: true }),
          TrailerService.getTrailers({ activeOnly: true }),
        ]);
        if (!active) return;
        setStations(st);
        setTrailers(trl);

        if (!isAdminOrSuper && st.length === 1 && st[0]?.stationType === 'MADRE') {
          setLoadForm((prev) => ({
            ...prev,
            originStationId: prev.originStationId || st[0]!.id,
          }));
        }
        onError(null);
      } catch (err: unknown) {
        if (active) onError(extractApiError(err, 'Error cargando catálogos de cargue.'));
      } finally {
        if (active) setLoadingCatalogs(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [isAdminOrSuper, onError]);

  // Cargar viajes abiertos bajo demanda únicamente al usar modo Requinte
  useEffect(() => {
    if (loadingMode !== 'requinte' || openTripsLoaded) return;
    const controller = new AbortController();
    let active = true;
    const loadOpen = async () => {
      try {
        setLoadingOpenTrips(true);
        const list = await TripService.getTrips({ status: 'ABIERTO' }, controller.signal);
        if (active) {
          setOpenTrips(list);
          setOpenTripsLoaded(true);
        }
      } catch (err: unknown) {
        if (active && !isCanceledError(err)) {
          onError(extractApiError(err, 'Error cargando viajes abiertos para requinte.'));
        }
      } finally {
        if (active) setLoadingOpenTrips(false);
      }
    };
    void loadOpen();
    return () => {
      active = false;
      controller.abort();
    };
  }, [loadingMode, openTripsLoaded, onError]);

  const motherStations = useMemo(
    () => stations.filter((s) => s.stationType === 'MADRE'),
    [stations]
  );

  const handleSaveLoading = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    onError(null);

    const pi = parseFloat(loadForm.initialPressureBar) || 0;
    const pf = parseFloat(loadForm.finalPressureBar) || 0;
    const ti = parseFloat(loadForm.initialTempC) || 0;
    const tf = parseFloat(loadForm.finalTempC) || 0;

    if (pf <= 0) {
      onError('La presión final de cargue debe ser mayor a 0.');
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
          onError('Número de remisión, estación madre y placa de tráiler son obligatorios.');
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
        onSuccessNavigate(
          `Viaje remisión ${created.remisionNumber} creado (${created.totalCalculatedLoadedSm3.toFixed(1)} m³ estimados).`
        );
      } else {
        if (!targetTripForRequinteId) {
          onError('Selecciona el viaje al que deseas sumar el requinte.');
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
        onSuccessNavigate(
          `Requinte agregado a remisión ${updated.remisionNumber}. Total cargado: ${updated.totalCalculatedLoadedSm3.toFixed(1)} m³.`
        );
      }
    } catch (err: unknown) {
      onError(extractApiError(err, 'Error guardando operación de cargue.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingCatalogs) {
    return <LoadingState variant="panel" label="Cargando estaciones y flota UAT..." />;
  }

  return (
    <form
      onSubmit={handleSaveLoading}
      className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg p-6 space-y-6"
    >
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
              autoFocus
              value={loadForm.remisionNumber}
              onChange={(e) => setLoadForm((p) => ({ ...p, remisionNumber: e.target.value }))}
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>

          <StationSelect
            label="Estación Madre"
            required
            value={loadForm.originStationId}
            onChange={(val) => setLoadForm((p) => ({ ...p, originStationId: val }))}
            stations={motherStations}
            disabled={!isAdminOrSuper}
            allowEmpty={isAdminOrSuper}
          />

          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
              Placa Tráiler UAT *
            </label>
            <select
              value={loadForm.trailerId}
              onChange={(e) => setLoadForm((p) => ({ ...p, trailerId: e.target.value }))}
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono focus:outline-none focus:border-[var(--color-accent)]"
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
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded font-mono uppercase focus:outline-none focus:border-[var(--color-accent)]"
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
              className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-canvas)] rounded focus:outline-none focus:border-[var(--color-accent)]"
            />
          </div>
        </div>
      ) : loadingOpenTrips ? (
        <LoadingState variant="inline" label="Cargando viajes abiertos..." />
      ) : (
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Viaje Activo para Agregar Requinte *
          </label>
          <select
            value={targetTripForRequinteId}
            onChange={(e) => setTargetTripForRequinteId(e.target.value)}
            className="w-full h-10 px-3 text-xs border border-[var(--color-border)] bg-[var(--color-surface)] rounded font-mono focus:outline-none focus:border-[var(--color-accent)]"
          >
            <option value="" className="bg-white dark:bg-[#18181b]" />
            {openTrips.map((t) => (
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
          <NumericInput
            ref={registerField('pi')}
            value={loadForm.initialPressureBar}
            onChange={(val) => setLoadForm((p) => ({ ...p, initialPressureBar: val }))}
            className="h-10"
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'pi')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Presión Final (bar) *
          </label>
          <NumericInput
            ref={registerField('pf')}
            value={loadForm.finalPressureBar}
            onChange={(val) => setLoadForm((p) => ({ ...p, finalPressureBar: val }))}
            className="h-10"
            inputClassName="font-bold"
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'pf')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Temp. Inicial (°C)
          </label>
          <NumericInput
            ref={registerField('ti')}
            value={loadForm.initialTempC}
            onChange={(val) => setLoadForm((p) => ({ ...p, initialTempC: val }))}
            className="h-10"
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'ti')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Temp. Final Salida (°C)
          </label>
          <NumericInput
            ref={registerField('tf')}
            value={loadForm.finalTempC}
            onChange={(val) => setLoadForm((p) => ({ ...p, finalTempC: val }))}
            className="h-10"
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'tf')}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Torre Cargue Inicial
          </label>
          <NumericInput
            ref={registerField('towerInit')}
            value={loadForm.towerMeterInitial}
            onChange={(val) => setLoadForm((p) => ({ ...p, towerMeterInitial: val }))}
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'towerInit')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Torre Cargue Final
          </label>
          <NumericInput
            ref={registerField('towerFinal')}
            value={loadForm.towerMeterFinal}
            onChange={(val) => setLoadForm((p) => ({ ...p, towerMeterFinal: val }))}
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'towerFinal')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Corrector CV Inicial
          </label>
          <NumericInput
            ref={registerField('cvInit')}
            value={loadForm.cvMeterInitial}
            onChange={(val) => setLoadForm((p) => ({ ...p, cvMeterInitial: val }))}
            onEnter={() => focusNextOrRun(LOADING_NUMERIC_KEYS, 'cvInit')}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-[var(--color-text-secondary)] mb-1">
            Corrector CV Final
          </label>
          <NumericInput
            ref={registerField('cvFinal')}
            value={loadForm.cvMeterFinal}
            onChange={(val) => setLoadForm((p) => ({ ...p, cvMeterFinal: val }))}
            onEnter={() => void handleSaveLoading()}
          />
        </div>
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => navigate('/app/viajes')}
          className="px-4 py-2 min-h-[40px] text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] rounded cursor-pointer w-full sm:w-auto"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="flex items-center justify-center gap-1.5 px-5 py-2.5 min-h-[40px] text-xs font-semibold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded cursor-pointer w-full sm:w-auto disabled:opacity-50"
        >
          {submitting ? <Spinner size="sm" /> : <Check className="w-4 h-4" />}
          {submitting
            ? 'Guardando...'
            : loadingMode === 'new'
            ? 'Crear Viaje y Cargue Inicial'
            : 'Guardar Requinte en el Viaje'}
        </button>
      </div>
    </form>
  );
}
