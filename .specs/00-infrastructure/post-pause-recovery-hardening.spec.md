# Especificación SDD: Recuperación Post-Pausa, Aislamiento y Endurecimiento Técnico

## 1. Contexto
Tras ~2 meses de pausa del proyecto, la auditoría de estado detectó:
1. Los endpoints de dominio del backend (`/api/v1/gas-profiles`, `/api/v1/reconciliation`, `/api/v1/storage-modules`, `/api/v1/thermodynamics`) estaban expuestos sin validación JWT (`requireAuth`), mientras que solo `/api/v1/auth/me` exigía token.
2. En el frontend, `StorageService` utilizaba `fetch()` nativo sin adjuntar el token `Bearer` de sesión, y el interceptor de `axios` se registraba únicamente en `useEffect` de `AuthProvider` (riesgo de condición de carrera en montaje inicial y ausencia de manejo global de `401`).
3. En `server.ts`, `dotenv.config({ path: specificEnvPath, override: true })` sobreescribía variables previamente inyectadas por `dotenv-cli` (ej. `dotenv -e .env`) o por el entorno de despliegue, y `CORS` omitía explícitamente el método `PATCH` requerido por `PATCH /api/v1/reconciliation/:id/sale`.
4. `backend/tsconfig.json` (`verbatimModuleSyntax: true` + `module: nodenext` + `types: []`) era incompatible con `"type": "commonjs"` de `backend/package.json`, provocando fallos en `tsc --noEmit`; `backend/vitest.config.ts` emitía advertencia ESM/CJS; y el frontend presentaba errores de `tsc --noEmit` en `ui/select.tsx`, `lib/utils.ts` e imports sin usar.

## 2. Requerimientos Técnicos

### 2.1 Seguridad API y CORS (Backend)
- Proteger con `requireAuth` (JWT Bearer) todos los routers de dominio:
  - `/api/v1/gas-profiles`
  - `/api/v1/reconciliation`
  - `/api/v1/storage-modules`
  - `/api/v1/thermodynamics`
- Mantener públicos únicamente `POST /api/v1/auth/login` y `GET /api/v1/health`.
- Incluir `'PATCH'` en `corsOptions.methods` de `server.ts`.
- En `auth.middleware.ts`, validar explícitamente la existencia del token tras `split(' ')[1]` para compatibilidad con `noUncheckedIndexedAccess`.

### 2.2 Carga de Entorno y Arranque Seguro
- En `server.ts`, eliminar `override: true` en `dotenv.config({ path: specificEnvPath })` para respetar variables ya inyectadas por `dotenv-cli` (`backend/.env` local Docker) o por Vercel.
- Evitar levantar el listener HTTP (`app.listen`) cuando `process.env.VITEST` esté definido, permitiendo pruebas integrales directas sobre la instancia Express exportada.
- Agregar scripts locales seguros en `backend/package.json` (`dev:local`, `db:push:local`, `db:seed:local`) apuntando a `backend/.env` (Docker PostgreSQL en `localhost:5433`).

### 2.3 Cliente HTTP y Sesión JWT (Frontend)
- Migrar `frontend/src/core/api/storage.service.ts` de `fetch()` a `axios` para heredar automáticamente el encabezado `Authorization: Bearer <token>`.
- Hacer idempotente `setupAxiosInterceptors()` en `frontend/src/core/api/auth.service.ts` e invocarlo al cargar el módulo.
- Agregar interceptor de respuesta para limpiar credenciales locales y emitir el evento `gnv:unauthorized` ante respuestas `401` (excluyendo `/auth/login`), sincronizado en `AuthContext.tsx`.

### 2.4 Calidad Estática (`tsc --noEmit`, `oxlint`, Vitest)
- Alinear `backend/tsconfig.json` con CommonJS (`module: commonjs`, `moduleResolution: node`, `verbatimModuleSyntax: false`, `types: ["node"]`, `noEmit: true`, `strict: true`).
- Migrar `backend/vitest.config.ts` a `backend/vitest.config.mts` para eliminar advertencias CJS/ESM.
- Tipar estrictamente `frontend/src/components/ui/select.tsx` y `frontend/src/lib/utils.ts`, y limpiar imports/variables no usadas en el frontend sin alterar comportamiento visual ni de dominio.

## 3. Criterios de Aceptación (QA)
1. `cd backend && npm test` pasa al 100%, incluyendo `tests/auth-protection.spec.ts` (401 sin token / token inválido en rutas protegidas, 200 en `/health` y 200 con JWT válido).
2. `cd backend && npx tsc --noEmit` termina con código `0`.
3. `cd frontend && npx tsc --noEmit`, `npm run lint` (0 errores) y `npm run build` terminan con código `0`.
4. Smoke test E2E contra PostgreSQL Docker local (`localhost:5433`) confirma login + flujo autenticado en `/storage-modules`, `/gas-profiles`, `/reconciliation` y `/thermodynamics/calculate`.
