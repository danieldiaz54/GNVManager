# Especificación SDD: Simplificación de Fuentes de Gas (Parámetros Pre-calculados)

## 1. Contexto y Objetivo
Los reportes cromatográficos de las estaciones proveen los valores físicos y propiedades ya calculadas. El motor termodinámico no recalcula propiedades a partir de la cromatografía de 11 componentes; únicamente consume los parámetros guardados en la fuente seleccionada. Por ello, se simplifica el módulo de **Fuentes de Gas** para capturar y exhibir exclusivamente los datos reales usados en el cálculo, manteniendo compatibilidad hacia atrás con los registros históricos en base de datos.

## 2. Parámetros Esenciales en `GasProfile`
- **Requeridos**:
  - `name` (`String`): Identificador de la fuente.
  - `molarMass` (`Float`, g/mol): Usado directo en cálculo de masa, volumen estándar y presión estabilizada.
  - `criticalPressure` (`Float`, bar): Usado directo para $P_r = P / P_c$ en el solver DAK.
  - `criticalTemperature` (`Float`, K): Usado directo para $T_r = T / T_c$ en el solver DAK.
- **Opcionales**:
  - `compressibilityFactor` (`Float?`, $Z_{std}$): Cuando está presente y es $> 0$, `CalculateThermodynamicTransferUseCase.calculateStandardVolume` lo usa directamente para convertir masa a Sm³ sin recalcular $Z$ a condiciones estándar (fallback al solver DAK si es nulo o ausente).
  - `specificGravity` (`Float?`): Campo auxiliar opcional en el formulario de creación/edición con asistente de cálculo puntual ($M = G \times 28.9625$, $P_c$ y $T_c$ según Sutton 1985) para dejar fijos los parámetros antes de guardarlos en base de datos.
- **Compatibilidad de Esquema**:
  - `methanePercentage` y `specificGravity` pasan a ser opcionales/nullable en Prisma y en el esquema Zod del controlador de fuentes de gas; las columnas históricas existentes en `gas_profiles` se conservan sin borrado destructivo.

## 3. UI/UX (Módulo de Fuentes de Gas y Consola de Despacho)
- **Formulario (`GasProfilesModule.tsx`)**: reducido a una tarjeta única con los 5 campos esenciales (`name`, `molarMass`, `criticalPressure`, `criticalTemperature`, `compressibilityFactor`) más un bloque compacto opcional de `specificGravity` con botón **"Estimar desde gravedad específica"**. Inicialización en reposo (valores en `0` / vacío al crear).
- **Tabla de Fuentes**: columnas `Fuente de Gas`, `Masa Molar (g/mol)`, `Presión Crítica (bar)`, `Temp. Crítica (K)`, `Factor Z Estándar`, `Gravedad Esp.` y `Acciones`.
- **Consola de Despacho (`DispatchConsole.tsx`)**: la tarjeta de Fuente de Gas muestra `M` (g/mol), `Pc` (bar), `Tc` (K) y `Z std` (o `Gr`) directamente desde la fuente seleccionada.

## 4. Criterios de Verificación (QA)
1. Pruebas unitarias validan que `GasComposition.standardZFactor` se usa directamente en `calculateStandardVolume` cuando se provee, y conserva el comportamiento previo cuando se omite.
2. `tsc --noEmit` en backend y frontend finalizan con código `0`.
3. `oxlint` (0 errores) y `vite build` pasan en frontend.
4. Smoke test en Docker PostgreSQL local valida creación simplificada (`name`, `molarMass`, `criticalPressure`, `criticalTemperature`, `compressibilityFactor`), cálculo autenticado con ese `gasProfileId` y eliminación limpia.
