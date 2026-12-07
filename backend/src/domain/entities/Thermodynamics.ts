export interface ThermodynamicState {
  pressureBar: number;
  temperatureK: number;
}

export interface GasComposition {
  molarMass: number; // g/mol
  criticalPressure: number; // bar
  criticalTemperature: number; // K
  standardZFactor?: number; // Factor Z estándar pre-calculado (opcional)
}

export interface TransferResult {
  massTransferredKg: number;
  volumeTransferredSm3: number;
  initialMassKg: number;
  finalMassKg: number;
  zInitial: number;
  zFinal: number;
  stabilizedPressureBar: number;
  stabilizedTempCelsius: number;
  thermalPressureLossBar: number;
}

export interface AforoCertification {
  certified: boolean;
  aforoSm3PerBar: number;
}

export interface InstantInventoryResult {
  absolutePressureBar: number;
  gaugePressureBar: number;
  temperatureC: number;
  zFactor: number;
  massKg: number;
  volumeSm3: number;
}

export interface CylinderTransferInput {
  cylinderNumber: number;
  initialPressureBarg: number;
  finalPressureBarg: number;
  volumeLiters: number;
}

export interface CylinderTransferItemResult {
  cylinderNumber: number;
  initialPressureBar: number;
  finalPressureBar: number;
  massKg: number;
  volumeSm3: number;
  finalVolumeSm3: number;
}

export interface CylinderBatchTransferResult {
  items: CylinderTransferItemResult[];
  totalMassKg: number;
  totalVolumeSm3: number;
  totalFinalVolumeSm3: number;
}

export interface MassConversionResult {
  massKg: number;
  volumeSm3: number;
  standardDensityKgPerSm3: number;
}

export interface VariationEvaluation {
  differenceSm3: number;
  variationPct: number;
  status: 'OK' | 'WARNING' | 'ALERT';
}

export class DivergenceException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DivergenceException';
  }
}

export class PressureExceededException extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PressureExceededException';
  }
}

// Valores estándar de negocio (Enterprise Business Rules)
// Estas reglas aplican a cualquier aplicación que procese GNV, independientemente del framework.
export const STANDARD_GAS_COMPOSITION: GasComposition = {
  molarMass: 16.5,
  criticalPressure: 46.0,
  criticalTemperature: 191.0
};

export const UNIVERSAL_GAS_CONSTANT = 0.0831446; // L*bar/(K*mol)
export const STANDARD_PRESSURE_BAR = 1.01325; // 1 atm
export const STANDARD_TEMPERATURE_K = 288.15; // 15°C
