# Reglas de Rendimiento, Escalabilidad y Eficiencia UX (`performance-auditor`)

1. **Cero Cargas Innecesarias (Resumen Primero, Detalle Bajo Demanda)**:
   - Los listados generales (`GET /trips`, `GET /stations?summary=true`, `GET /users`) deben devolver únicamente los campos necesarios para la tabla o selector.
   - Las relaciones densas (`cylinderReadings`, `bankReadings`, `inventorySnapshots`, `sessions`) se cargan únicamente bajo demanda al abrir, expandir o seleccionar un registro específico.
   - Las pestañas y rutas no deben disparar peticiones de otros módulos ni endpoints bloqueados por RBAC.

2. **Escalabilidad Vertical (Algoritmos, Índices y Payload)**:
   - Usar `Map` o `Set` para cruces en memoria (`O(n)`); prohibidos `.find()` o `.filter()` anidados dentro de bucles sobre listados crecientes.
   - Todo campo usado en `where` u `orderBy` de tablas transaccionales debe contar con `@@index` en `backend/prisma/schema.prisma`.
   - Usar `select` acotados, `take` en históricos y `Promise.all` para consultas independientes.

3. **Escalabilidad Horizontal (Stateless y Pooling Seguro)**:
   - Un único `PrismaClient` compartido (`backend/src/infrastructure/database/prismaClient.ts`).
   - Las cachés en memoria del servidor deben ser efímeras (TTL acotado) e invalidables, sin romper consistencia si existen múltiples instancias.
   - En frontend, usar `React.lazy` por ruta, caché de catálogos con invalidación al mutar/cerrar sesión y `AbortController` en cálculos en vivo.

4. **UX de Mínima Fricción (Menor Cantidad de Clics) y Spinners**:
   - Evitar listas interminables: priorizar selectores directos (ej. seleccionar estación primero) y auto-asignar la estación en operadores únicos.
   - Toda operación asíncrona (carga de módulo, expansión de fila, cálculo en vivo y botón de guardado) debe mostrar `LoadingState` o `Spinner` y bloquear doble envío.
