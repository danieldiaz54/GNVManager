# SDD Spec: Transformación Operacional GNV Manager — Fase 1 (Piloto Montería)

**Branch**: `feat/v1-pilot-phase1` (desde `dev`)  
**Fecha**: 2026-12-03  
**Base de Evidencia**: Consolidación con Gerencia, Visita a Estación Madre Sabanas, Visita a EDS La Mota y formatos reales de operación (`Docs/` — solo lectura local).

---

## 1. Objetivo de Fase 1

Transformar **GNV Manager** en una aplicación externa a Distracom / FuelControl orientada al control de inventario físico y trazabilidad real de extremo a extremo para el piloto en Montería:
1. **La Vara de Aforo (Calculadora de Inventario Físico)**: calcular el inventario instantáneo en $Sm^3$ y $\text{kg}$ por cada módulo/batería físico de una estación a partir de presión manométrica (`barg`), presión atmosférica local ($P_{\text{atm}}$), temperatura real ($^\circ\text{C}$) y cromatografía/densidad.
2. **Viajes UAT Unificados**:
   - **Cargue + Requinte(s)** en Estación Madre bajo un mismo viaje y número de remisión (`Torre de Cargue`, `Corrector de Volumen CV`, presión/temperatura inicial y final, colchón residual).
   - **Descargue en Estaciones Hijas (Llave por Llave)**: captura cilindro por cilindro (`1..11` o `1..12`) de la UAT con `Temp. UAT`, registro de ganancia en almacenajes locales de la EDS (ordenados físicamente sin inversión), campo opcional de medidor másico futuro (`kg`) y cierre explícito mediante **Último traslado**.
3. **Catálogos Reales**: Estaciones (`Station` con `StationStorageBank` ordenados) y Flota de Tráileres (`TrailerUnit`).
4. **Esquema preparado para Fase 2**: `StationInventorySnapshot` y `StationDailyBalance` listos en BD para cruzar ventas FuelControl a día vencido y cierres mensuales sin migraciones disruptivas.

---

## 2. Fórmulas y Reglas de Dominio

1. **Presión Absoluta por Plaza**:
   $$P_{\text{abs}} = P_{\text{manométrica}} + P_{\text{atm ciudad}}$$
   - Montería / Nivel del mar: $P_{\text{atm}} = 1.01325\text{ bar}$.
   - Bogotá / Altitud: configurable por estación (ej. $0.747\text{ bar}$).
   - Límite de seguridad operativa: $P_{\text{abs}} \le 265\text{ bar}$ (`PressureExceededException`).
2. **Aforo Instantáneo (`calculateInstantInventory`)**:
   - Calcula $Z(P_{\text{abs}}, T_K, \text{gas})$ mediante Dranchuk-Abu-Kassem (Newton-Raphson) y obtiene `massKg` y `volumeSm3`.
3. **Transferencia Cilindro por Cilindro (`calculateCylinderBatchTransfer`)**:
   - Para cada cilindro $i$: $\Delta m_i = \max(0, m_{\text{ini}, i} - m_{\text{fin}, i})$ en `DESCARGUE`, o $\max(0, m_{\text{fin}, i} - m_{\text{ini}, i})$ en `CARGUE`, considerando `initialTempC` y `finalTempC`.
4. **Conversión desde Medidor Másico (`convertMassToStandardVolume`)**:
   - Convierte $\text{kg} \to Sm^3$ usando la densidad estándar calculada para la composición de gas activa.
5. **Semáforo de Variación (`evaluateVariation`)**:
   - Variación $\% = \frac{\text{Real} - \text{Esperado}}{\text{Esperado}} \times 100$.
   - $|\%| \le \text{tolerancia interna}$ (`2.0%` por defecto) $\to$ `OK` (verde).
   - $\text{tolerancia interna} < |\%| \le 3.0\%$ (límite SIC) $\to$ `WARNING` (amarillo).
   - $|\%| > 3.0\% \to$ `ALERT` (rojo).

---

## 3. Contratos REST (Protegidos por JWT `requireAuth`)

- `POST /api/v1/thermodynamics/aforo-instant`: cálculo de inventario por bancos + persistencia opcional de `StationInventorySnapshot`.
- `GET/POST/PUT/DELETE /api/v1/stations` y `POST/PUT/DELETE /api/v1/stations/:id/banks`, `GET /api/v1/stations/:id/snapshots`.
- `GET/POST/PUT/DELETE /api/v1/trailers`.
- `GET /api/v1/trips`, `GET /api/v1/trips/:id`, `POST /api/v1/trips`, `POST /api/v1/trips/:id/loading-events`, `POST /api/v1/trips/:id/unloading-stops`, `DELETE /api/v1/trips/:id`.
