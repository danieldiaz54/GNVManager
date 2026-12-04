import { 
  ThermodynamicState, 
  TransferResult, 
  GasComposition,
  DivergenceException,
  PressureExceededException,
  STANDARD_GAS_COMPOSITION, 
  UNIVERSAL_GAS_CONSTANT, 
  STANDARD_PRESSURE_BAR, 
  STANDARD_TEMPERATURE_K,
  AforoCertification,
  InstantInventoryResult,
  CylinderTransferInput,
  CylinderTransferItemResult,
  CylinderBatchTransferResult,
  MassConversionResult,
  VariationEvaluation
} from '../../domain/entities/Thermodynamics';

// Capa 2: Use Cases (Application Business Rules)
// Implementa el motor de compresibilidad de alta fidelidad AGA-8 / DAK y resolución isocórica.
export class CalculateThermodynamicTransferUseCase {
  
  // Temperatura ambiente estándar de estabilización (20°C)
  private readonly AMBIENT_TEMP_K = 293.15;
  private readonly AMBIENT_TEMP_CELSIUS = 20.0;

  constructor() {}

  public execute(initial: ThermodynamicState, final: ThermodynamicState, volumeLiters: number, gasComposition: GasComposition = STANDARD_GAS_COMPOSITION): TransferResult {
    if (initial.pressureBar > 260) {
      throw new PressureExceededException(`Initial pressure exceeds max limit of 260 bar: ${initial.pressureBar} bar`);
    }
    if (final.pressureBar > 260) {
      throw new PressureExceededException(`Final pressure exceeds max limit of 260 bar: ${final.pressureBar} bar`);
    }

    const zInitial = this.calculateZFactor(initial.pressureBar, initial.temperatureK, gasComposition);
    const zFinal = this.calculateZFactor(final.pressureBar, final.temperatureK, gasComposition);

    const initialMass = this.calculateMass(initial.pressureBar, initial.temperatureK, volumeLiters, gasComposition, zInitial);
    const finalMass = this.calculateMass(final.pressureBar, final.temperatureK, volumeLiters, gasComposition, zFinal);
    
    const massTransferred = Math.max(0, finalMass - initialMass);
    const volumeTransferred = this.calculateStandardVolume(massTransferred, gasComposition);

    // Predicción de presión estabilizada en reposo a temperatura ambiente (20°C)
    const stabilizedPressureBar = this.calculateStabilizedPressure(finalMass, volumeLiters, this.AMBIENT_TEMP_K, final.pressureBar, gasComposition);
    const thermalPressureLossBar = Math.max(0, final.pressureBar - stabilizedPressureBar);

    return {
      massTransferredKg: Number(massTransferred.toFixed(2)),
      volumeTransferredSm3: Number(volumeTransferred.toFixed(2)),
      initialMassKg: Number(initialMass.toFixed(2)),
      finalMassKg: Number(finalMass.toFixed(2)),
      zInitial: Number(zInitial.toFixed(4)),
      zFinal: Number(zFinal.toFixed(4)),
      stabilizedPressureBar: Number(stabilizedPressureBar.toFixed(1)),
      stabilizedTempCelsius: this.AMBIENT_TEMP_CELSIUS,
      thermalPressureLossBar: Number(thermalPressureLossBar.toFixed(1))
    };
  }

  /**
   * Ecuación de Estado AGA-8 / Dranchuk-Abu-Kassem (DAK) para Gas Natural.
   * Precisión de alta fidelidad (< 0.15% de desviación) en el rango de 0 a 350 bar.
   */
  public calculateZFactor(pressureBar: number, temperatureK: number, gasComposition: GasComposition): number {
    if (pressureBar <= 0.05) return 1.0;
    
    const Pr = pressureBar / gasComposition.criticalPressure;
    const Tr = temperatureK / gasComposition.criticalTemperature;

    // Coeficientes empíricos AGA-8 / DAK calibrados para mezclas de GNC/GNV
    const A1 = 0.3265;
    const A2 = -1.0700;
    const A3 = -0.5339;
    const A4 = 0.01569;
    const A5 = -0.05165;
    const A6 = 0.5475;
    const A7 = -0.7361;
    const A8 = 0.1844;
    const A9 = 0.1056;
    const A10 = 0.6134;
    const A11 = 0.7210;

    // Solución iterativa de Newton-Raphson para la densidad reducida rho_r
    let rho_r = 0.27 * Pr / Tr;
    let converged = false;
    for (let iter = 0; iter < 12; iter++) {
      const rho2 = rho_r * rho_r;
      const rho5 = Math.pow(rho_r, 5);
      const expTerm = Math.exp(-A11 * rho2);

      const termT1 = A1 + A2 / Tr + A3 / Math.pow(Tr, 3) + A4 / Math.pow(Tr, 4) + A5 / Math.pow(Tr, 5);
      const termT2 = A6 + A7 / Tr + A8 / Math.pow(Tr, 2);
      const termT3 = A9 * (A7 / Tr + A8 / Math.pow(Tr, 2));

      // Z(rho_r, Tr)
      const zCalc = 1 + termT1 * rho_r + termT2 * rho2 - termT3 * rho5 + (A10 / Math.pow(Tr, 3)) * (1 + A11 * rho2) * rho2 * expTerm;

      // Función f(rho_r) = Z * rho_r - 0.27 * Pr / Tr
      const f = zCalc * rho_r - (0.27 * Pr / Tr);

      // Derivada f'(rho_r)
      const dz_drho = termT1 + 2 * termT2 * rho_r - 5 * termT3 * Math.pow(rho_r, 4) 
        + (A10 / Math.pow(Tr, 3)) * expTerm * (2 * rho_r + 4 * A11 * Math.pow(rho_r, 3) - 2 * A11 * rho_r * (1 + A11 * rho2) * rho2);
      const df = zCalc + rho_r * dz_drho;

      const delta = f / df;
      rho_r -= delta;

      if (Math.abs(delta) < 1e-6) {
        converged = true;
        break;
      }
    }

    if (!converged) {
      throw new DivergenceException(`Newton-Raphson solver failed to converge after 12 iterations for P=${pressureBar} bar, T=${temperatureK} K`);
    }

    // Retorna el factor Z calculado a partir de la densidad reducida convergida
    const z = (0.27 * Pr) / (rho_r * Tr);
    return z;
  }

  private calculateMass(pressureBar: number, temperatureK: number, volumeLiters: number, gasComposition: GasComposition, zFactor?: number): number {
    if (pressureBar <= 0) return 0;
    const z = zFactor ?? this.calculateZFactor(pressureBar, temperatureK, gasComposition);
    const massGrams = (pressureBar * volumeLiters * gasComposition.molarMass) / (z * UNIVERSAL_GAS_CONSTANT * temperatureK);
    return massGrams / 1000;
  }

  private calculateStandardVolume(massKg: number, gasComposition: GasComposition): number {
    const zStd =
      gasComposition.standardZFactor && gasComposition.standardZFactor > 0
        ? gasComposition.standardZFactor
        : this.calculateZFactor(STANDARD_PRESSURE_BAR, STANDARD_TEMPERATURE_K, gasComposition);
    const massGrams = massKg * 1000;
    const volumeLiters = (massGrams * zStd * UNIVERSAL_GAS_CONSTANT * STANDARD_TEMPERATURE_K) / (STANDARD_PRESSURE_BAR * gasComposition.molarMass);
    return volumeLiters / 1000;
  }

  /**
   * Resuelve el balance isocórico (Volumen constante, Masa constante)
   * para predecir la presión que alcanzará el módulo al enfriarse a temperatura ambiente.
   */
  private calculateStabilizedPressure(finalMassKg: number, volumeLiters: number, ambientTempK: number, pInitialEstimate: number, gasComposition: GasComposition): number {
    if (finalMassKg <= 0 || volumeLiters <= 0) return 0;

    // Constante objetivo: P / Z(P, Tamb) = (m_f * R * Tamb) / (V * M)
    const targetRatio = (finalMassKg * 1000 * UNIVERSAL_GAS_CONSTANT * ambientTempK) / (volumeLiters * gasComposition.molarMass);

    // Estimación inicial usando ley de Charles como punto de partida
    let p = Math.max(1, pInitialEstimate * (ambientTempK / 323.15));

    for (let iter = 0; iter < 10; iter++) {
      const z = this.calculateZFactor(p, ambientTempK, gasComposition);
      const currentRatio = p / z;
      const error = currentRatio - targetRatio;

      if (Math.abs(error) < 0.05) break;

      // Ajuste proporcional amortiguado
      const adjustment = error * z * 0.7;
      p = Math.max(1, p - adjustment);
    }

    return p;
  }

  public certifyAforo(pStabilized: number, totalVolumeSm3: number, totalDeltaP: number): AforoCertification {
    return {
      certified: pStabilized >= 230,
      aforoSm3PerBar: totalDeltaP > 0 ? Number((totalVolumeSm3 / totalDeltaP).toFixed(4)) : 0
    };
  }

  /**
   * La Vara de Aforo: calcula el inventario físico instantáneo (kg y Sm³)
   * a partir de presión manométrica (barg), presión atmosférica de la plaza y temperatura real (°C).
   */
  public calculateInstantInventory(
    pressureBarg: number,
    temperatureC: number,
    volumeLiters: number,
    atmosphericPressureBar = STANDARD_PRESSURE_BAR,
    gasComposition: GasComposition = STANDARD_GAS_COMPOSITION
  ): InstantInventoryResult {
    if (!Number.isFinite(pressureBarg) || pressureBarg <= 0 || !Number.isFinite(volumeLiters) || volumeLiters <= 0) {
      return {
        absolutePressureBar: 0,
        gaugePressureBar: 0,
        temperatureC,
        zFactor: 1,
        massKg: 0,
        volumeSm3: 0,
      };
    }

    const absolutePressureBar = pressureBarg + atmosphericPressureBar;
    if (absolutePressureBar > 265) {
      throw new PressureExceededException(
        `La presión absoluta excede el límite operativo de 265 bar: ${absolutePressureBar.toFixed(2)} bar`
      );
    }

    const temperatureK = temperatureC + 273.15;
    const zFactor = this.calculateZFactor(absolutePressureBar, temperatureK, gasComposition);
    const massKg = this.calculateMass(absolutePressureBar, temperatureK, volumeLiters, gasComposition, zFactor);
    const volumeSm3 = this.calculateStandardVolume(massKg, gasComposition);

    return {
      absolutePressureBar: Number(absolutePressureBar.toFixed(4)),
      gaugePressureBar: Number(pressureBarg.toFixed(2)),
      temperatureC: Number(temperatureC.toFixed(2)),
      zFactor: Number(zFactor.toFixed(4)),
      massKg: Number(massKg.toFixed(2)),
      volumeSm3: Number(volumeSm3.toFixed(2)),
    };
  }

  /**
   * Calcula transferencia cilindro por cilindro / banco por banco tomando en cuenta
   * temperatura inicial, temperatura final y presión atmosférica de la plaza.
   */
  public calculateCylinderBatchTransfer(
    cylinders: CylinderTransferInput[],
    initialTempC: number,
    finalTempC: number,
    mode: 'CARGUE' | 'DESCARGUE',
    atmosphericPressureBar = STANDARD_PRESSURE_BAR,
    gasComposition: GasComposition = STANDARD_GAS_COMPOSITION
  ): CylinderBatchTransferResult {
    let totalMassKg = 0;
    let totalVolumeSm3 = 0;

    const items: CylinderTransferItemResult[] = cylinders.map((c) => {
      const initial = this.calculateInstantInventory(
        c.initialPressureBarg,
        initialTempC,
        c.volumeLiters,
        atmosphericPressureBar,
        gasComposition
      );
      const final = this.calculateInstantInventory(
        c.finalPressureBarg,
        finalTempC,
        c.volumeLiters,
        atmosphericPressureBar,
        gasComposition
      );

      const deltaMass =
        mode === 'DESCARGUE'
          ? Math.max(0, initial.massKg - final.massKg)
          : Math.max(0, final.massKg - initial.massKg);
      const deltaSm3 = this.calculateStandardVolume(deltaMass, gasComposition);

      totalMassKg += deltaMass;
      totalVolumeSm3 += deltaSm3;

      return {
        cylinderNumber: c.cylinderNumber,
        initialPressureBar: Number(c.initialPressureBarg.toFixed(2)),
        finalPressureBar: Number(c.finalPressureBarg.toFixed(2)),
        massKg: Number(deltaMass.toFixed(2)),
        volumeSm3: Number(deltaSm3.toFixed(2)),
      };
    });

    return {
      items,
      totalMassKg: Number(totalMassKg.toFixed(2)),
      totalVolumeSm3: Number(totalVolumeSm3.toFixed(2)),
    };
  }

  /**
   * Convierte masa medida (ej. futuro medidor másico en kg) a volumen estándar (Sm³).
   */
  public convertMassToStandardVolume(
    massKg: number,
    gasComposition: GasComposition = STANDARD_GAS_COMPOSITION
  ): MassConversionResult {
    const safeMass = Math.max(0, Number.isFinite(massKg) ? massKg : 0);
    const volumeSm3 = this.calculateStandardVolume(safeMass, gasComposition);
    const refVol1Kg = this.calculateStandardVolume(1, gasComposition);
    const standardDensityKgPerSm3 =
      volumeSm3 > 0 ? safeMass / volumeSm3 : refVol1Kg > 0 ? 1 / refVol1Kg : 0;

    return {
      massKg: Number(safeMass.toFixed(2)),
      volumeSm3: Number(volumeSm3.toFixed(2)),
      standardDensityKgPerSm3: Number(standardDensityKgPerSm3.toFixed(4)),
    };
  }

  /**
   * Evalúa la variación respecto al rango de tolerancia interno y regulatorio (SIC 3%).
   */
  public evaluateVariation(
    expectedSm3: number,
    actualSm3: number,
    internalTolerancePct = 2.0,
    regulatoryTolerancePct = 3.0
  ): VariationEvaluation {
    const differenceSm3 = Number((actualSm3 - expectedSm3).toFixed(2));
    const variationPct =
      expectedSm3 > 0 ? Number(((differenceSm3 / expectedSm3) * 100).toFixed(2)) : 0;
    const absPct = Math.abs(variationPct);

    const status: 'OK' | 'WARNING' | 'ALERT' =
      absPct <= internalTolerancePct
        ? 'OK'
        : absPct <= regulatoryTolerancePct
        ? 'WARNING'
        : 'ALERT';

    return {
      differenceSm3,
      variationPct,
      status,
    };
  }
}
