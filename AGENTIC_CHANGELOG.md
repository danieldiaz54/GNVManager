# Agentic Architecture Changelog

## [2026-12-27] - Cloud Remote Sessions Governance (Supabase Dev & Google Drive Docs)

### Changed
- **`AGENTS.md`**:
  - Actualizada la Sección 0 para documentar **Supabase `GNV Manager - DEV`** (`ansyihgzfjqcftrqysco`, `us-east-1`, RLS activo) y las reglas de operación para sesiones remotas en la nube (secretos de entorno `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` y acceso de solo lectura a Drive).
  - Actualizado el rol de `docs-oracle` (#6) para incorporar la carpeta privada **`GNV`** en Google Drive (`19uv82xnKSDbVYrxep76RkH-ZKES9lMB5`) junto con su estructura de 5 carpetas principales, manteniendo la prohibición total de exposición en Git y la inmutabilidad de fuentes.
- **`.agents/docs-oracle/persona.md`**: Documentado el mapa exacto de carpetas en Google Drive (`01_Fuentes_y_Cromatografias`, `02_Almacenamiento_y_Fichas`, `03_Formatos_Operativos`, `04_Reuniones_y_Visitas`, `99_Varios`) y la directiva obligatoria `gdrive readonly` para sesiones remotas en la nube.
- **`backend/.env.development.example`**: Añadida plantilla comentada de conexión para Supabase Dev (pooler `:6543` y directa `:5432`, sin credenciales reales).

## [2026-12-28] - Remote Iteration Workflow & Vercel Preview Governance

### Changed
- **`AGENTS.md`**: Añadida la Regla 6 en la Sección 0 formalizando el flujo de iteración en sesiones remotas: validación en VM (Docker PostgreSQL local o Supabase Dev), **Vercel Preview Deployments** por rama activa (`feat/*`, `fix/*`) conectados a **Supabase `GNV Manager - DEV`** para QA manual en navegador sin hacer merge a `dev`, integración en `dev` únicamente tras validación y sincronización local mediante `git pull origin dev`.

## [2026-12-07] - Performance, Scalability, SOLID & Decoupled Reusability Governance

### Added
- **Subagent `performance-auditor`**: Definido en `.agents/performance-auditor/persona.md` para auditar escalabilidad horizontal/vertical, complejidad algorítmica, principios SOLID, código limpio, desacoplamiento de funcionalidades para reutilización futura, cargas bajo demanda sin datos innecesarios, mínima cantidad de clics y feedback visual con spinners (`LoadingState` / `Spinner`).
- **Contextual Rulebook (`.agents/rules/performance-scalability.md`)**: Reglas transversales de rendimiento, SOLID y reutilización para backend (singleton Prisma, `TtlCache` acotado, servicios de aplicación desacoplados, índices FK/compuestos, `select` acotados, `compression`) y frontend (`React.lazy`, chunks Vite, caché cliente con TTL, hooks desacoplados `useDebouncedAbortable`, primitivos en `components/ui/`, navegación rápida con `Enter`).

### Changed
- **`AGENTS.md`**: Incorporado `performance-auditor` como subagente #8 en el catálogo especializado con mandato explícito de SOLID y desacoplamiento de flujos, integrado en el diagrama y protocolo de ejecución del Orquestador (Sección 3) y referenciada `.agents/rules/performance-scalability.md` en la Sección 5.

## [2026-10-08] - Proactive Agentic Optimization & Safety Governance

### Added
- **Subagent `security-auditor`**: Definido en `.agents/security-auditor/persona.md` para auditoría DevSecOps, revisión de RBAC, sanitización de inputs y prevención de fuga de credenciales.
- **Subagent `docs-oracle`**: Formalizado en `.agents/docs-oracle/persona.md` para consulta y extracción de especificaciones desde `Docs/` local sin exposición remota.
- **Safety Gate Lifecycle Hooks (`.agents/hooks.json`)**: Interceptor `PreToolUse` en Node.js (`.agents/scripts/safety-gate.js`) para prevenir comandos destructivos en base de datos o sistema de archivos.
- **Contextual Rules (`.agents/rules/`)**:
  - `ui-strict-types.md`: Tipado estricto y ergonomía numérica en frontend.
  - `domain-purity.md`: Aislamiento de Clean Architecture en el núcleo de dominio.
- **Especificación SDD**: `.specs/00-infrastructure/agentic-optimization.spec.md`.

### Changed
- **`AGENTS.md`**: Actualizado para incluir al `security-auditor` y documentar la arquitectura de hooks y mejora continua del flujo agéntico.

## [2026-10-09] - User-Driven UI/UX Design System Governance

### Added
- **UI Design System Manifesto (`.agents/rules/ui-design-system.md`)**: Reglas grabadas a partir de las correcciones manuales del usuario:
  - **Lenguaje de Negocio Puro**: Prohibición de jerga de desarrollo ("AGA-8"), términos locales ("Sabanas"), carácter `&` (uso estricto de `y`), numeraciones artificiales ("1.", "2.") y glosarios/definiciones redundantes.
  - **Cromática Unificada de Acento Azul Gas**: Prohibición de paletas aleatorias por categoría (ámbar, celeste); todo foco, pestaña activa y badge utiliza el azul gas de la flama (`var(--color-accent)`). Semáforos rojo/amarillo/verde estrictamente reservados para riesgo físico/contractual.
  - **Proporciones y Espacio**: Prohibición de tarjetas gigantes de estado; implementación de barras estilizadas de fila única (~40px alto). Progressive disclosure obligatorio en selectores jerárquicos (categorías de nivel superior primero).
  - **Ergonomía Numérica**: Inicialización de consola y telemetría siempre en `0` (sin valores por defecto). Auto-selección en foco, modo decimal sin spinners nativos y sanitización regex de ceros a la izquierda.
  - **Tipografía Industrial**: Inter con cifras tabulares (`tnum`) para lectura extendida y JetBrains Mono para instrumentación métrica. Cero fuentes serifadas.

### Changed
- **`.agents/designer/persona.md`**: Actualizado el system prompt del subagente `designer` para adherirse obligatoriamente a este manifiesto en cada iteración y respetar el diseño responsive en toda la aplicación.
- **`AGENTS.md`**: Gobernanza del subagente `designer` y reglas dinámicas sincronizadas con el nuevo manifiesto de diseño y la ley de diseño responsive de grado industrial.

### Added (Responsive Design Consolidation)
- **Directiva de Diseño Responsive de Grado Industrial (`ui-design-system.md` Sec. 6)**:
  - Principio mobile-first aplicado transversalmente en la aplicación (360px a 4K).
  - Prohibición total de desbordamiento horizontal (`overflow-x-hidden` y anchos elásticos).
  - Envoltura obligatoria de tablas densas en contenedores con scroll horizontal autónomo (`overflow-x-auto`).
  - Áreas táctiles mínimas para campo/planta (40px-44px) y botones extendidos a ancho completo en móviles (`w-full sm:w-auto`).
  - Modales adaptables con `max-h-[90vh]` y scroll interno.

### Changed (Business Vocabulary Refinement)
- **Prohibición Total de "Certificar" en Favor de "Estimar"**:
  - Grabada la regla en `ui-design-system.md`, `persona.md` y `AGENTS.md`.
  - Reemplazadas todas las referencias a *"certificar"*, *"certificado"* o *"Aforo Cert"* por **`estimar`**, **`estimado`** y **`Aforo Est.`** en `DispatchConsole.tsx`, `ReconciliationLedger.tsx`, `GasProfilesModule.tsx` y `HomeModule.tsx`.

### Added (Beta Versioning Protocol)
- **Protocolo de Versionamiento Beta y Prohibición de Etiqueta "PRO"**:
  - Eliminada la etiqueta comercial `"v2.0 PRO"` del header principal ([`SaaSLayout.tsx`](file:///c:/Users/DesarrolloIT%20Android/Desktop/Daniel/GNV/GNV%20Manager/frontend/src/layouts/SaaSLayout.tsx)) e implementada la nomenclatura decimal `beta 0.2`.
  - Grabada la regla en `AGENTS.md`, `ui-design-system.md` (Sec. 8) y `persona.md` (Regla 9): las fases pre-lanzamiento usan estrictamente numeraciones `beta 0.X`, y la versión `1.0` queda reservada exclusivamente para el lanzamiento oficial a producción.

### Added (Light Mode Default Governance)
- **Inicialización Obligatoria en Modo Claro**:
  - Reconfigurado [`ThemeContext.tsx`](file:///c:/Users/DesarrolloIT%20Android/Desktop/Daniel/GNV/GNV%20Manager/frontend/src/context/ThemeContext.tsx) para arrancar siempre en modo claro (`light`) por defecto y requerir activación manual para el modo oscuro, purgando valores heredados que forzaban el modo oscuro.
  - Grabada la directiva en `ui-design-system.md` (Sec. 2), `AGENTS.md` y `persona.md` (Regla 10).




