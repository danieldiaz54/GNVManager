import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  thermodynamicsService,
  TransferResult,
  GasProfileDTO,
} from '../core/api/thermodynamic.service';
import { StorageService, StorageModuleDTO } from '../core/api/storage.service';
import { psiToBar, celsiusToKelvin, barToPsi } from '../core/utils/UnitConversion';
import { sanitizeDecimalInput } from '../core/utils/inputSanitizers';
import { stripVolumeSuffix } from '../core/utils/formatters';
import { extractApiError, isCanceledError } from '../core/utils/apiError';
import { useDebouncedAbortable } from '../core/hooks/useDebouncedAbortable';
import { useClickOutside } from '../core/hooks/useClickOutside';
import { useEscapeKey } from '../core/hooks/useEscapeKey';
import { DEFAULT_GAS_PROFILES, GasProfilePreset } from '../domain/gasPresets';
import { SaveRackDTO } from '../core/api/reconciliation.service';
import { AlertBanner } from './ui/AlertBanner';
import { LoadingState, Spinner } from './LoadingState';
import {
  Gauge,
  Thermometer,
  Check,
  ChevronDown,
  ChevronRight,
  Sliders,
  RotateCcw,
  Box,
  Building2,
  Truck,
  AlertTriangle,
  Flame,
  CheckCircle2,
} from 'lucide-react';

export type FlowType = 'CARGUE' | 'DESCARGUE';

export interface PositionState {
  id: number;
  label: string;
  active: boolean;
  pi: number;
  pf: number;
  piStr: string;
  pfStr: string;
  result?: TransferResult;
}

interface DispatchConsoleProps {
  onSaveOperation: (data: SaveRackDTO) => Promise<void> | void;
  isSaving?: boolean;
}

export default function DispatchConsole({
  onSaveOperation,
  isSaving = false,
}: DispatchConsoleProps) {
  const [loadingCatalogs, setLoadingCatalogs] = useState(true);
  const [storageModules, setStorageModules] = useState<StorageModuleDTO[]>([]);
  const [selectedModuleId, setSelectedModuleId] = useState<string>('');

  const [flowType, setFlowType] = useState<FlowType>('CARGUE');
  const [pressureUnit, setPressureUnit] = useState<'bar' | 'psi'>('bar');

  const [gasProfiles, setGasProfiles] = useState<GasProfileDTO[] | GasProfilePreset[]>(
    DEFAULT_GAS_PROFILES
  );
  const [selectedGasProfileId, setSelectedGasProfileId] = useState<string>('');

  // Campos de captura arrancan vacíos (cero valores por defecto)
  const [headerPi, setHeaderPi] = useState(0);
  const [headerPf, setHeaderPf] = useState(0);
  const [headerTi, setHeaderTi] = useState(0);
  const [headerTf, setHeaderTf] = useState(0);

  const [piStr, setPiStr] = useState('');
  const [pfStr, setPfStr] = useState('');
  const [tiStr, setTiStr] = useState('');
  const [tfStr, setTfStr] = useState('');

  const [showTuning, setShowTuning] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savedFeedbackTimerRef = useRef<number | null>(null);

  const [isModuleDropdownOpen, setIsModuleDropdownOpen] = useState(false);
  const [openModuleCategory, setOpenModuleCategory] = useState<
    'ESTACIONARIA' | 'TRANSPORTE' | null
  >(null);
  const moduleDropdownRef = useRef<HTMLDivElement>(null);

  const closeModuleDropdown = useCallback(() => {
    setIsModuleDropdownOpen(false);
    setOpenModuleCategory(null);
  }, []);

  useClickOutside(moduleDropdownRef, closeModuleDropdown, isModuleDropdownOpen);
  useEscapeKey(closeModuleDropdown, isModuleDropdownOpen);

  useEffect(() => {
    return () => {
      if (savedFeedbackTimerRef.current) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadCatalogs = async () => {
      setLoadingCatalogs(true);
      try {
        const [modules, profiles] = await Promise.all([
          StorageService.getModules().catch(() => [] as StorageModuleDTO[]),
          thermodynamicsService.getGasProfiles().catch(() => [] as GasProfileDTO[]),
        ]);
        if (!active) return;
        if (modules.length > 0) {
          setStorageModules(modules);
        }
        if (profiles.length > 0) {
          setGasProfiles(profiles);
        }
      } finally {
        if (active) setLoadingCatalogs(false);
      }
    };
    void loadCatalogs();
    return () => {
      active = false;
    };
  }, []);

  const activeGas = useMemo(() => {
    return gasProfiles.find((g) => g.id === selectedGasProfileId) ?? null;
  }, [gasProfiles, selectedGasProfileId]);

  const activeModule = useMemo(
    () => storageModules.find((m) => m.id === selectedModuleId) ?? null,
    [storageModules, selectedModuleId]
  );

  const { stationaryModules, transportModules } = useMemo(() => {
    const stationary: StorageModuleDTO[] = [];
    const transport: StorageModuleDTO[] = [];
    for (const m of storageModules) {
      if (m.type === 'ESTACIONARIA') stationary.push(m);
      else transport.push(m);
    }
    return { stationaryModules: stationary, transportModules: transport };
  }, [storageModules]);

  const totalCapacity = activeModule ? activeModule.totalCapacityLiters : 0;
  const totalCylindersCount = activeModule ? activeModule.cylinderCount : 0;
  const identifier = activeModule ? activeModule.name : '';

  const [positions, setPositions] = useState<PositionState[]>([]);

  useEffect(() => {
    if (totalCylindersCount === 0) {
      setPositions([]);
      return;
    }
    setPositions((prev) => {
      const prevById = new Map(prev.map((p) => [p.id, p]));
      return Array.from({ length: totalCylindersCount }, (_, i) => {
        const existing = prevById.get(i + 1);
        if (existing) return existing;
        return {
          id: i + 1,
          label: `POS-${String(i + 1).padStart(2, '0')}`,
          active: true,
          pi: headerPi,
          pf: headerPf,
          piStr,
          pfStr,
        };
      });
    });
  }, [totalCylindersCount, headerPi, headerPf, piStr, pfStr]);

  const activePositions = useMemo(() => positions.filter((p) => p.active), [positions]);
  const activeCount = activePositions.length;

  const capacityPerCylinder = useMemo(() => {
    if (activeCount === 0) return 0;
    return totalCapacity / activeCount;
  }, [totalCapacity, activeCount]);

  const applyHeaderToPositions = (pi: number, pf: number, nextPiStr: string, nextPfStr: string) => {
    setPositions((prev) =>
      prev.map((p) => ({ ...p, pi, pf, piStr: nextPiStr, pfStr: nextPfStr }))
    );
  };

  const handleFlowSwitch = (newFlow: FlowType) => {
    if (newFlow === flowType) return;
    setFlowType(newFlow);
    setHeaderPi(0);
    setHeaderPf(0);
    setPiStr('');
    setPfStr('');
    applyHeaderToPositions(0, 0, '', '');
  };

  const positionsKey = useMemo(
    () => positions.map((p) => `${p.active}-${p.pi}-${p.pf}`).join('|'),
    [positions]
  );

  const hasInputsForCalculation =
    Boolean(activeModule) &&
    Boolean(activeGas) &&
    capacityPerCylinder > 0 &&
    tiStr !== '' &&
    tfStr !== '' &&
    positions.some((p) => p.active && (p.pi > 0 || p.pf > 0));

  useDebouncedAbortable({
    enabled: hasInputsForCalculation,
    delayMs: 220,
    deps: [
      pressureUnit,
      capacityPerCylinder,
      headerTi,
      headerTf,
      tiStr,
      tfStr,
      flowType,
      selectedGasProfileId,
      positionsKey,
    ],
    onDisabled: () => {
      setIsCalculating(false);
      setPositions((prev) =>
        prev.some((p) => p.result !== undefined)
          ? prev.map((p) => (p.result !== undefined ? { ...p, result: undefined } : p))
          : prev
      );
    },
    effect: async (signal) => {
      const activeToCompute = positions.filter((p) => p.active && (p.pi > 0 || p.pf > 0));
      if (activeToCompute.length === 0) return;

      setIsCalculating(true);
      setErrorMsg(null);
      try {
        const batchItems = activeToCompute.map((pos) => ({
          id: pos.id,
          operationType: flowType,
          gasProfileId: selectedGasProfileId,
          initialPressureBar: pressureUnit === 'psi' ? psiToBar(pos.pi) : pos.pi,
          initialTempK: celsiusToKelvin(headerTi),
          finalPressureBar: pressureUnit === 'psi' ? psiToBar(pos.pf) : pos.pf,
          finalTempK: celsiusToKelvin(headerTf),
          volumeLiters: capacityPerCylinder,
        }));

        const batchResults = await thermodynamicsService.calculateBatch(batchItems, signal);
        const resultMap = new Map(batchResults.map((r) => [r.id, r.result]));

        setPositions((prev) =>
          prev.map((p) => {
            if (!p.active) return { ...p, result: undefined };
            const res = resultMap.get(p.id);
            return res ? { ...p, result: res } : p;
          })
        );
      } catch (err: unknown) {
        if (!isCanceledError(err)) {
          setErrorMsg(extractApiError(err, 'No fue posible calcular la transferencia de gas.'));
        }
      } finally {
        if (!signal.aborted) setIsCalculating(false);
      }
    },
  });

  const { totalMass_kg, totalVolume_Sm3, avgStabilizedPressureBar, hasZeroPressures } =
    useMemo(() => {
      let mass = 0;
      let vol = 0;
      let stabSum = 0;
      let allZero = activePositions.length === 0;
      if (activePositions.length > 0) {
        allZero = true;
        for (const p of activePositions) {
          if (p.pi > 0 || p.pf > 0) allZero = false;
          mass += p.result?.massTransferredKg || 0;
          vol += p.result?.volumeTransferredSm3 || 0;
          stabSum += p.result?.stabilizedPressureBar || 0;
        }
      }
      return {
        totalMass_kg: mass,
        totalVolume_Sm3: vol,
        avgStabilizedPressureBar:
          activePositions.length > 0 ? stabSum / activePositions.length : 0,
        hasZeroPressures: allZero,
      };
    }, [activePositions]);

  const deltaPressure = headerPf - headerPi;
  const isAforoConforme = avgStabilizedPressureBar >= 230;

  const togglePositionActive = (id: number) => {
    setPositions((prev) => prev.map((p) => (p.id === id ? { ...p, active: !p.active } : p)));
  };

  const resetAllToHeader = () => {
    applyHeaderToPositions(headerPi, headerPf, piStr, pfStr);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!activeModule) {
      setErrorMsg('Selecciona un módulo de almacenamiento para asentar la operación.');
      return;
    }
    if (!activeGas) {
      setErrorMsg('Selecciona una fuente de gas para asentar la operación.');
      return;
    }
    if (activePositions.length === 0) {
      setErrorMsg('Debes tener al menos una posición activa en la operación.');
      return;
    }
    if (hasZeroPressures || tiStr === '' || tfStr === '') {
      setErrorMsg('Ingresa presiones y temperaturas operativas antes de asentar el movimiento.');
      return;
    }

    const avgPi =
      activePositions.reduce(
        (sum, p) => sum + (pressureUnit === 'psi' ? psiToBar(p.pi) : p.pi),
        0
      ) / activePositions.length;
    const avgPf =
      activePositions.reduce(
        (sum, p) => sum + (pressureUnit === 'psi' ? psiToBar(p.pf) : p.pf),
        0
      ) / activePositions.length;

    const payload: SaveRackDTO = {
      parent: {
        recordType: 'RACK_PARENT',
        operationType: flowType,
        gasProfileId: selectedGasProfileId,
        moduleIdentifier: identifier,
        moduleCapacityLiters: totalCapacity,
        initialPressureBar: avgPi,
        initialTempK: celsiusToKelvin(headerTi),
        finalPressureBar: avgPf,
        finalTempK: celsiusToKelvin(headerTf),
        calculatedMassKg: totalMass_kg,
        calculatedVolumeSm3: totalVolume_Sm3,
      },
      positions: activePositions.map((pos) => ({
        recordType: 'RACK_CHILD',
        operationType: flowType,
        gasProfileId: selectedGasProfileId,
        moduleIdentifier: identifier,
        positionNumber: pos.id,
        moduleCapacityLiters: capacityPerCylinder,
        initialPressureBar: pressureUnit === 'psi' ? psiToBar(pos.pi) : pos.pi,
        initialTempK: celsiusToKelvin(headerTi),
        finalPressureBar: pressureUnit === 'psi' ? psiToBar(pos.pf) : pos.pf,
        finalTempK: celsiusToKelvin(headerTf),
        calculatedMassKg: pos.result?.massTransferredKg || 0,
        calculatedVolumeSm3: pos.result?.volumeTransferredSm3 || 0,
      })),
    };

    try {
      await onSaveOperation(payload);
      setIsSavedFeedback(true);
      if (savedFeedbackTimerRef.current) {
        window.clearTimeout(savedFeedbackTimerRef.current);
      }
      savedFeedbackTimerRef.current = window.setTimeout(() => {
        setIsSavedFeedback(false);
      }, 2500);
    } catch (err: unknown) {
      setErrorMsg(extractApiError(err, 'No se pudo asentar la operación en la cuenta de balance.'));
    }
  };

  if (loadingCatalogs) {
    return <LoadingState variant="panel" label="Cargando almacenamientos y fuentes de gas..." />;
  }

  return (
    <div className="space-y-8 w-full anim-fade-in font-sans">
      {errorMsg && <AlertBanner variant="error" message={errorMsg} />}

      {/* 1. Barra Ejecutiva de Control Operacional */}
      <div className="p-4 sm:p-5 lg:px-6 lg:py-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Tipo de operación:
            </span>
            <div className="flex bg-[var(--color-canvas)] border border-[var(--color-border)] p-0.5 rounded-md text-xs">
              <button
                type="button"
                onClick={() => handleFlowSwitch('CARGUE')}
                className={`px-3 sm:px-3.5 py-1.5 font-bold uppercase tracking-wider rounded-sm transition-all cursor-pointer ${
                  flowType === 'CARGUE'
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
              >
                Cargue
              </button>
              <button
                type="button"
                onClick={() => handleFlowSwitch('DESCARGUE')}
                className={`px-3 sm:px-3.5 py-1.5 font-bold uppercase tracking-wider rounded-sm transition-all cursor-pointer ${
                  flowType === 'DESCARGUE'
                    ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
              >
                Descargue
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider">
            Unidad:
          </span>
          <div className="flex bg-[var(--color-canvas)] border border-[var(--color-border)] p-0.5 rounded-md text-xs font-mono">
            <button
              type="button"
              onClick={() => {
                if (pressureUnit === 'psi') {
                  const newPi = piStr ? Math.round(psiToBar(headerPi)) : 0;
                  const newPf = pfStr ? Math.round(psiToBar(headerPf)) : 0;
                  const nextPiStr = piStr ? String(newPi) : '';
                  const nextPfStr = pfStr ? String(newPf) : '';
                  setHeaderPi(newPi);
                  setHeaderPf(newPf);
                  setPiStr(nextPiStr);
                  setPfStr(nextPfStr);
                  setPositions((prev) =>
                    prev.map((p) => ({
                      ...p,
                      pi: p.piStr ? Math.round(psiToBar(p.pi)) : 0,
                      pf: p.pfStr ? Math.round(psiToBar(p.pf)) : 0,
                      piStr: p.piStr ? String(Math.round(psiToBar(p.pi))) : '',
                      pfStr: p.pfStr ? String(Math.round(psiToBar(p.pf))) : '',
                    }))
                  );
                  setPressureUnit('bar');
                }
              }}
              className={`px-2.5 py-1 rounded-sm transition-colors cursor-pointer ${
                pressureUnit === 'bar'
                  ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] font-bold shadow-xs'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              bar
            </button>
            <button
              type="button"
              onClick={() => {
                if (pressureUnit === 'bar') {
                  const newPi = piStr ? Math.round(barToPsi(headerPi)) : 0;
                  const newPf = pfStr ? Math.round(barToPsi(headerPf)) : 0;
                  const nextPiStr = piStr ? String(newPi) : '';
                  const nextPfStr = pfStr ? String(newPf) : '';
                  setHeaderPi(newPi);
                  setHeaderPf(newPf);
                  setPiStr(nextPiStr);
                  setPfStr(nextPfStr);
                  setPositions((prev) =>
                    prev.map((p) => ({
                      ...p,
                      pi: p.piStr ? Math.round(barToPsi(p.pi)) : 0,
                      pf: p.pfStr ? Math.round(barToPsi(p.pf)) : 0,
                      piStr: p.piStr ? String(Math.round(barToPsi(p.pi))) : '',
                      pfStr: p.pfStr ? String(Math.round(barToPsi(p.pf))) : '',
                    }))
                  );
                  setPressureUnit('psi');
                }
              }}
              className={`px-2.5 py-1 rounded-sm transition-colors cursor-pointer ${
                pressureUnit === 'psi'
                  ? 'bg-[var(--color-surface)] text-[var(--color-text-primary)] font-bold shadow-xs'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              psi
            </button>
          </div>
        </div>
      </div>

      {/* 2. Díptico de Control Ejecutivo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-stretch relative z-30">
        <div className="lg:col-span-7 xl:col-span-7 2xl:col-span-8 p-4 sm:p-6 lg:p-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col justify-between space-y-6 relative z-30">
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--color-border)]">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Condiciones de Despacho
              </span>
              <span className="text-xs font-mono font-bold text-[var(--color-accent)] px-2.5 py-1 rounded-sm bg-[var(--color-accent-subtle)] border border-[var(--color-accent-border)] tabular-nums">
                ΔP: {deltaPressure > 0 ? `+${deltaPressure.toFixed(1)}` : deltaPressure.toFixed(1)}{' '}
                {pressureUnit}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)] border border-[var(--color-border)] rounded-md bg-[var(--color-surface)]">
              <div className="p-4 sm:p-5 flex flex-col justify-between">
                <span className="text-xs font-medium text-[var(--color-text-secondary)] block mb-2.5">
                  Presión Inicial
                </span>
                <div className="flex items-baseline gap-2 border-b border-[var(--color-border)] pb-2 mb-3">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Presión Inicial"
                    value={piStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = sanitizeDecimalInput(e.target.value);
                      setPiStr(val);
                      const num = parseFloat(val) || 0;
                      setHeaderPi(num);
                      applyHeaderToPositions(num, headerPf, val, pfStr);
                    }}
                    className="w-full bg-transparent font-sans font-semibold text-3xl sm:text-4xl lg:text-5xl text-[var(--color-text-primary)] focus:outline-none tracking-tight tabular-nums"
                  />
                  <span className="text-sm text-[var(--color-text-secondary)] font-mono">
                    {pressureUnit}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-2 mt-auto">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider flex items-center gap-1.5 select-none">
                    <Thermometer className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Temperatura</span>
                  </label>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-accent)] focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)] transition-all cursor-text">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Temperatura Inicial"
                      value={tiStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = sanitizeDecimalInput(e.target.value, true);
                        setTiStr(val);
                        setHeaderTi(parseFloat(val) || 0);
                      }}
                      className="w-14 text-right bg-transparent font-mono font-bold text-xs text-[var(--color-text-primary)] focus:outline-none tabular-nums"
                    />
                    <span className="text-[11px] font-mono font-semibold text-[var(--color-text-secondary)]">
                      °C
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 sm:p-5 flex flex-col justify-between">
                <span className="text-xs font-medium text-[var(--color-text-secondary)] block mb-2.5">
                  Presión Final
                </span>
                <div className="flex items-baseline gap-2 border-b border-[var(--color-border)] pb-2 mb-3">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Presión Final"
                    value={pfStr}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      const val = sanitizeDecimalInput(e.target.value);
                      setPfStr(val);
                      const num = parseFloat(val) || 0;
                      setHeaderPf(num);
                      applyHeaderToPositions(headerPi, num, piStr, val);
                    }}
                    className="w-full bg-transparent font-sans font-semibold text-3xl sm:text-4xl lg:text-5xl text-[var(--color-text-primary)] focus:outline-none tracking-tight tabular-nums"
                  />
                  <span className="text-sm text-[var(--color-text-secondary)] font-mono">
                    {pressureUnit}
                  </span>
                </div>
                {activeModule?.workingPressureBar &&
                  (pressureUnit === 'psi' ? psiToBar(headerPf) : headerPf) >
                    activeModule.workingPressureBar && (
                    <div className="mb-2 p-1.5 rounded bg-[var(--color-alert-red-bg)] border border-[var(--color-alert-red-border)] text-[var(--color-alert-red-text)] text-[10px] font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Supera presión nominal ({activeModule.workingPressureBar} bar)
                      </span>
                    </div>
                  )}
                <div className="flex items-center justify-between pt-2 mt-auto">
                  <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider flex items-center gap-1.5 select-none">
                    <Thermometer className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Temperatura</span>
                  </label>
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-accent)] focus-within:border-[var(--color-accent)] focus-within:ring-1 focus-within:ring-[var(--color-accent)] transition-all cursor-text">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label="Temperatura Final"
                      value={tfStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        const val = sanitizeDecimalInput(e.target.value, true);
                        setTfStr(val);
                        setHeaderTf(parseFloat(val) || 0);
                      }}
                      className="w-14 text-right bg-transparent font-mono font-bold text-xs text-[var(--color-text-primary)] focus:outline-none tabular-nums"
                    />
                    <span className="text-[11px] font-mono font-semibold text-[var(--color-text-secondary)]">
                      °C
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Selectores Instrumentales */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[var(--color-border)] border border-[var(--color-border)] rounded-md bg-[var(--color-surface)] relative z-30">
              <div className="p-4 space-y-2.5 flex flex-col justify-between relative z-40">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                      <Box className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                      Módulo:
                    </label>
                    <span className="font-mono text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                      {totalCapacity > 0 ? `${totalCapacity.toLocaleString()} L` : '—'}
                    </span>
                  </div>

                  <div className="relative z-50" ref={moduleDropdownRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModuleDropdownOpen((prev) => !prev);
                        setOpenModuleCategory(null);
                      }}
                      className="w-full h-9 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] font-mono text-xs focus:outline-none flex items-center justify-between hover:border-[var(--color-accent)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 truncate">
                        {activeModule && (
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-[var(--color-accent-subtle)] text-[var(--color-accent)] border border-[var(--color-accent-border)] shrink-0 font-medium">
                            {activeModule.type === 'ESTACIONARIA' ? 'Estacionaria' : 'Transporte'}
                          </span>
                        )}
                        <span className="truncate font-semibold">
                          {activeModule ? stripVolumeSuffix(activeModule.name) : ''}
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[var(--color-text-secondary)] transition-transform shrink-0 ${
                          isModuleDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isModuleDropdownOpen && (
                      <div className="absolute top-full left-0 right-0 mt-1 z-[100] bg-white dark:bg-[#18181b] border border-[var(--color-border)] rounded-md shadow-2xl overflow-hidden">
                        <div className="border-b border-[var(--color-border)]">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenModuleCategory((prev) =>
                                prev === 'ESTACIONARIA' ? null : 'ESTACIONARIA'
                              )
                            }
                            className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-semibold bg-[#f4f5f7] dark:bg-[#27272a] hover:bg-[#e2e8f0] dark:hover:bg-[#3f3f46] transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Building2 className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                              <span className="text-[var(--color-text-primary)]">
                                Cascadas Estacionarias (Planta)
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-[var(--color-text-secondary)] bg-white dark:bg-[#18181b] border border-[var(--color-border)] px-1.5 py-0.2 rounded font-bold tabular-nums">
                                {stationaryModules.length}
                              </span>
                              {openModuleCategory === 'ESTACIONARIA' ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                              )}
                            </div>
                          </button>

                          {openModuleCategory === 'ESTACIONARIA' && (
                            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--color-border)] bg-white dark:bg-[#18181b]">
                              {stationaryModules.length === 0 ? (
                                <div className="px-4 py-2 text-[11px] text-[var(--color-text-secondary)] bg-white dark:bg-[#18181b]">
                                  No hay cascadas estacionarias registradas
                                </div>
                              ) : (
                                stationaryModules.map((m) => {
                                  const isSelected = m.id === selectedModuleId;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedModuleId(m.id);
                                        closeModuleDropdown();
                                      }}
                                      className={`w-full px-4 py-2.5 flex items-center justify-between text-xs font-mono transition-colors text-left cursor-pointer ${
                                        isSelected
                                          ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-bold'
                                          : 'bg-white dark:bg-[#18181b] text-[var(--color-text-primary)] hover:bg-[#f1f5f9] dark:hover:bg-[#27272a]'
                                      }`}
                                    >
                                      <span className="truncate">{stripVolumeSuffix(m.name)}</span>
                                      <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-secondary)] shrink-0 ml-2 tabular-nums">
                                        <span>{m.totalCapacityLiters.toLocaleString()} L</span>
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>

                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setOpenModuleCategory((prev) =>
                                prev === 'TRANSPORTE' ? null : 'TRANSPORTE'
                              )
                            }
                            className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-semibold bg-[#f4f5f7] dark:bg-[#27272a] hover:bg-[#e2e8f0] dark:hover:bg-[#3f3f46] transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Truck className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                              <span className="text-[var(--color-text-primary)]">
                                Módulos de Transporte (Carretera)
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-mono text-[var(--color-text-secondary)] bg-white dark:bg-[#18181b] border border-[var(--color-border)] px-1.5 py-0.2 rounded font-bold tabular-nums">
                                {transportModules.length}
                              </span>
                              {openModuleCategory === 'TRANSPORTE' ? (
                                <ChevronDown className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                              )}
                            </div>
                          </button>

                          {openModuleCategory === 'TRANSPORTE' && (
                            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--color-border)] bg-white dark:bg-[#18181b]">
                              {transportModules.length === 0 ? (
                                <div className="px-4 py-2 text-[11px] text-[var(--color-text-secondary)] bg-white dark:bg-[#18181b]">
                                  No hay módulos de transporte registrados
                                </div>
                              ) : (
                                transportModules.map((m) => {
                                  const isSelected = m.id === selectedModuleId;
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedModuleId(m.id);
                                        closeModuleDropdown();
                                      }}
                                      className={`w-full px-4 py-2.5 flex items-center justify-between text-xs font-mono transition-colors text-left cursor-pointer ${
                                        isSelected
                                          ? 'bg-[var(--color-accent-subtle)] text-[var(--color-accent)] font-bold'
                                          : 'bg-white dark:bg-[#18181b] text-[var(--color-text-primary)] hover:bg-[#f1f5f9] dark:hover:bg-[#27272a]'
                                      }`}
                                    >
                                      <span className="truncate">{stripVolumeSuffix(m.name)}</span>
                                      <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-secondary)] shrink-0 ml-2 tabular-nums">
                                        <span>{m.totalCapacityLiters.toLocaleString()} L</span>
                                        {isSelected && (
                                          <Check className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-text-secondary)] pt-1 border-t border-[var(--color-border)] tabular-nums">
                  <span>
                    {activeModule
                      ? `${totalCylindersCount} ${
                          activeModule.type === 'TRANSPORTE' ? 'tubos jumbo' : 'cilindros'
                        }`
                      : 'Sin módulo seleccionado'}
                  </span>
                  <span>
                    {activeModule
                      ? `${activeModule.workingPressureBar || 250} bar / ${capacityPerCylinder.toFixed(0)} L por unidad`
                      : '—'}
                  </span>
                </div>
              </div>

              <div className="p-4 space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label className="text-[11px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                      Fuente de Gas:
                    </label>
                    <span className="font-mono text-xs font-bold text-[var(--color-accent)] tabular-nums">
                      {activeGas?.molarMass ? `M: ${activeGas.molarMass.toFixed(2)} g/mol` : '—'}
                    </span>
                  </div>
                  <select
                    aria-label="Fuente de Gas"
                    value={selectedGasProfileId}
                    onChange={(e) => setSelectedGasProfileId(e.target.value)}
                    className="w-full h-9 px-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] font-mono text-xs focus:outline-none focus:border-[var(--color-accent)] cursor-pointer"
                  >
                    <option value="" className="bg-white dark:bg-[#18181b]" />
                    {gasProfiles.map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        className="bg-white dark:bg-[#18181b]"
                      >
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-text-secondary)] pt-1 border-t border-[var(--color-border)] tabular-nums">
                  <span>
                    {activeGas
                      ? `Pc ${activeGas.criticalPressure.toFixed(2)} bar, Tc ${activeGas.criticalTemperature.toFixed(2)} K`
                      : 'Sin fuente seleccionada'}
                  </span>
                  <span>
                    {activeGas
                      ? activeGas.compressibilityFactor
                        ? `Z std: ${activeGas.compressibilityFactor.toFixed(6)}`
                        : activeGas.specificGravity
                        ? `Gr: ${activeGas.specificGravity.toFixed(4)}`
                        : 'Z std: Automático'
                      : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* TARJETA 2: Balance de Entrega y Aforo */}
        <div className="lg:col-span-5 xl:col-span-5 2xl:col-span-4 p-4 sm:p-6 lg:p-8 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] flex flex-col justify-between space-y-6">
          <div className="space-y-6 sm:space-y-8">
            <div className="flex items-center justify-between pb-4 border-b border-[var(--color-border)]">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Balance de Entrega y Aforo
              </span>
              {isCalculating && <LoadingState variant="inline" label="Calculando..." />}
            </div>

            <div className="pb-5 border-b border-[var(--color-border)] tabular-nums">
              <span className="text-xs font-medium text-[var(--color-text-secondary)] block mb-2.5">
                Volumen Transferido
              </span>
              <div className="flex items-baseline gap-2 sm:gap-3 mt-1 border-b border-[var(--color-border)] pb-3 sm:pb-4 mb-3 sm:mb-4">
                <span className="text-4xl sm:text-5xl lg:text-6xl font-sans font-semibold text-[var(--color-text-primary)] tracking-tight">
                  {Math.abs(totalVolume_Sm3).toFixed(2)}
                </span>
                <span className="text-base sm:text-lg font-mono text-[var(--color-text-secondary)]">
                  Sm³
                </span>
              </div>
              <div className="text-xs sm:text-sm font-mono text-[var(--color-text-secondary)] flex flex-col gap-1">
                <div>
                  Masa Neta:{' '}
                  <strong className="text-[var(--color-text-primary)] font-bold text-sm sm:text-base">
                    {Math.abs(totalMass_kg).toFixed(2)} kg
                  </strong>
                </div>
                {activeModule?.type === 'TRANSPORTE' && activeModule?.maxPayloadKg && (
                  <div className="text-[11px] text-[var(--color-text-secondary)] pt-1 border-t border-[var(--color-border)] flex items-center justify-between">
                    <span>Capacidad de Carga Vial:</span>
                    <span className="font-bold text-[var(--color-text-primary)]">
                      {Math.abs(totalMass_kg).toFixed(1)} /{' '}
                      {activeModule.maxPayloadKg.toLocaleString()} kg
                      {Math.abs(totalMass_kg) > activeModule.maxPayloadKg && (
                        <span className="ml-1 text-[var(--color-alert-red-text)] font-bold">
                          Excede Límite
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div
              className={`px-4 py-3 rounded-lg border transition-all text-xs flex items-center justify-between gap-3 ${
                hasZeroPressures
                  ? 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)]'
                  : isAforoConforme
                  ? 'bg-[var(--color-alert-green-bg)] border-[var(--color-alert-green-border)] text-[var(--color-alert-green-text)]'
                  : 'bg-[var(--color-alert-yellow-bg)] border-[var(--color-alert-yellow-border)] text-[var(--color-alert-yellow-text)]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {hasZeroPressures ? (
                  <Gauge className="w-4 h-4 shrink-0 text-[var(--color-text-secondary)]" />
                ) : isAforoConforme ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <div className="flex items-baseline gap-1.5 truncate">
                  <span className="font-semibold text-xs">
                    {hasZeroPressures ? 'Presión en Reposo:' : 'Presión en Reposo (20°C):'}
                  </span>
                  <span className="font-mono font-bold text-xs tabular-nums">
                    {hasZeroPressures ? '—' : `${avgStabilizedPressureBar.toFixed(1)} bar`}
                  </span>
                </div>
              </div>

              <span
                className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border shrink-0 ${
                  hasZeroPressures
                    ? 'border-[var(--color-border)] bg-[var(--color-canvas)] text-[var(--color-text-secondary)]'
                    : isAforoConforme
                    ? 'border-[var(--color-alert-green-border)] bg-[var(--color-alert-green-bg)] text-[var(--color-alert-green-text)]'
                    : 'border-[var(--color-alert-yellow-border)] bg-[var(--color-alert-yellow-bg)] text-[var(--color-alert-yellow-text)]'
                }`}
              >
                {hasZeroPressures
                  ? 'En Espera'
                  : isAforoConforme
                  ? 'Conforme (≥ 230 bar)'
                  : 'Bajo Piso (< 230 bar)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Botón de Asentamiento */}
      <div className="pt-2 relative z-10">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={
            activeCount === 0 ||
            isSaving ||
            isCalculating ||
            hasZeroPressures ||
            !activeModule ||
            !activeGas
          }
          className={`w-full py-4 px-4 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm ${
            isSavedFeedback
              ? 'bg-emerald-600 text-white'
              : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] text-white disabled:bg-stone-300 dark:disabled:bg-zinc-800 disabled:text-stone-500 dark:disabled:text-zinc-500 disabled:cursor-not-allowed cursor-pointer shadow-xs'
          }`}
        >
          {isSaving ? (
            <>
              <Spinner size="sm" />
              <span>Asentando en Cuenta de Balance...</span>
            </>
          ) : isSavedFeedback ? (
            <>
              <Check className="w-5 h-5 stroke-[2.5px]" />
              <span>Operación Asentada Exitosamente</span>
            </>
          ) : (
            <span>Asentar Operación en Cuenta de Balance</span>
          )}
        </button>
      </div>

      {/* Monitoreo de Cilindros */}
      {positions.length > 0 && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6 lg:p-8 space-y-6 relative z-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
            <span className="text-xs font-bold text-[var(--color-text-primary)] uppercase tracking-wider tabular-nums">
              Monitoreo de Cilindros ({activeCount}/{totalCylindersCount} Activos)
            </span>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs">
              <button
                type="button"
                onClick={() => setPositions((prev) => prev.map((p) => ({ ...p, active: true })))}
                className="text-[var(--color-text-primary)] font-semibold hover:underline cursor-pointer"
              >
                Activar Todos
              </button>
              <span className="text-[var(--color-border)]">|</span>
              <button
                type="button"
                onClick={() => setPositions((prev) => prev.map((p) => ({ ...p, active: false })))}
                className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                Desactivar Todos
              </button>
              <span className="text-[var(--color-border)]">|</span>
              <button
                type="button"
                onClick={() => setShowTuning((prev) => !prev)}
                className="font-bold text-[var(--color-text-primary)] flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Sliders className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                <span>{showTuning ? 'Ocultar Ajuste Fino' : 'Ajuste por Tubo'}</span>
              </button>
            </div>
          </div>

          <div
            className="grid gap-3 tabular-nums"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(75px, 1fr))' }}
          >
            {positions.map((p) => {
              const deltaP = p.pf - p.pi;
              return (
                <div
                  key={p.id}
                  onClick={() => togglePositionActive(p.id)}
                  className={`p-3 rounded-md border text-center transition-all duration-200 cursor-pointer flex flex-col justify-between hover:scale-[1.03] active:scale-[0.98] ${
                    p.active
                      ? 'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[var(--color-accent)] hover:shadow-xs'
                      : 'bg-[var(--color-canvas)] border-[var(--color-border)] opacity-40 line-through'
                  }`}
                >
                  <span
                    className={`text-[10px] font-mono font-bold ${
                      p.active
                        ? 'text-[var(--color-accent)]'
                        : 'text-[var(--color-text-secondary)]'
                    }`}
                  >
                    #{p.id}
                  </span>

                  <div className="my-2">
                    <span className="text-sm font-mono font-bold text-[var(--color-text-primary)] block">
                      {p.active && p.result
                        ? Math.abs(p.result.volumeTransferredSm3).toFixed(1)
                        : '0.0'}
                    </span>
                    <span className="text-[9px] text-[var(--color-text-secondary)] font-mono">
                      Sm³
                    </span>
                  </div>

                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-xs bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-secondary)]">
                    {deltaP > 0 ? `+${deltaP.toFixed(0)}` : deltaP.toFixed(0)} {pressureUnit}
                  </span>
                </div>
              );
            })}
          </div>

          {showTuning && (
            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--color-text-secondary)]">
                  Ajuste manual para cilindros con manómetro individual dispar:
                </span>
                <button
                  type="button"
                  onClick={resetAllToHeader}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar todos a valores del cabezal</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-md border border-[var(--color-border)] bg-[var(--color-surface)]">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[var(--color-canvas)] text-[10px] text-[var(--color-text-secondary)] uppercase tracking-wider border-b border-[var(--color-border)]">
                    <tr>
                      <th className="py-2.5 px-4 w-12 text-center">Activo</th>
                      <th className="py-2.5 px-4">Cilindro</th>
                      <th className="py-2.5 px-4">P₁ ({pressureUnit})</th>
                      <th className="py-2.5 px-4">P₂ ({pressureUnit})</th>
                      <th className="py-2.5 px-4">ΔP</th>
                      <th className="py-2.5 px-4 text-right">Volumen Calculado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {positions.map((pos) => (
                      <tr
                        key={pos.id}
                        className={`hover:bg-[var(--color-surface-hover)] transition-colors ${
                          !pos.active ? 'opacity-40 bg-[var(--color-canvas)]' : ''
                        }`}
                      >
                        <td className="py-2 px-4 text-center">
                          <input
                            type="checkbox"
                            checked={pos.active}
                            onChange={() => togglePositionActive(pos.id)}
                            className="rounded-sm border-[var(--color-border)] cursor-pointer"
                          />
                        </td>
                        <td className="py-2 px-4 font-semibold text-[var(--color-text-primary)]">
                          {pos.label}
                        </td>
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!pos.active}
                            value={pos.piStr}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const val = sanitizeDecimalInput(e.target.value);
                              setPositions((prev) =>
                                prev.map((p) =>
                                  p.id === pos.id
                                    ? { ...p, piStr: val, pi: parseFloat(val) || 0 }
                                    : p
                                )
                              );
                            }}
                            className="w-20 h-7 px-2 rounded-sm border border-[var(--color-border)] bg-[var(--color-surface)] focus:outline-none focus:border-[var(--color-accent)]"
                          />
                        </td>
                        <td className="py-2 px-4">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!pos.active}
                            value={pos.pfStr}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const val = sanitizeDecimalInput(e.target.value);
                              setPositions((prev) =>
                                prev.map((p) =>
                                  p.id === pos.id
                                    ? { ...p, pfStr: val, pf: parseFloat(val) || 0 }
                                    : p
                                )
                              );
                            }}
                            className="w-20 h-7 px-2 rounded-sm border border-[var(--color-border)] bg-[var(--color-surface)] focus:outline-none focus:border-[var(--color-accent)]"
                          />
                        </td>
                        <td className="py-2 px-4 text-[var(--color-text-secondary)]">
                          {(pos.pf - pos.pi).toFixed(1)}
                        </td>
                        <td className="py-2 px-4 text-right font-bold text-[var(--color-text-primary)]">
                          {pos.active && pos.result
                            ? `${Math.abs(pos.result.volumeTransferredSm3).toFixed(2)} Sm³`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
