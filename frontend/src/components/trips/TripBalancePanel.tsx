import { memo } from 'react';
import { Flame, X } from 'lucide-react';
import { UatTripDTO } from '../../core/api/trip.service';
import { VariationBadge } from '../ui/StatusBadge';

interface TripBalancePanelProps {
  trip: UatTripDTO;
  onClose: () => void;
}

/**
 * Panel reutilizable de Balance Consolidado de un viaje UAT (100% superficie sólida, tablas atómicas).
 */
export const TripBalancePanel = memo(function TripBalancePanel({
  trip,
  onClose,
}: TripBalancePanelProps) {
  if (!trip.balance) return null;

  return (
    <div className="bg-[var(--color-surface)] border-2 border-[var(--color-accent-border)] rounded-lg p-5 space-y-5 max-h-[90vh] overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2.5">
          <Flame className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              Balance Consolidado — Remisión #{trip.remisionNumber} ({trip.trailer.plate})
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Origen: {trip.originStation.name} · Conductor: {trip.driverName || 'No registrado'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <VariationBadge
            status={trip.balance.variation.status}
            pct={trip.balance.variation.variationPct}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar balance"
            className="p-1.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Medido Torre / CV
          </span>
          <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1">
            {trip.balance.meteredLoadedSm3.toFixed(1)} m³
          </div>
        </div>
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Cargado Estimado
          </span>
          <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1">
            {trip.balance.calculatedLoadedSm3.toFixed(1)} m³
          </div>
        </div>
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Descargado UAT
          </span>
          <div className="text-lg font-mono font-bold text-[var(--color-accent)] mt-1">
            {trip.balance.totalUnloadedUatSm3.toFixed(1)} m³
          </div>
        </div>
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Recibido Baterías EDS
          </span>
          <div className="text-lg font-mono font-bold text-[var(--color-text-primary)] mt-1">
            {trip.balance.totalUnloadedBanksSm3.toFixed(1)} m³
          </div>
        </div>
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-canvas)]">
          <span className="text-[10px] font-mono uppercase text-[var(--color-text-secondary)]">
            Colchón Residual
          </span>
          <div className="text-lg font-mono font-bold text-[var(--color-text-secondary)] mt-1">
            {trip.balance.residualHeelSm3.toFixed(1)} m³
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
              <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                {trip.loadingEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 px-3 font-sans font-medium text-[var(--color-text-primary)] whitespace-nowrap">
                      {ev.eventType === 'REQUINTE' ? 'Requinte' : 'Cargue Inicial'}
                    </td>
                    <td className="py-2 px-3 text-right text-[var(--color-text-secondary)]">
                      {ev.initialPressureBar}
                    </td>
                    <td className="py-2 px-3 text-right text-[var(--color-text-primary)]">
                      {ev.finalPressureBar}
                    </td>
                    <td className="py-2 px-3 text-right text-[var(--color-text-secondary)]">
                      {ev.finalTempC}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-[var(--color-accent)]">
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
          {trip.unloadingStops.length === 0 ? (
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
                <tbody className="divide-y divide-[var(--color-border)] font-mono tabular-nums">
                  {trip.unloadingStops.map((stop) => (
                    <tr key={stop.id}>
                      <td className="py-2 px-3 text-[var(--color-text-secondary)]">
                        #{stop.stopOrder}
                      </td>
                      <td className="py-2 px-3 font-sans font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {stop.station?.name || '—'}
                      </td>
                      <td className="py-2 px-3 text-right text-[var(--color-text-secondary)]">
                        {stop.uatTempC}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-[var(--color-accent)]">
                        {stop.totalUatVolumeSm3.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right text-[var(--color-text-primary)]">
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
  );
});
