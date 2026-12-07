# Reglas de Rendimiento, Escalabilidad, SOLID y Reutilización (`performance-auditor`)

1. **SOLID, Código Limpio y Desacoplamiento de Flujos (Ley de Reutilización Obligatoria)**:
   - **Controladores y Páginas Delgados (SRP)**: Los controladores Express solo validan HTTP y delegan en servicios de aplicación reutilizables (`backend/src/application/services/`). Las páginas React delegan lógica reutilizable a hooks (`frontend/src/core/hooks/`), utilidades (`frontend/src/core/utils/`) y primitivos UI (`frontend/src/components/ui/`).
   - **Desacoplar del Flujo Original**: Toda lógica de cálculo (aforo, balance, variaciones), política RBAC/estación, caché TTL, formateo de fechas/números/errores, efecto debounce+abort, selector de estación o campo numérico debe diseñarse independiente del flujo donde nace para ser reutilizada en futuros módulos (ej. Fase 2).
   - **Cero Duplicación (DRY)**: Prohibido duplicar `getParamId`, `resolveGasComposition`, validaciones de estación/rol, `extractApiError`, alertas, cabeceras, estados vacíos o inputs numéricos entre módulos.

2. **Cero Cargas Innecesarias (Resumen Primero, Detalle Bajo Demanda)**:
   - Los listados generales (`GET /trips`, `GET /stations?summary=true`, `GET /stations/:id/snapshots`, `GET /users`) deben devolver únicamente los campos de resumen (o `_count`), cargando relaciones densas (`cylinderReadings`, `bankReadings`, `inventorySnapshots`, `sessions`) bajo demanda mediante `GET /:id`.
   - Reutilizar la respuesta de mutaciones (`POST`/`PUT`) en el estado local en lugar de re-consultar listados completos innecesariamente.
   - Las pestañas y rutas no deben disparar peticiones de otros módulos ni endpoints bloqueados por RBAC.

3. **Escalabilidad Vertical (Algoritmos, Índices y Payload)**:
   - Usar `Map` o `Set` para cruces en memoria (`O(n)`); prohibidos `.find()` o `.filter()` anidados dentro de `.map()` o bucles sobre listados crecientes.
   - Extraer cálculos invariantes (ej. referencia a 250 bar por estación/temperatura) fuera de los bucles para reducir de `O(N)` a `O(1)` llamadas costosas de CPU/Newton-Raphson.
   - Todo campo FK o usado en `where`/`orderBy` de tablas transaccionales debe contar con `@@index` en `backend/prisma/schema.prisma`.
   - Usar `select` acotados, `take` en históricos, `Promise.all` para lecturas independientes y compresión `gzip`.

4. **Escalabilidad Horizontal (Stateless y Pooling Seguro)**:
   - Un único `PrismaClient` compartido (`backend/src/infrastructure/database/prismaClient.ts`).
   - Las cachés en memoria del servidor deben usar `TtlCache` acotado (`<= 60 s` metadatos, `<= 15 s` sesiones) con invalidación selectiva por clave, manteniéndose seguras en réplicas horizontales.
   - En frontend, usar `React.lazy` por ruta, `cachedFetch` con invalidación al mutar/cerrar sesión y `useDebouncedAbortable` / `AbortController` en cálculos en vivo (sin incluir campos no físicos como `notes` en las dependencias).

5. **UX de Mínima Fricción (Menor Cantidad de Clics) y Spinners**:
   - Priorizar selectores directos (estación primero), auto-asignación en operadores únicos, auto-selección tras crear un registro y navegación rápida por teclado (`Enter`) en tablas de captura operativa.
   - Toda operación asíncrona (carga de módulo, expansión de fila, cálculo en vivo y botón de guardado) debe mostrar `LoadingState` o `Spinner` y bloquear doble envío.
