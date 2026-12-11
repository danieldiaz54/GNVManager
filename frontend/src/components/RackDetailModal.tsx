import { useMemo, useState } from 'react';
import {
  X,
  Layers,
  AlertCircle,
  CheckCircle2,
  Table as TableIcon,
  LayoutGrid,
  Scale,
  Fuel,
  Gauge,
  Calendar,
  Box,
  TrendingDown,
  ArrowLeft,
  FileText,
  FileSpreadsheet,
} from 'lucide-react';
import { ReconciliationRecord, reconciliationService } from '../core/api/reconciliation.service';
import { kelvinToCelsius } from '../core/utils/UnitConversion';
import { getReconciliationSaleVolume } from '../core/utils/formatters';
import { extractApiError } from '../core/utils/apiError';
import { ModalShell } from './ui/ModalShell';
import { AlertBanner } from './ui/AlertBanner';
import { NumericInput } from './ui/NumericInput';
import { Spinner } from './LoadingState';

interface RackDetailModalProps {
  record: ReconciliationRecord | null;
  onClose: () => void;
  onBackToLedger?: () => void;
  onAddSale?: (id: string, volumeSm3: number) => Promise<void> | void;
}

export default function RackDetailModal({
  record,
  onClose,
  onBackToLedger,
  onAddSale,
}: RackDetailModalProps) {
  const [viewTab, setViewTab] = useState<'table' | 'matrix'>('table');
  const [saleInput, setSaleInput] = useState<string>('');
  const [savingSale, setSavingSale] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'csv' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const children = useMemo(() => record?.children ?? [], [record]);

  const childByPosition = useMemo(() => {
    const map = new Map<number, ReconciliationRecord>();
    for (const c of children) {
      if (typeof c.positionNumber === 'number') {
        map.set(c.positionNumber, c);
      }
    }
    return map;
  }, [children]);

  const childTotals = useMemo(() => {
    let capacityL = 0;
    let massKg = 0;
    for (const c of children) {
      capacityL += c.moduleCapacityLiters;
      massKg += c.calculatedMassKg;
    }
    return { capacityL, massKg };
  }, [children]);

  const handleExport = async (format: 'pdf' | 'csv') => {
    if (!record || exportingFormat) return;
    setError(null);
    setExportingFormat(format);
    try {
      await reconciliationService.exportLedgerReport(record.id, format);
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo exportar el reporte.'));
    } finally {
      setExportingFormat(null);
    }
  };

  if (!record) return null;

  const isRack = record.recordType === 'RACK_PARENT' || record.recordType === 'MANIFOLD_PARENT';
  const saleVol = getReconciliationSaleVolume(record);
  const hasSale = saleVol !== null;
  const variationSm3 = hasSale ? saleVol - record.calculatedVolumeSm3 : 0;
  const percentage =
    hasSale && record.calculatedVolumeSm3 > 0
      ? (variationSm3 / record.calculatedVolumeSm3) * 100
      : 0;
  const isWarning = Math.abs(percentage) > 2;

  const handleRegisterSale = async () => {
    if (savingSale) return;
    const val = parseFloat(saleInput);
    if (Number.isNaN(val) || val < 0 || !onAddSale) return;
    setError(null);
    setSavingSale(true);
    try {
      await onAddSale(record.id, val);
      setSaleInput('');
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo registrar la venta.'));
    } finally {
      setSavingSale(false);
    }
  };

  const renderSlot = (positionNumber: number) => {
    const child = childByPosition.get(positionNumber);

    if (!child) {
      return (
        <div
          key={`slot-${positionNumber}`}
          className="border border-[var(--color-border)] rounded-md p-4 flex flex-col items-center justify-center min-h-[120px] bg-[var(--color-canvas)]"
        >
          <span className="text-xs font-mono font-bold text-[var(--color-text-secondary)]">
            POS-{positionNumber.toString().padStart(2, '0')}
          </span>
          <span className="text-[10px] text-[var(--color-text-secondary)] mt-1">
            No registrada
          </span>
        </div>
      );
    }

    return (
      <div
        key={`slot-${positionNumber}`}
        className="border border-[var(--color-border)] rounded-md p-4 bg-[var(--color-surface)] shadow-none hover:border-[var(--color-text-primary)] transition-colors"
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2 mb-3">
          <span className="text-xs font-mono font-bold text-[var(--color-accent)]">
            POS-{positionNumber.toString().padStart(2, '0')}
          </span>
          <span className="text-xs font-mono text-[var(--color-text-secondary)] font-bold tabular-nums">
            {child.moduleCapacityLiters} L
          </span>
        </div>

        <div className="space-y-2 font-mono text-xs tabular-nums">
          <div className="flex justify-between items-baseline">
            <span className="text-[var(--color-text-secondary)] text-[10px] uppercase tracking-wider">
              Volumen:
            </span>
            <span className="font-bold text-[var(--color-text-primary)] text-sm">
              {child.calculatedVolumeSm3.toFixed(2)} Sm³
            </span>
          </div>
          <div className="flex justify-between items-baseline">
            <span className="text-[var(--color-text-secondary)] text-[10px] uppercase tracking-wider">
              Masa:
            </span>
            <span className="text-[var(--color-text-primary)] font-medium">
              {child.calculatedMassKg.toFixed(1)} kg
            </span>
          </div>
          <div className="flex justify-between items-baseline text-[11px] text-[var(--color-text-secondary)] pt-2 mt-2 border-t border-[var(--color-border)] font-bold">
            <span className="uppercase tracking-wider text-[10px]">Presión:</span>
            <span>
              {child.initialPressureBar.toFixed(0)} → {child.finalPressureBar.toFixed(0)} bar
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <ModalShell
      open
      onClose={onClose}
      maxWidthClass="max-w-[95vw] xl:max-w-[90vw] 2xl:max-w-[85vw]"
      contentClassName="flex flex-col overflow-hidden"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between px-4 sm:px-6 lg:px-8 py-4 sm:py-5 border-b border-[var(--color-border)] bg-[var(--color-canvas)] shrink-0">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="p-2.5 sm:p-3 rounded-md bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] shrink-0">
            <Layers className="w-5 h-5 sm:w-6 sm:h-6 stroke-[1.8px]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <h3 className="text-base sm:text-xl font-sans font-semibold text-[var(--color-text-primary)] truncate">
                Detalle de Carga: {record.moduleIdentifier || (isRack ? 'Rack 11P' : 'Módulo')}
              </h3>
              <span className="text-[10px] sm:text-[11px] font-mono font-bold px-2 py-0.5 rounded-sm bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] uppercase shrink-0">
                {children.length > 0 ? `${children.length} posiciones` : 'Registro Individual'}
              </span>
            </div>
            <div className="flex items-center gap-3 sm:gap-4 text-xs text-[var(--color-text-secondary)] font-mono mt-1">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                {new Date(record.createdAt).toLocaleString()}
              </span>
              <span className="opacity-70 truncate max-w-[120px] sm:max-w-none">
                ID: {record.id.slice(0, 8)}...
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          {isRack && children.length > 0 && (
            <div className="hidden sm:flex items-center p-1 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewTab('table')}
                className={`flex items-center gap-2 px-4 py-2 rounded-sm transition-all cursor-pointer ${
                  viewTab === 'table'
                    ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] font-bold border border-[var(--color-border)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
              >
                <TableIcon className="w-4 h-4" />
                <span>Tabla Detallada</span>
              </button>
              <button
                type="button"
                onClick={() => setViewTab('matrix')}
                className={`flex items-center gap-2 px-4 py-2 rounded-sm transition-all cursor-pointer ${
                  viewTab === 'matrix'
                    ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] font-bold border border-[var(--color-border)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Disposición Física</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 border-r border-[var(--color-border)] pr-2 sm:pr-4">
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('pdf')}
              className="inline-flex items-center justify-center h-8 sm:h-9 px-2.5 sm:px-3 text-xs font-bold text-[var(--color-text-primary)] bg-[var(--color-surface)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] rounded-md transition-all cursor-pointer disabled:opacity-50"
              title="Exportar Acta (PDF)"
            >
              {exportingFormat === 'pdf' ? (
                <Spinner size="xs" className="sm:mr-1.5" />
              ) : (
                <FileText className="w-4 h-4 sm:mr-1.5" />
              )}
              <span className="hidden sm:inline uppercase tracking-wider">PDF</span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => void handleExport('csv')}
              className="inline-flex items-center justify-center h-8 sm:h-9 px-2.5 sm:px-3 text-xs font-bold text-[var(--color-text-primary)] bg-[var(--color-surface)] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] rounded-md transition-all cursor-pointer disabled:opacity-50"
              title="Exportar Datos (CSV)"
            >
              {exportingFormat === 'csv' ? (
                <Spinner size="xs" className="sm:mr-1.5" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 sm:mr-1.5" />
              )}
              <span className="hidden sm:inline uppercase tracking-wider">CSV</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
            title="Cerrar (Esc)"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6 stroke-[1.8px]" />
          </button>
        </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 sm:space-y-6">
        {error && <AlertBanner variant="error" message={error} />}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 tabular-nums">
          <div className="p-4 sm:p-6 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-none">
            <div className="flex items-center justify-between text-[var(--color-text-secondary)] text-xs font-bold uppercase tracking-wider mb-2">
              <span>Volumen Consolidado</span>
              <Fuel className="w-4 h-4 text-[var(--color-accent)]" />
            </div>
            <p className="text-2xl sm:text-3xl font-sans font-semibold text-[var(--color-text-primary)]">
              {record.calculatedVolumeSm3.toFixed(2)}{' '}
              <span className="text-sm font-sans font-normal text-[var(--color-text-secondary)]">
                Sm³
              </span>
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-2 font-mono pt-2 border-t border-[var(--color-border)] opacity-80">
              Volumen Normalizado
            </p>
          </div>

          <div className="p-4 sm:p-6 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-none">
            <div className="flex items-center justify-between text-[var(--color-text-secondary)] text-xs font-bold uppercase tracking-wider mb-2">
              <span>Masa Total de Gas</span>
              <Scale className="w-4 h-4 text-[var(--color-accent)]" />
            </div>
            <p className="text-2xl sm:text-3xl font-sans font-semibold text-[var(--color-text-primary)]">
              {record.calculatedMassKg.toFixed(1)}{' '}
              <span className="text-sm font-sans font-normal text-[var(--color-text-secondary)]">
                kg
              </span>
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-2 font-mono pt-2 border-t border-[var(--color-border)] opacity-80">
              {record.moduleCapacityLiters.toLocaleString()} L capacidad
            </p>
          </div>

          <div className="p-4 sm:p-6 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] shadow-none">
            <div className="flex items-center justify-between text-[var(--color-text-secondary)] text-xs font-bold uppercase tracking-wider mb-2">
              <span>Presión Cabezal</span>
              <Gauge className="w-4 h-4 text-[var(--color-accent)]" />
            </div>
            <p className="text-2xl sm:text-3xl font-sans font-semibold text-[var(--color-text-primary)]">
              {record.initialPressureBar.toFixed(0)} → {record.finalPressureBar.toFixed(0)}{' '}
              <span className="text-sm font-sans font-normal text-[var(--color-text-secondary)]">
                bar
              </span>
            </p>
            <p className="text-xs text-[var(--color-text-secondary)] mt-2 font-mono pt-2 border-t border-[var(--color-border)] opacity-80">
              ΔP: +{(record.finalPressureBar - record.initialPressureBar).toFixed(0)} bar
            </p>
          </div>

          <div
            className={`p-4 sm:p-6 rounded-md border shadow-none ${
              !hasSale
                ? 'border-[var(--color-alert-yellow-border)] bg-[var(--color-alert-yellow-bg)]'
                : isWarning
                ? 'border-[var(--color-alert-red-border)] bg-[var(--color-alert-red-bg)]'
                : 'border-[var(--color-alert-green-border)] bg-[var(--color-alert-green-bg)]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider mb-2">
              <span className="text-[var(--color-text-primary)] opacity-80">
                Venta y Conciliación
              </span>
              {hasSale ? (
                isWarning ? (
                  <AlertCircle className="w-4 h-4 text-[var(--color-alert-red-text)]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-[var(--color-alert-green-text)]" />
                )
              ) : (
                <TrendingDown className="w-4 h-4 text-[var(--color-alert-yellow-text)]" />
              )}
            </div>

            {hasSale ? (
              <div>
                <p className="text-2xl sm:text-3xl font-sans font-semibold text-[var(--color-text-primary)]">
                  {saleVol.toFixed(2)}{' '}
                  <span className="text-sm font-sans font-normal text-[var(--color-text-secondary)]">
                    Sm³
                  </span>
                </p>
                <p
                  className={`text-xs font-mono font-bold mt-2 pt-2 border-t border-current opacity-90 ${
                    isWarning
                      ? 'text-[var(--color-alert-red-text)]'
                      : 'text-[var(--color-alert-green-text)]'
                  }`}
                >
                  Variación: {percentage > 0 ? '+' : ''}
                  {percentage.toFixed(2)}% ({variationSm3 > 0 ? '+' : ''}
                  {variationSm3.toFixed(2)} Sm³)
                </p>
              </div>
            ) : (
              <div>
                <span className="text-sm font-bold text-[var(--color-alert-yellow-text)] block mb-2">
                  Pendiente de Registro
                </span>
                <div className="flex items-center gap-2 mt-2">
                  <NumericInput
                    value={saleInput}
                    onChange={setSaleInput}
                    onEnter={() => void handleRegisterSale()}
                    ariaLabel="Venta registrada Sm3"
                    className="w-24"
                  />
                  <button
                    type="button"
                    disabled={savingSale}
                    onClick={() => void handleRegisterSale()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingSale && <Spinner size="xs" />}
                    <span>{savingSale ? 'Guardando...' : 'Guardar'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Breakdown of Positions */}
        {children.length > 0 ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4 mt-6">
              <div>
                <h4 className="text-lg font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
                  Desglose Individual de Cilindros ({children.length} Posiciones)
                </h4>
              </div>

              <div className="flex sm:hidden items-center p-1 rounded-md bg-[var(--color-canvas)] border border-[var(--color-border)] text-xs">
                <button
                  type="button"
                  onClick={() => setViewTab('table')}
                  className={`p-2 rounded-sm ${viewTab === 'table' ? 'bg-[var(--color-surface)] shadow-xs' : ''}`}
                  title="Tabla"
                >
                  <TableIcon className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('matrix')}
                  className={`p-2 rounded-sm ${viewTab === 'matrix' ? 'bg-[var(--color-surface)] shadow-xs' : ''}`}
                  title="Matriz"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>

            {viewTab === 'table' && (
              <div className="rounded-lg border border-[var(--color-border)] overflow-hidden bg-[var(--color-surface)] shadow-none">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead className="bg-[var(--color-canvas)] border-b border-[var(--color-border)] text-[11px] text-[var(--color-text-secondary)] uppercase tracking-wider font-sans">
                      <tr>
                        <th className="py-3.5 px-4 font-bold">Posición</th>
                        <th className="py-3.5 px-4 font-bold">Capacidad</th>
                        <th className="py-3.5 px-4 font-bold">P. Inicial</th>
                        <th className="py-3.5 px-4 font-bold">P. Final</th>
                        <th className="py-3.5 px-4 font-bold">ΔP</th>
                        <th className="py-3.5 px-4 font-bold">T. Inicial</th>
                        <th className="py-3.5 px-4 font-bold">T. Final</th>
                        <th className="py-3.5 px-4 font-bold">Masa Gas</th>
                        <th className="py-3.5 px-4 font-bold text-right">Volumen Sm³</th>
                        <th className="py-3.5 px-4 font-bold text-right">% Aporte</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {children.map((child) => {
                        const deltaP = child.finalPressureBar - child.initialPressureBar;
                        const contributionPct =
                          record.calculatedVolumeSm3 > 0
                            ? (child.calculatedVolumeSm3 / record.calculatedVolumeSm3) * 100
                            : 0;

                        return (
                          <tr
                            key={child.id}
                            className="hover:bg-[var(--color-surface-hover)] transition-colors"
                          >
                            <td className="py-3 px-4 font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] text-[var(--color-accent)]">
                                POS-{(child.positionNumber ?? 0).toString().padStart(2, '0')}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                              {child.moduleCapacityLiters.toLocaleString()} L
                            </td>
                            <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                              {child.initialPressureBar.toFixed(1)} bar
                            </td>
                            <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                              {child.finalPressureBar.toFixed(1)} bar
                            </td>
                            <td className="py-3 px-4 font-bold text-[var(--color-accent)] whitespace-nowrap">
                              {deltaP >= 0 ? `+${deltaP.toFixed(1)}` : deltaP.toFixed(1)} bar
                            </td>
                            <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                              {kelvinToCelsius(child.initialTempK).toFixed(1)} °C
                            </td>
                            <td className="py-3 px-4 text-[var(--color-text-secondary)] whitespace-nowrap">
                              {kelvinToCelsius(child.finalTempK).toFixed(1)} °C
                            </td>
                            <td className="py-3 px-4 font-bold text-[var(--color-text-primary)] whitespace-nowrap">
                              {child.calculatedMassKg.toFixed(2)} kg
                            </td>
                            <td className="py-3 px-4 text-right font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                              {child.calculatedVolumeSm3.toFixed(2)} Sm³
                            </td>
                            <td className="py-3 px-4 text-right text-[var(--color-text-secondary)] font-bold whitespace-nowrap">
                              {contributionPct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-[var(--color-canvas)] border-t border-[var(--color-border)] font-bold text-[var(--color-text-primary)]">
                      <tr>
                        <td className="py-3.5 px-4 uppercase text-[11px] tracking-wider font-sans">
                          Total
                        </td>
                        <td className="py-3.5 px-4">{childTotals.capacityL.toLocaleString()} L</td>
                        <td
                          colSpan={5}
                          className="py-3.5 px-4 text-[var(--color-text-secondary)] font-normal font-sans"
                        >
                          {children.length} cilindros conectados en paralelo
                        </td>
                        <td className="py-3.5 px-4">{childTotals.massKg.toFixed(2)} kg</td>
                        <td className="py-3.5 px-4 text-right">
                          {record.calculatedVolumeSm3.toFixed(2)} Sm³
                        </td>
                        <td className="py-3.5 px-4 text-right text-[var(--color-text-secondary)]">
                          100%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {viewTab === 'matrix' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                  {renderSlot(1)}
                  <div className="border border-dashed border-[var(--color-border)] rounded-md p-4 flex flex-col items-center justify-center min-h-[120px] opacity-40 bg-[var(--color-canvas)]">
                    <span className="text-xs font-mono font-bold text-[var(--color-text-secondary)] uppercase tracking-wider">
                      Espacio Vacío
                    </span>
                  </div>
                  {renderSlot(2)}
                  {renderSlot(3)}
                  {renderSlot(4)}
                  {renderSlot(5)}
                  {renderSlot(6)}
                  {renderSlot(7)}
                  {renderSlot(8)}
                  {renderSlot(9)}
                  {renderSlot(10)}
                  {renderSlot(11)}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-12 text-center border border-dashed border-[var(--color-border)] bg-[var(--color-canvas)] rounded-lg shadow-none">
            <Box className="w-12 h-12 mx-auto mb-4 text-[var(--color-text-secondary)] opacity-50" />
            <p className="text-base font-bold text-[var(--color-text-primary)]">
              Este registro no contiene posiciones subordinadas de rack.
            </p>
          </div>
        )}
      </div>

      {/* Modal Footer */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2 px-4 sm:px-8 py-4 border-t border-[var(--color-border)] bg-[var(--color-canvas)] shrink-0">
        <div className="text-xs text-[var(--color-text-secondary)] font-mono">
          {isRack ? 'Registro Jerárquico de Rack' : 'Registro Individual'}
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
          {onBackToLedger && (
            <button
              type="button"
              onClick={onBackToLedger}
              className="flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver a la Cuenta de Balance</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 text-xs font-bold rounded-md bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
