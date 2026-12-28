import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Layers, History } from 'lucide-react';
import DispatchConsole from '../components/DispatchConsole';
import ReconciliationLedger from '../components/ReconciliationLedger';
import RackDetailModal from '../components/RackDetailModal';
import { LoadingState } from '../components/LoadingState';
import { AlertBanner } from '../components/ui/AlertBanner';
import {
  reconciliationService,
  SaveRackDTO,
  ReconciliationRecord,
} from '../core/api/reconciliation.service';
import { getReconciliationSaleVolume } from '../core/utils/formatters';
import { extractApiError, isCanceledError } from '../core/utils/apiError';

export default function ThermodynamicsModule() {
  const [records, setRecords] = useState<ReconciliationRecord[]>([]);
  const [detailById, setDetailById] = useState<Record<string, ReconciliationRecord>>({});
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);
  const [activeMode, setActiveMode] = useState<'console' | 'ledger'>('console');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDetailId, setSelectedDetailId] = useState<string | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);

  // Carga diferida y ligera (?summary=true sin children) al abrir Cuenta de Balance
  useEffect(() => {
    if (activeMode !== 'ledger' || historyLoaded) return;
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      setLoadingHistory(true);
      setError(null);
      try {
        const history = await reconciliationService.getHistory({
          summary: true,
          signal: controller.signal,
        });
        if (active) {
          setRecords(history);
          setHistoryLoaded(true);
        }
      } catch (err: unknown) {
        if (active && !isCanceledError(err)) {
          setError(extractApiError(err, 'No se pudo cargar la cuenta de balance.'));
        }
      } finally {
        if (active) setLoadingHistory(false);
      }
    };

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeMode, historyLoaded]);

  useEffect(() => {
    return () => {
      detailAbortRef.current?.abort();
    };
  }, []);

  const handleSaveOperation = useCallback(async (operationData: SaveRackDTO) => {
    setIsSaving(true);
    setError(null);
    try {
      const savedRecord = await reconciliationService.saveRackRecord(operationData);
      setRecords((prev) => [savedRecord, ...prev]);
      setDetailById((prev) => ({ ...prev, [savedRecord.id]: savedRecord }));
      setActiveMode('ledger');
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo guardar el registro en la cuenta de balance.'));
      throw err;
    } finally {
      setIsSaving(false);
    }
  }, []);

  const handleAddSale = useCallback(async (id: string, saleVolumeSm3: number) => {
    setError(null);
    try {
      const updatedRecord = await reconciliationService.updateSaleVolume(id, saleVolumeSm3);
      setRecords((prev) => prev.map((record) => (record.id === id ? updatedRecord : record)));
      setDetailById((prev) =>
        prev[id] ? { ...prev, [id]: { ...prev[id], ...updatedRecord } } : prev
      );
    } catch (err: unknown) {
      setError(extractApiError(err, 'No se pudo guardar la venta en la cuenta de balance.'));
      throw err;
    }
  }, []);

  // Hidratación bajo demanda de children (GET /reconciliation/:id) al pulsar "Desglose"
  const handleSelectDetailRecord = useCallback(
    async (record: ReconciliationRecord) => {
      const cached = detailById[record.id];
      if (cached?.children && cached.children.length > 0) {
        setSelectedDetailId(record.id);
        return;
      }
      if (record.children && record.children.length > 0) {
        setDetailById((prev) => ({ ...prev, [record.id]: record }));
        setSelectedDetailId(record.id);
        return;
      }

      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      setLoadingDetailId(record.id);
      setError(null);
      try {
        const full = await reconciliationService.getRecordById(record.id, controller.signal);
        if (!controller.signal.aborted) {
          setDetailById((prev) => ({ ...prev, [record.id]: full }));
          setSelectedDetailId(record.id);
        }
      } catch (err: unknown) {
        if (!isCanceledError(err) && !controller.signal.aborted) {
          setError(extractApiError(err, 'No se pudo cargar el desglose del rack.'));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetailId((curr) => (curr === record.id ? null : curr));
        }
      }
    },
    [detailById]
  );

  const pendingSalesCount = useMemo(
    () => records.filter((r) => getReconciliationSaleVolume(r) === null).length,
    [records]
  );

  const selectedDetailRecord = useMemo(() => {
    if (!selectedDetailId) return null;
    return detailById[selectedDetailId] ?? records.find((r) => r.id === selectedDetailId) ?? null;
  }, [detailById, records, selectedDetailId]);

  return (
    <div className="space-y-8 pb-20 relative w-full font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 border-b border-[var(--color-border)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveMode('console')}
            className={`flex items-center gap-2 py-2 px-3 sm:px-4 rounded-md text-xs sm:text-sm transition-all font-medium border cursor-pointer ${
              activeMode === 'console'
                ? 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-accent)] font-bold shadow-xs'
                : 'bg-transparent border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Layers className="w-4 h-4 stroke-[1.8px]" />
            <span>Consola de Operaciones y Despacho</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveMode('ledger')}
            className={`flex items-center gap-2 py-2 px-3 sm:px-4 rounded-md text-xs sm:text-sm transition-all font-medium border cursor-pointer ${
              activeMode === 'ledger'
                ? 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-accent)] font-bold shadow-xs'
                : 'bg-transparent border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <History className="w-4 h-4 stroke-[1.8px]" />
            <span>Cuenta de Balance y Conciliación</span>
            {historyLoaded && (
              <span className="ml-1 text-xs font-mono px-1.5 py-0.5 rounded bg-[var(--color-canvas)] text-[var(--color-text-primary)] border border-[var(--color-border)] font-bold tabular-nums">
                {records.length}
              </span>
            )}
            {historyLoaded && pendingSalesCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--color-alert-yellow-bg)] text-[var(--color-alert-yellow-text)] font-bold border border-[var(--color-alert-yellow-border)] tabular-nums">
                {pendingSalesCount} pend.
              </span>
            )}
          </button>
        </div>
      </div>

      {error && <AlertBanner variant="error" message={error} />}

      <div className="w-full transition-all duration-300">
        {activeMode === 'console' ? (
          <DispatchConsole onSaveOperation={handleSaveOperation} isSaving={isSaving} />
        ) : loadingHistory ? (
          <LoadingState variant="panel" label="Cargando cuenta de balance..." />
        ) : (
          <ReconciliationLedger
            records={records}
            onAddSale={handleAddSale}
            onSelectDetailRecord={(rec) => void handleSelectDetailRecord(rec)}
            loadingDetailId={loadingDetailId}
          />
        )}
      </div>

      {selectedDetailRecord && (
        <RackDetailModal
          record={selectedDetailRecord}
          onClose={() => setSelectedDetailId(null)}
          onAddSale={handleAddSale}
        />
      )}
    </div>
  );
}
