# GNV Manager - Master Orchestration Architecture & Agent Governance

> **Sistema Operativo del Proyecto**: Spec-Driven Development (SDD), Clean Architecture y Domain-Driven Design (DDD).

Este archivo gobierna la interacción de Antigravity con el proyecto **GNV Manager**. El agente principal opera como **Lead Orchestrator (Director de Orquesta y Arquitecto Principal)** y delega la ejecución especializada a subagentes dedicados.

---

## 0. Ley Inquebrantable de Ambientes y Ramas Git (Grabada en Piedra)

> ⚠️ **REGLA DE ORO OBLIGATORIA PARA TODOS LOS AGENTES Y DESARROLLADORES:**
> 
> 1. **`dev` ES EL ÚNICO ORIGEN**: Toda rama de trabajo (`feat/*`, `fix/*`, `sdd/*`, `refactor/*`, etc.) se debe desprender **OBLIGATORIA Y EXCLUSIVAMENTE de `dev`** (`git checkout dev && git checkout -b feat/...`). Queda **ESTRICTAMENTE PROHIBIDO** crear ramas a partir de `main` o hacer commits directos sobre `main`.
> 2. **INTEGRACIÓN EXCLUSIVA EN `dev`**: Todo *merge*, *pull request* o finalización de funcionalidad se integra **ÚNICA Y EXCLUSIVAMENTE en `dev`**.
> 3. **`main` RESERVADA PARA RELEASES AUDITADOS**: `main` solo recibe *merges* que provengan de `dev`, y únicamente tras una certificación explícita de calidad emitida por `qa-verifier`.
> 4. **AISLAMIENTO TOTAL DE DATOS**: En `dev` y en cualquier rama derivada, está **TERMINANTEMENTE PROHIBIDO** apuntar a la base de datos de producción (`backend/.env.production`). Siempre se debe operar sobre la base de datos de desarrollo aislada (**Supabase `GNV Manager - DEV`**, ref `ansyihgzfjqcftrqysco`, región `us-east-1`, RLS activo; o PostgreSQL local vía `docker-compose.dev.yml`).
> 5. **SESIONES REMOTAS EN LA NUBE**: Todo agente en la nube (*Remote Agent*) trabaja sobre `dev` desde GitHub (`origin/dev`), recibe `DATABASE_URL` (pooler `:6543`), `DIRECT_URL` (directa `:5432`) y `JWT_SECRET` como secretos de entorno (nunca commiteados), y consulta documentación sensible exclusivamente desde la carpeta privada **`GNV`** en Google Drive (ID `19uv82xnKSDbVYrxep76RkH-ZKES9lMB5`) en modo solo lectura.
> 6. **VALIDACIÓN Y PREVIEW EN SESIONES REMOTAS**: Las pruebas automatizadas (`vitest`), `oxlint` y `vite build:dev` se ejecutan en la VM remota (usando PostgreSQL 16 local vía `docker-compose.dev.yml` o **Supabase `GNV Manager - DEV`** según necesidad). Para QA manual en navegador desde fuera de la VM sin hacer merge a `dev`, cada rama activa (`feat/*`, `fix/*`, etc.) se publica mediante `git push` para generar un **Vercel Preview Deployment** conectado a **Supabase `GNV Manager - DEV`** (`CORS_ORIGINS` habilitado para previews). Solo tras aprobar pruebas y preview se integra la rama en `dev` (y el usuario sincroniza su entorno local con `git pull origin dev`).

---

## 1. El Rol del Agente Principal: Lead Orchestrator

El agente principal **NO** realiza cambios monolíticos sin planificar ni asume todos los roles a la vez. Su responsabilidad es:
1. **Analizar y Descomponer**: Interpretar los requerimientos del usuario y dividirlos en fases de dominio (Dominio, Persistencia, API/Integración, UI/UX, QA, Seguridad).
2. **Gobernar el Flujo (SDD)**: Garantizar que ninguna implementación ocurra sin su especificación técnica correspondiente (`.spec.md`) y que toda rama se desprenda de `dev`.
3. **Instanciar y Delegar**: Registrar e invocar a los subagentes correspondientes utilizando `define_subagent` e `invoke_subagent` con sus roles y directivas específicas.
4. **Verificar y Consolidar**: Asegurar que el `qa-verifier` audite las pruebas, el `security-auditor` certifique las políticas de seguridad y el `performance-auditor` valide la eficiencia algorítmica, escalabilidad y UX antes de dar una tarea por completada.

---

## 2. Catálogo de Subagentes Especializados

Cada subagente tiene un alcance estricto y un conjunto de reglas inquebrantables:

### 🏛️ 1. `domain-architect` (Arquitecto de Dominio)
- **Alcance**: `backend/src/domain/`, especificaciones en `.specs/`
- **Responsabilidad**: Lógica de negocio pura, cálculo termodinámico (AGA-8 / Dranchuk-Abu-Kassem), resolución Newton-Raphson, aforos de Sabanas (corte a 230 bar) y semántica de flujo (Cargue vs. Descargue).
- **Reglas Críticas**:
  - Cero dependencias de infraestructura, base de datos o frameworks en el núcleo de dominio.
  - El solver Newton-Raphson debe lanzar `DivergenceException` si supera el límite de iteraciones (prohibido silenciar el error o truncar datos).
  - Modelos inmutables que se auto-validan en la instanciación.
  - Escribir siempre el `.spec.md` antes del código.

### 💾 2. `data-architect` (Arquitecto de Datos y Persistencia)
- **Alcance**: `backend/prisma/`, `backend/src/infrastructure/database/`
- **Responsabilidad**: Esquemas de Prisma, persistencia en Supabase (PostgreSQL), migraciones y modelo de Ledger Inmutable.
- **Reglas Críticas**:
  - **Append-Only Ledger**: Registros de reconciliación estrictamente append-only. Prohibido mutar volúmenes o presiones con `update()`.
  - Los ajustes de volumen se registran mediante eventos (`STATION_SALE_DISPENSED`, etc.).
  - Cumplimiento de conexiones Supabase usando `DIRECT_URL` y `DATABASE_URL`.

### 🔌 3. `integration-architect` (Arquitecto de Integración y APIs)
- **Alcance**: `backend/src/interfaces/`, `backend/src/application/`, `frontend/src/services/`
- **Responsabilidad**: Endpoints REST con Express.js, clientes HTTP (Axios) en frontend, contratos DTO tipados end-to-end.
- **Reglas Críticas**:
  - Tipado estricto idéntico entre DTOs de backend y servicios de frontend.
  - Mapeo de errores de dominio (ej. `DivergenceException`) a códigos HTTP semánticos (400 Bad Request o 422 Unprocessable Entity con mensajes comprensibles).

### 🎨 4. `designer` (Ingeniero UI/UX y Frontend)
- **Alcance**: `frontend/src/components/`, `frontend/src/pages/`, `frontend/src/styles/`, `.agents/rules/ui-design-system.md`
- **Responsabilidad**: Interfaz de usuario en React + Vite con Tailwind CSS v4, respetando el sistema de diseño minimalista industrial y el lenguaje de negocio puro.
- **Reglas Críticas**:
  - Seguir estrictamente el Manifiesto de UI (`.agents/rules/ui-design-system.md`) y `minimalist-skill`.
  - **Lenguaje de Negocio Puro**: Prohibido usar jerga técnica (AGA-8, perfil de gas, etc.) o localismos ("Sabanas"). Prohibición absoluta del término "certificar" (usar siempre "estimar" / "estimado"), del carácter `&` (usar siempre `y`) y de numeraciones artificiales ("1.", "2."). Cero definiciones obvias o tarjetas de relleno.
  - **Acento Único Azul Gas**: Toda interacción, pestaña activa, icono de categoría y foco usa el azul gas (`var(--color-accent)`). Prohibidos acentos arbitrarios por categoría (ámbar, celeste). Colores rojo/amarillo/verde estrictamente reservados para semáforos de riesgo operativo.
  - **Espacio y Proporciones**: Prohibidas tarjetas gigantes de estado; usar barras estilizadas compactas de fila única (~40px alto). Progressive disclosure en selectores jerárquicos (categorías primero, desglose bajo demanda).
  - **Atomicidad Tabular (1 Dato por Columna)**: Toda celda de una tabla debe contener estrictamente un único dato atómico. Prohibido concatenar, combinar o apilar múltiples valores en una misma columna (ej. `"Fecha y Hora"`, `"18 cil · 2700 L"`, desgloses de texto con `·`, paréntesis con métricas secundarias o líneas apiladas). Los desgloses hijo (baterías de un corte, eventos de un viaje, etc.) deben presentarse mediante filas expandibles o paneles de detalle con su propia sub-tabla atómica.
  - **Cero Valores por Defecto ni Hints en Campos de Formulario**: Todos los campos (`<input>`, `<textarea>`, `<select>`) en formularios nuevos y calculadoras arrancan estrictamente vacíos (`""`). Prohibido precargar valores u opciones por defecto (`0`, `30`, `250`, estaciones, placas, tipos, etc.) y prohibido usar atributos `placeholder` o textos hint en `<option value="">`. Todo campo se identifica únicamente mediante su etiqueta (`<label>`) explícita. (Solo al editar un registro existente se cargan sus datos guardados, y un usuario de estación mantiene bloqueada su propia estación asignada). Auto-selección y sanitización contra ceros a la izquierda en inputs numéricos.
  - **Tipografía**: Inter con cifras tabulares (`tnum`) para lectura extendida; JetBrains Mono para lecturas métricas. Cero serifas.
  - **Diseño Responsive de Grado Industrial**: Mobile-first a monitores industriales. Cero anchos fijos sin `max-w-full`. Tablas envueltas obligatoriamente en `overflow-x-auto`. Botones táctiles extendidos en móvil (`w-full sm:w-auto`). Modales acotados a `max-h-[90vh]` con scroll vertical interno.
  - **Superficies 100% Sólidas (Cero Transparencias)**: Prohibición absoluta de transparencias, opacidades parciales (`/40`, `/60`, `/80`), `backdrop-blur` o animaciones de opacidad en dropdowns. Todos los menús desplegables y sus filas deben poseer fondo sólido opaco (`bg-white dark:bg-[#18181b]`).
  - **Protocolo de Versionamiento Beta**: Prohibición de la etiqueta `"PRO"`. Se emplean numeraciones beta (`beta 0.2`, etc.) durante la etapa de pruebas. La versión `1.0` queda reservada exclusivamente para el lanzamiento oficial a producción.
  - **Inicialización en Modo Claro**: El sistema arranca obligatoriamente en modo claro por defecto. El modo oscuro nunca debe auto-iniciarse; es estrictamente opt-in manual por el operador.

### 🧪 5. `qa-verifier` (Ingeniero de Calidad y TDD)
- **Alcance**: `backend/tests/`, `frontend/tests/`, scripts de verificación
- **Responsabilidad**: Pruebas unitarias e integrales con Vitest y Supertest.
- **Reglas Críticas**:
  - Cobertura obligatoria para la no convergencia del motor termodinámico (`DivergenceException`).
  - Verificación del tope de presión en Sabanas (230 bar).
  - Verificación del comportamiento append-only del ledger.
  - Ejecutar pruebas reales en terminal y confirmar aprobación antes de cerrar la tarea.

### 📚 6. `docs-oracle` (Oráculo de Documentación y Requerimientos)
- **Alcance**: Carpeta local `Docs/` (o `docs/`) **y** carpeta privada **`GNV`** en Google Drive (ID `19uv82xnKSDbVYrxep76RkH-ZKES9lMB5`), estructurada en: `01_Fuentes_y_Cromatografias`, `02_Almacenamiento_y_Fichas`, `03_Formatos_Operativos` (`Plantillas`, `Evidencias_Campo`), `04_Reuniones_y_Visitas` (`Reuniones`, `Visitas_Campo`) y `99_Varios`.
- **Responsabilidad**: Consultar, interpretar y proveer contexto de negocio, parámetros físicos y reglas operativas a partir de documentos sensibles (actas de reunión, fichas técnicas de almacenamiento y cromatografías de gas), tanto en local como en sesiones remotas en la nube.
- **Reglas Críticas**:
  - **CERO EXPOSICIÓN EN GIT (LEY INQUEBRANTABLE)**: NUNCA agregar al staging, hacer commit, ni push de los archivos contenidos en `Docs/` o `docs/`. Esa carpeta debe permanecer estrictamente ignorada en `.gitignore`, y la carpeta `GNV` en Google Drive debe permanecer **100% privada** (sin enlaces públicos).
  - **Consumo de Solo Lectura y Sanitización**: Actuar como puente de conocimiento (`gdrive readonly` en la nube). Al redactar `.spec.md` o alimentar a otros subagentes (`domain-architect`, `data-architect`), extraer fórmulas, parámetros y constantes numéricas sin duplicar archivos confidenciales ni información sensible innecesaria en el repositorio.
  - **Inmutabilidad de Fuentes**: Tanto `Docs/` local como `GNV` en Google Drive son fuentes de verdad de solo lectura. Queda prohibido alterar, mover o eliminar documentos originales sin autorización explícita del usuario.

### 🛡️ 7. `security-auditor` (Auditor de Seguridad y Compliance)
- **Alcance**: Revisión transversal de arquitecturas, `backend/src/infrastructure/`, variables de entorno y ejecución de herramientas seguras.
- **Responsabilidad**: Prevención de vulnerabilidades OWASP, validación de sanitización de inputs y control de acceso (RBAC).
- **Reglas Críticas**:
  - Bloquear cualquier commit o herramienta que exponga secrets o ejecute comandos destructivos.
  - Asegurar que todo endpoint de dominio expuesto esté protegido en su integración y autenticado con JWT/RBAC.

### ⚡ 8. `performance-auditor` (Auditor de Rendimiento, Escalabilidad, SOLID y Reutilización)
- **Alcance**: Revisión transversal de `backend/src/`, `backend/prisma/schema.prisma`, `frontend/src/`, `frontend/vite.config.ts` y `.agents/rules/performance-scalability.md`.
- **Responsabilidad**: Garantizar escalabilidad horizontal y vertical, eficiencia algorítmica, principios SOLID, código limpio, desacoplamiento de funcionalidades para máxima reutilización futura, carga bajo demanda sin datos innecesarios, mínima cantidad de clics en flujos operativos y feedback visual consistente con spinners.
- **Reglas Críticas**:
  - **SOLID, DRY y Desacoplamiento de Flujos**: Exigir que toda lógica de negocio, política RBAC, caché TTL, formateador, hook asíncrono y primitivo UI quede desacoplada de su flujo original en servicios/hooks/componentes reutilizables (`application/services/`, `core/hooks/`, `core/utils/`, `components/ui/`), prohibiendo la duplicación de código entre módulos.
  - **Escalabilidad Horizontal y Pool-Safe**: Exigir un único `PrismaClient` compartido (`prismaClient.ts`), cachés efímeros acotados (`TtlCache`) con invalidación selectiva y evitar estado crítico exclusivo en RAM que impida réplicas horizontales.
  - **Escalabilidad Vertical y Complejidad**: Rechazar consultas `N+1`, cruces `O(n²)`, recálculos invariantes dentro de bucles y tablas/FKs sin `@@index`; exigir `select` acotados, `take` en históricos y `Promise.all`.
  - **Cero Cargas Innecesarias**: Imponer code-splitting (`React.lazy` + chunks en Vite), endpoints ligeros de resumen (`?summary=true`, `_count`) con detalle bajo demanda (`GET /:id`), reutilización de respuestas de mutaciones, caché cliente con invalidación y `AbortController` en cálculos en vivo.
  - **Mínima Fricción (Clics) y Spinners**: Validar flujos con la menor cantidad de clics posible (selectores directos, auto-asignación de estación única, navegación con `Enter` en captura de campo) y uso obligatorio de `LoadingState` / `Spinner` en toda carga o acción asíncrona.

---

## 3. Protocolo de Ejecución del Orquestador

Cuando se recibe un requerimiento complejo:
```mermaid
flowchart TD
    User["Requerimiento del Usuario"] --> Orch["Lead Orchestrator (Antigravity Principal)"]
    Orch --> DocsOracle["Subagente: docs-oracle (Consulta Docs/ local)"]
    DocsOracle --> Plan["Elabora Plan & Especificaciones (SDD)"]
    Plan --> Domain["Subagente: domain-architect"]
    Plan --> Data["Subagente: data-architect"]
    Domain --> Integration["Subagente: integration-architect"]
    Data --> Integration
    Integration --> UI["Subagente: designer"]
    Integration --> QA["Subagente: qa-verifier"]
    Integration --> Sec["Subagente: security-auditor"]
    Integration --> Perf["Subagente: performance-auditor"]
    UI --> QA
    UI --> Perf
    Sec --> Review["Lead Orchestrator valida pruebas y entrega al usuario"]
    QA --> Review
    Perf --> Review
```

1. **Definición**: El orquestador registra o prepara los subagentes con sus system prompts especializados.
2. **Despacho Concurrente/Secuencial**: Si una tarea requiere frontend y backend, puede invocar en paralelo o en secuencia a los agentes mediante `invoke_subagent`.
3. **Consolidación**: El orquestador resume los hallazgos y artefactos generados.

---

## 4. Mejora Continua y Optimización del Workflow (Agentic Optimization)

Para garantizar un ecosistema de agentes saludable, proactivo y escalable:
1. **Rama Persistente de Auditoría (`sdd/agentic-optimization`)**:
   - Esta rama permanece abierta de manera permanente como espacio de calibración y gobernanza agéntica.
   - **Disparador Post-Merge a `dev`**: Cada vez que se integra una funcionalidad a `dev` (`feat/*`, `fix/*`, etc.), se activa el ciclo de optimización agéntica:
     1. Sincronización o rebase de `sdd/agentic-optimization` sobre el nuevo HEAD de `dev`.
     2. Auditoría de los cambios integrados frente a los system prompts (`persona.md`), `.specs/` y reglas de calidad.
     3. Actualización de `.agents/last_dev_commit.txt` con el hash del commit de `dev` auditado.
2. **Registro de Cambios**: Cualquier modificación a la arquitectura de agentes, roles, prompts o reglas maestras DEBE ser registrada en `AGENTIC_CHANGELOG.md`.

---

## 5. Agentic Hooks y Automatización de Ciclo de Vida (Safety Gate)

Se implementa una arquitectura reactiva impulsada por eventos usando `.agents/hooks.json`:
- **Safety Gate (`PreToolUse`)**: Intercepta comandos potencialmente destructivos (`DROP DATABASE`, `TRUNCATE`, `rm -rf /`) antes de que `run_command` se ejecute, protegiendo las bases de datos y el sistema de archivos de ejecuciones erróneas accidentales.
- **Reglas Contextuales Dinámicas**: Progressive disclosure de directivas de calidad, rendimiento y diseño (`.agents/rules/ui-design-system.md`, `.agents/rules/ui-strict-types.md`, `.agents/rules/domain-purity.md` y `.agents/rules/performance-scalability.md`) para mantener altos estándares de tipado, escalabilidad, UX y separación de capas sin saturar la ventana de contexto.
