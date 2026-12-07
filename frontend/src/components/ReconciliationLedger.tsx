import { useState, useMemo } from 'react';
import {
  History,
  Layers,
  Box,
  Eye,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { ReconciliationRecord } from '../core/api/reconciliation.service';
import {
  formatDate,
  formatTime,
  getReconciliationSaleVolume,
} from '../core/utils/formatters';
import { SearchInput } from './ui/SearchInput';
import { EmptyState } from './ui/EmptyState';
import { NumericInput } from './ui/NumericInput';
import { Spinner } from './LoadingState';

interface ReconciliationLedgerProps {
  records: ReconciliationRecord[];
  onAddSale: (id: string, vol: number) => Promise<void> | void;
  onSelectDetailRecord?: (record: ReconciliationRecord) => void;
  loadingDetailId?: string | null;
}

export default function ReconciliationLedger({
  records,
  onAddSale,
  onSelectDetailRecord,
  loadingDetailId = null,
}: ReconciliationLedgerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [saleInputVal, setSaleInputVal] = useState<string>('');
  const [savingId, setSavingId] = useState<string | null>(null);

  // Pasada única O(n) para mapa de ventas y totales consolidados
  const { saleById, totalDispatchedSm3, totalDispensedSm3, pendingCount } = useMemo(() => {
    const map = new Map<string, number | null>();
    let dispatched = 0;
    let dispensed = 0;
    let pending = 0;

    for (const r of records) {
      dispatched += r.calculatedVolumeSm3 || 0;
      const sale = getReconciliationSaleVolume(r);
      map.set(r.id, sale);
      if (sale === null) {
        pending += 1;
      } else {
        dispensed += sale;
      }
    }

    return {
      saleById: map,
      totalDispatchedSm3: dispatched,
      totalDispensedSm3: dispensed,
      pendingCount: pending,
    };
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return records;
    return records.filter(
      (record) =>
        record.id.toLowerCase().includes(query) ||
        (record.moduleIdentifier?.toLowerCase().includes(query) ?? false)
    );
  }, [records, searchTerm]);

  const startEditSale = (record: ReconciliationRecord) => {
    setEditingSaleId(record.id);
    const saleVol = saleById.get(record.id) ?? null;
    setSaleInputVal(saleVol !== null ? saleVol.toString() : '');
  };

  const saveEditSale = async (id: string) => {
    if (savingId) return;
    const val = parseFloat(saleInputVal);
    if (!Number.isNaN(val) && val >= 0) {
      setSavingId(id);
      try {
        await onAddSale(id, val);
      } finally {
        setSavingId(null);
      }
    }
    setEditingSaleId(null);
    setSaleInputVal('');
  };

  const globalVariationSm3 = totalDispensedSm3 - totalDispatchedSm3;
  const globalMermaPercent =
    totalDispatchedSm3 > 0 ? (globalVariationSm3 / totalDispatchedSm3) * 100 : 0;
  const isNormalTolerance = Math.abs(globalMermaPercent) <= 2.0;

  return (
    <div className="space-y-8 w-full font-sans">
      {/* 1. Tarjetas Ejecutivas Consolidadas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 tabular-nums">
        <div className="p-5 sm:p-6 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
          <span className="text-[11px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider block">
            Volumen Físico Despachado
          </span>
          <div className="flex items-baseline gap-2 mt-3">
            <span className="text-3xl sm:text-4xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              {totalDispatchedSm3.toLocaleString(undefined, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
            </span>
            <span className="text-sm font-mono text-[var(--color-text-secondary)]">Sm³</span>
          </div>
          <span className="text-[11px] text-[var(--color-text-secondary)] mt-4 block pt-3 border-t border-[var(--color-border)]">
            {records.length} despachos registrados
          </span>
        </div>

        <div className="p-5 sm:p-6 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
          <span className="text-[11px] font-mono text-[var(--color-text-secondary)] uppercase tracking-wider block">
            Ventas Registradas
          </span>
          <div className="flex items-baseline gap-2 mt-3">
            <span className="text-3xl sm:text-4xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
              {totalDispensedSm3.toLocaleString(undefined, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
            </span>
            <span className="text-sm font-mono text-[var(--color-text-secondary)]">Sm³</span>
          </div>
          <span className="text-[11px] text-[var(--color-text-secondary)] mt-4 block pt-3 border-t border-[var(--color-border)]">
            {pendingCount === 0
              ? '100% conciliado'
              : `${pendingCount} cargas pendientes de venta`}
          </span>
        </div>

        <div
          className={`p-5 sm:p-6 rounded-lg border sm:col-span-2 lg:col-span-1 ${
            isNormalTolerance
              ? 'bg-[var(--color-alert-green-bg)] border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)]'
              : 'bg-[var(--color-alert-red-bg)] border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider block font-bold">
              Variación Neta / Merma
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-[var(--color-surface)] font-bold border border-current">
              {isNormalTolerance ? 'En Tolerancia (≤2%)' : 'Alerta (>2%)'}
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-3">
            <span className="text-3xl sm:text-4xl font-sans font-semibold tracking-tight">
              {globalVariationSm3 > 0
                ? `+${globalVariationSm3.toFixed(1)}`
                : globalVariationSm3.toFixed(1)}
            </span>
            <span className="text-sm font-mono">Sm³</span>
            <span className="text-sm font-mono font-bold ml-auto bg-[var(--color-surface)] border border-current px-2 py-0.5 rounded-sm">
              {globalMermaPercent > 0
                ? `+${globalMermaPercent.toFixed(2)}`
                : globalMermaPercent.toFixed(2)}
              %
            </span>
          </div>
          <span className="text-[11px] mt-4 block pt-3 border-t border-current truncate">
            {globalVariationSm3 < 0
              ? 'Merma física frente a despacho'
              : globalVariationSm3 > 0
              ? 'Sobrante a favor de la estación'
              : 'Balance exacto (0 Sm³)'}
          </span>
        </div>
      </div>

      {/* Encabezado y Búsqueda */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-[var(--color-accent)] stroke-[1.8px]" />
          <h2 className="text-base sm:text-lg font-sans font-semibold text-[var(--color-text-primary)]">
            Cuenta de Balance
          </h2>
          <span className="text-xs font-mono px-2 py-0.5 rounded-sm bg-[var(--color-canvas)] text-[var(--color-text-secondary)] border border-[var(--color-border)] font-bold tabular-nums">
            {records.length}
          </span>
        </div>

        <SearchInput
          value={searchTerm}
          onChange={setSearchTerm}
          ariaLabel="Buscar por placa o ID"
          className="w-full sm:w-64"
        />
      </div>

      {/* Tabla Atómica */}
      {filteredRecords.length === 0 ? (
        <EmptyState
          message={
            searchTerm
              ? 'No se encontraron resultados con ese criterio.'
              : 'No hay despachos asentados en la cuenta de balance.'
          }
        />
      ) : (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[11px] text-[var(--color-text-secondary)] uppercase tracking-wider font-sans">
                <tr>
                  <th className="py-3.5 px-4 font-bold">Fecha</th>
                  <th className="py-3.5 px-4 font-bold">Hora</th>
                  <th className="py-3.5 px-4 font-bold">Operación</th>
                  <th className="py-3.5 px-4 font-bold">Unidad</th>
                  <th className="py-3.5 px-4 font-bold">P. Inicial</th>
                  <th className="py-3.5 px-4 font-bold">P. Final</th>
                  <th className="py-3.5 px-4 font-bold text-right">Volumen Sm³</th>
                  <th className="py-3.5 px-4 font-bold text-right">Masa kg</th>
                  <th className="py-3.5 px-4 font-bold text-right">Venta Estación</th>
                  <th className="py-3.5 px-4 font-bold text-center">Merma</th>
                  <th className="py-3.5 px-4 font-bold text-right font-sans">Acción</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredRecords.map((record) => {
                  const isRack =
                    record.recordType === 'RACK_PARENT' ||
                    record.recordType === 'MANIFOLD_PARENT';
                  const saleVol = saleById.get(record.id) ?? null;
                  const hasSale = saleVol !== null;
                  const variationSm3 = hasSale ? saleVol - record.calculatedVolumeSm3 : 0;
                  const percentage =
                    hasSale && record.calculatedVolumeSm3 > 0
                      ? (variationSm3 / record.calculatedVolumeSm3) * 100
                      : 0;
                  const isWarning = Math.abs(percentage) > 2;
                  const isEditingSale = editingSaleId === record.id;
                  const isSavingThis = savingId === record.id;
                  const opType = record.operationType || 'CARGUE';

                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-[var(--color-surface-hover)] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                        {formatDate(record.createdAt)}
                      </td>

                      <td className="py-3.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {formatTime(record.createdAt)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-bold border bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border-[var(--color-accent-border)]">
                          {opType}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {isRack ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)] font-bold text-[11px]">
                            <Layers className="w-3.5 h-3.5" />
                            {record.moduleIdentifier || 'Rack'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[var(--color-canvas)] border border-[var(--color-border)] text-[var(--color-text-primary)] font-bold text-[11px]">
                            <Box className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                            {record.moduleCapacityLiters.toLocaleString()} L
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {record.initialPressureBar.toFixed(0)} bar
                      </td>

                      <td className="py-3.5 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                        {record.finalPressureBar.toFixed(0)} bar
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-bold text-[var(--color-text-primary)]">
                        {record.calculatedVolumeSm3.toFixed(2)} Sm³
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap text-[var(--color-text-secondary)]">
                        {record.calculatedMassKg.toFixed(1)} kg
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {isEditingSale ? (
                          <div className="inline-flex items-center gap-1.5">
                            <NumericInput
                              autoFocus
                              value={saleInputVal}
                              onChange={setSaleInputVal}
                              onEnter={() => void saveEditSale(record.id)}
                              ariaLabel="Venta en estación"
                              className="w-24 h-8 text-right"
                            />
                            <button
                              type="button"
                              disabled={isSavingThis}
                              onClick={() => void saveEditSale(record.id)}
                              className="p-1.5 rounded-sm bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] cursor-pointer disabled:opacity-50"
                              title="Guardar"
                            >
                              {isSavingThis ? (
                                <Spinner size="xs" />
                              ) : (
                                <Check className="w-3.5 h-3.5 stroke-[2.5px]" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSaleId(null)}
                              className="p-1.5 rounded-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3.5 h-3.5 stroke-[2.5px]" />
                            </button>
                          </div>
                        ) : hasSale ? (
                          <button
                            type="button"
                            onClick={() => startEditSale(record)}
                            className="text-right font-bold text-[var(--color-text-primary)] hover:text-[var(--color-accent)] cursor-pointer"
                            title="Editar venta"
                          >
                            {saleVol.toFixed(2)} Sm³
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startEditSale(record)}
                            className="inline-flex items-center gap-1 text-[11px] font-sans font-bold text-[var(--color-alert-yellow-text)] hover:underline px-2.5 py-1 rounded-sm bg-[var(--color-alert-yellow-bg)] border border-[var(--color-alert-yellow-border)] cursor-pointer"
                          >
                            <span>Registrar</span>
                          </button>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {hasSale ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-bold border ${
                              isWarning
                                ? 'bg-[var(--color-alert-red-bg)] text-[var(--color-alert-red-text)] border-[var(--color-alert-red-border)]'
                                : 'bg-[var(--color-alert-green-bg)] text-[var(--color-alert-green-text)] border-[var(--color-alert-green-border)]'
                            }`}
                          >
                            {isWarning ? (
                              <AlertCircle className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {percentage > 0 ? '+' : ''}
                              {percentage.toFixed(1)}%
                            </span>
                          </span>
                        ) : (
                          <span className="text-[var(--color-text-secondary)] opacity-50">—</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-sans">
                        {isRack ? (
                          <button
                            type="button"
                            disabled={loadingDetailId === record.id}
                            onClick={() => onSelectDetailRecord?.(record)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-xs font-bold text-[var(--color-text-primary)] bg-[var(--color-surface)] hover:bg-[var(--color-canvas)] border border-[var(--color-border)] hover:border-[var(--color-accent)] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {loadingDetailId === record.id ? (
                              <Spinner size="xs" className="text-[var(--color-accent)]" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                            )}
                            <span>{loadingDetailId === record.id ? 'Cargando...' : 'Desglose'}</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[var(--color-text-secondary)]">
                            Individual
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
