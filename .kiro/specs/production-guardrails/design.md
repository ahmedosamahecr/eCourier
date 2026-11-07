# Design Document: Production Guardrails

## Overview

This design implements Task 1 of the approved production-readiness plan for eCourier (`deliveryflow-saas`: Next.js 14.2.5, React 18.3.1, TypeScript 5.5.4). Before the Supabase migration of Task 5, it adds a pinned Node.js and npm toolchain, validated configuration with a Startup_Guard and fail-closed signing, a standard Error_Envelope with Request_IDs, a CI pipeline with matching local scripts, and Characterization_Tests that pin today's behavior. A reference such as R3.7 means Requirement 3, criterion 7 of `requirements.md`. "Behavior change N" means item N of the "Behavior changes" list in the requirements introduction.

### Scope: what changes and what is only pinned

| Area | Kind | Requirements |
|---|---|---|
| Toolchain pinning; configuration schema, validator, and accessor; Startup_Guard; fail-closed Signing_Module | Changes behavior (Behavior changes 1, 2, 7, 8) | R1 to R5 |
| Request_IDs, Error_Envelope and Error_Code_Catalog, Unexpected_Error handling, Error_Log_Entries, malformed bodies | Changes API responses and logs (Behavior changes 3, 4, 5, 9) | R6 to R11 |
| CI_Pipeline, Npm_Scripts, `verify`, Production_Start_Check | New tooling; `lint` and `test:payroll` change (Behavior changes 10, 11) | R12 to R14 |
| In-process test harness, determinism, Property_Tests | New test infrastructure, no runtime behavior | R15 |
| Payroll, payslip lifecycle, security modules, applications and tracking, courier portal, subscriptions, route coverage | Pinned by Characterization_Tests. Known_Weak_Behaviors stay, apart from R11. Only Behavior change 6 (`verifyPassword` for large scrypt costs, R18) changes code | R16 to R22 |

Every response and log line outside the listed Behavior changes keeps its Baseline_Response (R10.1, R10.5).

### Decisions assumed (to confirm)

| # | Assumed in this design (to confirm) | Where it shows |
|---|---|---|
| D1 | GitHub Actions is the CI provider | C11 |
| D2 | Production_Server needs the Supabase_Variables unless `ECOURIER_DEMO_MODE=true`, and always needs `APP_SECRET`. The Supabase values are validated but unused until Task 5 | C2, C3 |
| D3 | Flat envelope: `error` stays the message string; `code`, `request_id`, and `field` sit beside it | C6 |
| D4 | All 30 API route files return the envelope in this feature | C7, C10 |
| D5 | Node.js 24 LTS and npm 11; `.nvmrc` holds `24.22.2` | C1 |
| D6 | Malformed bodies that crash a route today get HTTP 400 | C9 |
| D7 | An inbound `x-request-id` is reused when well formed, otherwise a new ID is generated | C5 |
| D8 | A Production_Server uses the runtime values that the Startup_Guard validated, read in a way that Next.js does not replace with build-time values | C2 |
| D9 | `check:production-start`, `verify`, and the Test_Scripts give the same result whatever Env_Files or shell variables exist | C2, C12, C13 |
| D10 | A Test-only setting removes the 120 ms Repository delay | C2, C14 |

### Main design choices

| # | Choice | Rationale |
|---|---|---|
| 1 | The Startup_Guard runs in the Next.js instrumentation hook (`src/instrumentation.ts` with `experimental.instrumentationHook: true`) | Next.js awaits `register()` inside `app.prepare()`, after it loads the Env_Files and before it serves a request, and no middleware is involved (CVE-2025-29927) |
| 2 | The guard writes its own report, waits for the write to flush, and calls `process.exit(1)` | eCourier controls the exit code and the text: one message, no stack trace, no Next.js prefix (R3.6, R3.7, R3.16) |
| 3 | Runtime_Mode comes from the values that Next.js inlines into bundles (`NODE_ENV`, `NEXT_RUNTIME`), from `NEXT_PHASE`, and from a test-harness marker. An unbundled process without the marker counts as Production_Server | A runtime `NODE_ENV` cannot weaken `next start` (R3.17), and unknown contexts fail closed |
| 4 | Configuration values are read with computed `process.env[name]` into one snapshot per process, kept on `globalThis` | The Next.js define plugin replaces only literal `process.env.NEXT_PUBLIC_*` reads (D8), and every bundle of the process sees the same values (R4.3) |
| 5 | The configuration core (`schema`, `validator`, `redact`, `errors`, `startup-report`) imports nothing outside `src/lib/config`, like `src/lib/payroll/engine.ts` | `node --test`, the Startup_Guard, and the scripts run the same code without a bundler |
| 6 | The Config_Accessor starts with `import 'server-only'` | Next.js 14.2.5 maps `server-only` to an empty module for server layers and to a build error for client layers, so no package is needed (R4.6) |
| 7 | Tests supply configuration through an AsyncLocalStorage scope (`withTestConfig`) that only a Test process accepts | Overrides stay inside one test and its subtests, also when tests run concurrently (R4.7, R4.11) |
| 8 | Every message of the configuration modules, the Startup_Guard, and the Signing_Module passes a secret-substring scrubber last | R3.16, R4.10, and R5.9 hold even for a secret that contains text of the message |
| 9 | The Signing_Module keeps its formats and adds one key lookup as the first step of each create and verify call | Existing links and tokens keep verifying (R5.4), and production fails closed whatever the input (R5.2) |
| 10 | One route wrapper around all 37 Route_Handlers builds the flat Error_Envelope (D3, D4) | One place for Request_IDs, envelopes, Unexpected_Errors, and Error_Log_Entries; the Existing_UI_Consumers keep reading `error` and `field` (R10) |
| 11 | Request_IDs live in an AsyncLocalStorage request context that the wrapper opens | IDs work for direct handler calls without middleware (R6.7) and stay separate across concurrent requests (R6.9) |
| 12 | Tests run on `node --test` with an `--import` preload that resolves `@/`, extensionless paths, and `server-only`, fixes the clock, and seeds randomness | Route files load unchanged without new packages (R15.1). No property-based testing package can be installed, so the harness provides a small seeded generator (R15.7, R15.8, R15.12) |
| 13 | CI calls only Npm_Scripts, and `npm run verify` runs the same scripts in the same order | A local `verify` reproduces CI (R12.4, R13.7) |
| 14 | Scripts hide Env_File values by passing empty values to child processes | `@next/env` keeps a variable that already exists in the process environment, even an empty one, and the Config_Validator treats empty as unset (R2.14, D9) |
| 15 | `.npmrc` sets `engine-strict=true` | npm's own Engine_Check enforces `engines` and stops before it changes anything (R1.3) |

### Research findings

| Topic | Finding | Source |
|---|---|---|
| Node.js release line | 24.22.2 (2026-10-27) is the newest 24.x LTS release and bundles npm 11.19.1; 24.22.1 was a security release. The developer machine runs Node.js 24.19.0 with npm 11.17.0 | [Node.js release index](https://nodejs.org/dist/index.json) |
| npm Engine_Check | With `engine-strict=true`, `npm ci` and `npm install` exit with code 1 and `EBADENGINE` for a node or npm range that does not match, print `Required:` and `Actual:`, and `npm ci` leaves `node_modules` untouched. All 296 of the 452 Lockfile packages that declare `engines` accept Node.js 24.0.0, 24.19.0, 24.22.2 and npm 11.3.0, 11.17.0, 11.19.1. `npm config get node-version` prints `undefined` on npm 11.17.0, so a test cannot make npm check against another Node.js version | Verified locally |
| `next start` order | `startServer` binds the port; `router-server.js` runs `loadConfig(PHASE_PRODUCTION_SERVER)`, which loads the Env_Files; `render-server.js` awaits `app.prepare()`; `NextNodeServer.prepareImpl` requires `.next/server/instrumentation.js` and awaits `register()`. Requests that arrive meanwhile wait | `node_modules/next/dist/server/next-server.js` lines 470 to 483 |
| `next dev` and `next build` | `next dev` awaits `runInstrumentationHookIfAvailable()`. `next build` compiles the hook but does not call `register()`, and sets `NEXT_PHASE=phase-production-build` before it starts the static-generation workers, which inherit `process.env` | `next/dist/build/index.js` lines 1051 and 1087 to 1088, `next/dist/lib/worker.js` lines 34 to 36 |
| Inlined values | The define plugin replaces `process.env.NODE_ENV`, `process.env.NEXT_RUNTIME`, and every literal `process.env.NEXT_PUBLIC_*` member expression in bundles; computed access is left alone; nothing is replaced under `node --test` | `next/dist/build/webpack/plugins/define-env-plugin.js` line 107 |
| `server-only` | Layers in `GROUP.serverOnly` (React Server Components, route handlers, `instrument`) resolve `server-only` to `next/dist/compiled/server-only/empty`; every other layer gets `next-invalid-import-error-loader`, a build error | `next/dist/build/create-compiler-aliases.js` lines 133 to 140, `next/dist/lib/constants.js` lines 317 to 323, `next/dist/build/webpack-config.js` lines 955 to 999 |
| Middleware bypass | Next.js 14.2.5 predates the fix for a middleware bypass (fixed in 14.2.25), so no guardrail runs in middleware | [GHSA-f82v-jwr5-mffw](https://github.com/advisories/GHSA-f82v-jwr5-mffw) |
| Supabase keys | Projects now issue `sb_publishable_` and `sb_secret_` keys; the legacy JWT `anon` and `service_role` keys are being retired | [Supabase API keys](https://supabase.com/docs/guides/api/api-keys) |
| TypeScript under Node.js | Node.js runs `.ts` files by stripping types, which supports erasable syntax only (no enums, namespaces, or parameter properties) | [Node.js: running TypeScript natively](https://nodejs.org/learn/typescript/run-natively) |
| Current code | `signing.ts` reads `process.env.APP_SECRET` and falls back to a random key on `globalThis.__deliveryflowSigningKeyV1` for a missing or short value. `supabaseClient.ts` reads two `NEXT_PUBLIC_` values at module load and is imported nowhere. `session.ts` sets `secure` from `process.env.NODE_ENV`. Every signing call runs per request: the callers are API route handlers and the `force-dynamic` portal pages. The Repository, file storage, and Failure_Limiter keep their state on `globalThis` (`__deliveryflowDbV3`, `__deliveryflowFilesV1`, `__deliveryflowLimitsV1`) | Repository source |

## Architecture

### Module map

```mermaid
flowchart TB
  subgraph core["src/lib/config: pure core, no imports outside this folder"]
    schema["schema.ts<br/>Config_Schema, format rules"]
    validator["validator.ts<br/>Config_Validator"]
    redact["redact.ts<br/>secret-substring scrubber"]
    errors["errors.ts<br/>ConfigurationError"]
    report["startup-report.ts<br/>startup decision and messages"]
  end
  accessor["config/accessor.ts<br/>Config_Accessor and Runtime_Mode<br/>server-only, sole process.env reader"]
  guard["config/startup-guard.ts<br/>runStartupGuard"]
  instr["src/instrumentation.ts<br/>register()"]
  signing["security/signing.ts<br/>Signing_Module"]
  session["portal/session.ts"]
  repo["repository.ts"]
  supa["supabaseClient.ts"]
  subgraph http["src/lib/http"]
    ctx["request-context.ts<br/>Request_ID_Service"]
    codes["error-codes.ts<br/>Error_Code_Catalog"]
    envl["envelope.ts<br/>Error_Envelope builders"]
    wrap["route.ts<br/>withApiRoute"]
    logger["log.ts<br/>Error_Log_Entry"]
    body["json.ts, request-guards.ts<br/>body readers"]
  end
  routes["src/app/api/**/route.ts<br/>30 files, 37 Route_Handlers"]
  harness["src/test/harness<br/>--import preload"]
  tests["Test_Files *.test.ts"]
  scripts["scripts/*.mjs<br/>run-tests, verify, check-production-start"]
  ci[".github/workflows/ci.yml"]

  validator --> schema
  validator --> redact
  errors --> redact
  report --> validator
  accessor --> validator
  accessor --> errors
  guard --> accessor
  guard --> report
  instr -.->|dynamic import, Node.js runtime only| guard
  signing --> accessor
  session --> signing
  session --> accessor
  repo --> accessor
  supa --> accessor
  wrap --> ctx
  wrap --> envl
  wrap --> logger
  wrap --> accessor
  envl --> codes
  envl --> ctx
  logger --> ctx
  logger --> accessor
  logger --> redact
  body --> envl
  routes --> wrap
  routes --> body
  routes --> envl
  tests --> harness
  harness -.->|Test marker, module resolution| accessor
  scripts --> schema
  scripts -.->|expected startup messages| report
  ci -.->|npm run| scripts
```

Routes keep their existing imports of `repository.ts`, `signing.ts`, `session.ts`, and the other `src/lib` modules; the diagram shows only the edges this feature adds or changes.

### Request flow through the route wrapper

```mermaid
sequenceDiagram
  participant N as Next.js or a Route_Test
  participant W as withApiRoute (route.ts)
  participant Q as Request_ID_Service
  participant H as Route handler
  participant E as envelope.ts
  participant L as log.ts
  N->>W: request and route params
  W->>Q: requestIdFrom(request.headers)
  Q-->>W: reused inbound ID or new UUID v4
  W->>H: call handler inside the request context
  alt handler returns a Response
    H-->>W: Response
    opt JSON_API_Route and status 400 to 599
      W->>E: normalize the body to an Error_Envelope
    end
  else handler throws or rejects (Unexpected_Error)
    H--xW: thrown value
    alt Runtime_Mode is Production_Build
      W--xN: rethrow the same value (R8.6)
    else any other Runtime_Mode
      W->>E: 500 internal_error envelope, or plain-text 500 for the files route
    end
  end
  W->>W: set the x-request-id header
  opt status 400 to 599
    W->>L: write one Error_Log_Entry, ignoring logging failures (R9.6)
  end
  W-->>N: Response
```

C5 to C9 define each step.

### Production server start

```mermaid
flowchart TD
  A["npm start, or next start with any NODE_ENV"] --> B["startServer binds the port<br/>connections wait"]
  B --> C["router-server: loadConfig(PHASE_PRODUCTION_SERVER)<br/>loadEnvConfig copies Env_File values into process.env"]
  C --> D["render-server: await app.prepare()"]
  D --> E["NextNodeServer.prepareImpl:<br/>require .next/server/instrumentation.js, await register()"]
  E --> F{"NEXT_RUNTIME is nodejs?"}
  F -->|no| G["return"]
  F -->|yes| H["runStartupGuard()"]
  H --> I["beginServerStart():<br/>snapshot process.env once, pin Production_Server"]
  I --> J["evaluateStartup(snapshot, Production_Server)<br/>runs validateConfig"]
  J --> K{"any Configuration_Problem,<br/>or the validator threw?"}
  K -->|yes| L["write one report to stderr<br/>wait for the flush, at most 2 s<br/>process.exit(1)"]
  K -->|no| M["stdout: one status line<br/>stderr: one in-memory warning"]
  M --> O["register() resolves, prepare() completes,<br/>requests are served"]
```

`next dev` follows the same path through `runInstrumentationHookIfAvailable()`, with Runtime_Mode Development: the guard writes warnings and the start continues (C3). `next build` compiles `src/instrumentation.ts` and never calls `register()`.

### CI and local verification

```mermaid
flowchart LR
  subgraph cirun["CI_Pipeline run: pull request or push to main"]
    direction LR
    c1["checkout<br/>pinned SHA"] --> c2["setup-node, pinned SHA<br/>node-version-file: .nvmrc"]
    c2 --> s1["install<br/>npm ci"] --> s2["lint<br/>npm run lint"] --> s3["type-check<br/>npm run typecheck"] --> s4["test<br/>npm test"] --> s5["build<br/>npm run build"] --> s6["production start check<br/>npm run check:production-start"]
  end
  s6 --> st["one CI_Status_Check<br/>passes only when every stage exits 0"]
  subgraph local["Developer machine: npm run verify (scripts/verify.mjs)"]
    direction LR
    v1["npm run lint"] --> v2["npm run typecheck"] --> v3["npm test"] --> v4["npm run build"] --> v5["npm run check:production-start"]
  end
```

A failed stage stops the run (R12.5, R13.7). `verify` does not run `npm ci` (R13.7). Because `next build` rewrites `.next`, `verify` should not run while `next dev` serves from the same folder; the last section of this document records that risk.

### New and changed files

| Path | Change | Responsibility | Requirements | Component |
|---|---|---|---|---|
| `.nvmrc` | new | Version_File: `24.22.2` and one LF | R1.2, R1.4, R1.8 | C1 |
| `.npmrc` | new | `engine-strict=true` | R1.3, R1.6, R1.7 | C1 |
| `package.json` | changed | `engines` ranges; the Npm_Scripts of C12 | R1.1, R13 | C1, C12 |
| `package-lock.json` | changed | The root entry `packages[""]` gets the same `engines`; no package changes | R1.1 | C1 |
| `next.config.js` | changed | `experimental.instrumentationHook: true` | R3.1, R3.2 | C3 |
| `tsconfig.typecheck.json` | new | Scope of `typecheck`: the options of `tsconfig.json`, without the files under `.next` | R13.2 | C12 |
| `.env.example` | changed | Text rendered from the Config_Schema; the `CONTEXT7_API_KEY` entry moves to the README | R2.18, R2.19, R2.22, R3.8 | C2 |
| `.gitignore` | changed | Ignores every Env_File (`.env`, `.env.*`) and keeps `.env.example` | R12.19, D9 | C12 |
| `README.md` | changed | Sections for the toolchain, configuration, API error codes, CI and branch protection, scripts, and the test seed | R1.5, R2.20, R7.14, R12.17, R13, R15.7 | C1, C2, C6, C11, C12, C14 |
| `.github/workflows/ci.yml` | new | CI_Pipeline | R1.4, R12 | C11 |
| `src/instrumentation.ts` | new | `register()` runs the Startup_Guard in the Node.js runtime | R3.1, R3.2, R3.17 | C3 |
| `src/lib/config/schema.ts` | new | Config_Schema, format rules, `APP_SECRET_COMMAND`, `renderEnvExample()`; imports nothing | R2.1 to R2.6, R2.12, R2.14, R2.15, R2.18, R2.22, R3.8 | C2 |
| `src/lib/config/validator.ts` | new | Config_Validator: `validateConfig`, `resolveConfig` | R2.7 to R2.17, R2.21, R3.3 to R3.5, R3.12, R3.16 | C2 |
| `src/lib/config/redact.ts` | new | Secret-substring matching and `keepSecretsOut`; the mask is shared with the log redactor | R3.16, R4.10, R5.9, R8.5, R9.5 | C2, C8 |
| `src/lib/config/errors.ts` | new | `ConfigurationError`, `isConfigurationError` | R4.4, R4.10, R4.11, R5.2, R5.9 | C2 |
| `src/lib/config/accessor.ts` | new | Config_Accessor: snapshot, Runtime_Mode, `getConfig`, `secretValues`, `withTestConfig` | R4.1 to R4.11, R5.1 | C2 |
| `src/lib/config/startup-report.ts` | new | Pure startup decision and the message texts | R3.3 to R3.19 | C3 |
| `src/lib/config/startup-guard.ts` | new | `runStartupGuard()`: writes, flushes, exits | R3.1, R3.2, R3.6, R3.13, R3.18, R3.19 | C3 |
| `src/lib/security/signing.ts` | changed | Key from the Config_Accessor; fails closed in production | R5.1 to R5.9 | C4 |
| `src/lib/security/password.ts` | changed | `verifyPassword` returns false for scrypt costs above 32,768 before scrypt runs (Behavior change 6) | R18.4 | C15 |
| `src/lib/portal/session.ts` | changed | The cookie `secure` flag follows Runtime_Mode | R20.2 | C2 |
| `src/lib/supabaseClient.ts` | changed | Reads through the Config_Accessor, creates the client lazily | R4.1 | C2 |
| `src/lib/repository.ts` | changed | 0 ms simulated delay in a Test process | D10, R13.12 | C2, C14 |
| `src/lib/http/request-context.ts` | new | Request_ID_Service | R6 | C5 |
| `src/lib/http/error-codes.ts` | new | Error_Code_Catalog; imports nothing | R7.4, R7.5, R7.14 | C6 |
| `src/lib/http/envelope.ts` | new | Error_Envelope builders and normalization of handler responses | R7, R10 | C6 |
| `src/lib/http/route.ts` | new | `withApiRoute` wrapper | R6.5 to R6.9, R8, R9.2, R9.6 | C7 |
| `src/lib/http/log.ts` | new | Error_Log_Entry writer and redaction | R8.4, R8.5, R9 | C8 |
| `src/lib/http/json.ts` | changed | JSON object reader; the helpers return envelopes | R7.7, R7.8, R11.1 to R11.3, R11.5 | C9 |
| `src/lib/http/request-guards.ts` | changed | Multipart reading reports an Unreadable_Body | R11.4 | C9 |
| `src/lib/uploads/process.ts` | changed | `UploadRejected` declares `code` as a class field instead of a parameter property, so `node --test` can load the upload modules | R15.1 | C9 |
| `src/app/api/**/route.ts` (30 files) | changed | Wrapped handlers, codes, body readers | R6 to R11 | C10 |
| `scripts/run-tests.mjs` | new | Runs the Test_Scripts | R13.4 to R13.6, R13.8 to R13.10, R13.14 | C12 |
| `scripts/verify.mjs` | new | `verify` | R13.7 | C12 |
| `scripts/lib/child-env.mjs` | new | Child-process environment without Config_Schema values or `NODE_ENV`, with Env_File values hidden (D9) | R13.14, R14.9 | C12, C13 |
| `scripts/check-production-start.mjs` | new | Production_Start_Check | R14 | C13 |
| `scripts/lib/test-files.mjs` | new | Test_File discovery, category lines, the five Existing_Tests, glob escaping | R13.4 to R13.6, R13.8, R13.10 | C12 |
| `scripts/lib/test-reporter.mjs` | new | `node --test` reporter that writes per-file test counts | R13.9 | C12 |
| `scripts/lib/processes.mjs` | new | npm and Next.js CLI paths, process trees, free ports | R13.7, R14.8, R14.10 | C12, C13 |
| `scripts/lib/start-cases.mjs` | new | Pure Start_Case table, generated values, expectations, report text | R14.1 to R14.7, R14.11 | C13 |
| `src/test/harness/setup.ts` | new | `--import` preload: module resolution, Test marker, environment normalization, fixed clock, seeded random values, state reset | R15, R4.7 | C14 |
| `src/test/harness/resolve.ts` | new | Resolution of `@/`, extensionless paths, `server-only`, and `next/*` subpaths; also loadable alone | R15.1 | C14 |
| `src/test/**`, `src/**/__tests__/*.test.ts` | new | Test_Files and test helpers | R15 to R22, and the test rows of each component | C14, C15 |

The five files of the Existing_Tests stay unchanged (R15.9). The Existing_UI_Consumers stay unchanged (R10.8).

## Components and Interfaces

Each component lists its responsibility, files, interface, behavior, the mechanism behind each criterion, and its tests.

### C1. Toolchain pinning (Requirement 1)

**Responsibility.** Declare one Supported_Toolchain (Node.js 24.x, npm 11.x), pin CI to one exact Node.js release, and make npm refuse to install on any other version.

**Files.**

| File | Content |
|---|---|
| `package.json` | `"engines": { "node": "^24.0.0", "npm": "^11.0.0" }` |
| `package-lock.json` | The same `engines` object in `packages[""]`, so that the next `npm install` does not rewrite the root entry |
| `.npmrc` | One line: `engine-strict=true` |
| `.nvmrc` | `24.22.2` followed by one LF, ASCII, no byte order mark. Written by the editor or by `node -e "require('fs').writeFileSync('.nvmrc', '24.22.2\n')"`; Windows PowerShell 5.1 `>` would write UTF-16 with a byte order mark. `.gitattributes` already sets `* text=auto eol=lf`, so checkouts keep the LF |
| `.github/workflows/ci.yml` | `actions/setup-node`, pinned by SHA, with `node-version-file: .nvmrc`; no step installs another npm (C11) |
| `README.md` | "Toolchain" section: Node.js 24.x and npm 11.x, `.nvmrc` with 24.22.2, the `EBADENGINE` stop on other versions, how to switch versions with nvm, nvm-windows, fnm, or Volta |

**Interface.** Configuration only. Canonical ranges (semver `validRange`): `>=24.0.0 <25.0.0-0` for Node.js and `>=11.0.0 <12.0.0-0` for npm.

**Behavior.**

| Situation | Result |
|---|---|
| `npm ci` or `npm install` on Node.js 24.x with npm 11.x | Installs. Every Lockfile package with `engines` accepts the toolchain |
| Node.js outside 24.x, or npm outside 11.x (npm 10.0.0 or later, PowerShell 5.1 or a Linux shell) | npm stops with exit code 1 and `EBADENGINE`, writes `Required: {"node":"^24.0.0","npm":"^11.0.0"}` and `Actual: {"node":"v…","npm":"…"}` to standard error, and changes nothing |
| CI run | `actions/setup-node` installs Node.js 24.22.2 with its bundled npm 11.19.1 |
| Developer machine today (Node.js 24.19.0, npm 11.17.0) | Inside the Supported_Toolchain, so installs keep working. The README recommends 24.22.2, because 24.22.1 was a security release |

Assumption: prerelease builds such as npm `11.0.0-pre.1` sort below `11.0.0`, fall outside the ranges, and count as unsupported. The ranges admit 24.0.0 to 24.22.0, which lack the 24.22.1 security fixes; R1.1 asks for all of 24.x, so the range stays `^24.0.0` and the question goes to the last section of this document.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R1.1 | `^24.0.0` and `^11.0.0` cover exactly the 24.x and 11.x releases |
| R1.2 | `.nvmrc` holds `24.22.2`, a published 24.x release that bundles npm 11.19.1, in the byte form above |
| R1.3 | `engine-strict=true`: npm's Engine_Check raises `EBADENGINE` before it writes `node_modules`, the Package_Manifest, or the Lockfile (verified for `npm ci` and `npm install`; `engine-check.test.ts` repeats it) |
| R1.4 | setup-node reads `.nvmrc` on every run and keeps the bundled npm (C11) |
| R1.5 | README "Toolchain" section |
| R1.6 | npm's `EBADENGINE` output on standard error lists both required ranges (`Required:`) and both versions in use (`Actual:`) |
| R1.7 | The 296 Lockfile packages with `engines` accept the toolchain (verified); `toolchain.test.ts` keeps checking it |
| R1.8 | `toolchain.test.ts` fails for a missing or malformed `.nvmrc`, a version outside 24.x, or `engines` ranges with another canonical form |

**Tests.** The full test layout is in C15.

| Test_File | Category | Checks |
|---|---|---|
| `src/test/repo/toolchain.test.ts` | unit | R1.1 and R1.8: `validRange(engines.node) === '>=24.0.0 <25.0.0-0'` and `validRange(engines.npm) === '>=11.0.0 <12.0.0-0'`, using `next/dist/compiled/semver` (installed with `next`; `validRange` and `subset` verified). R1.2 and R1.8: `.nvmrc` bytes are ASCII, without a byte order mark, and match `^24\.(0\|[1-9]\d*)\.(0\|[1-9]\d*)(\r\n\|\n\|\r)?$`. `.npmrc` contains `engine-strict=true`. R1.7: for each `packages[*].engines`, `subset('>=24.0.0 <25.0.0-0', node)` and `subset('>=11.0.0 <12.0.0-0', npm)` |
| `src/test/repo/engine-check.test.ts` | unit | R1.3 and R1.6 in a temporary folder with the repository's `.npmrc` and deliberately unsatisfiable ranges, because npm cannot be told to check another Node.js version. Cases: `npm install --offline` with a bad node range; `npm install --offline ./dep` (a local folder dependency) with a bad npm range, after which `package.json` is byte-identical and no Lockfile or `node_modules` exists; `npm ci --offline` with a minimal Lockfile, after which a sentinel file in `node_modules` still exists. Each case: non-zero exit code, and standard error contains `EBADENGINE`, `Required:`, and `Actual:`. npm is started as `process.execPath` with the `npm-cli.js` path from `npm_execpath` or from the Node.js installation, without a shell |
| `src/test/repo/readme.test.ts` | unit | R1.5: the README names Node.js 24.x, npm 11.x, `.nvmrc`, and the `EBADENGINE` stop. Later components add their README checks to this file |

### C2. Configuration schema, validator, and accessor (Requirements 2 and 4)

**Responsibility.** One definition of the six Config_Schema variables, a pure Config_Validator, and one server-only Config_Accessor through which all code reads configuration values and the Runtime_Mode.

**Files.**

| File | Role | Imports |
|---|---|---|
| `src/lib/config/schema.ts` | Config_Schema, format checks, Legacy_JWT_Key reader, `APP_SECRET_COMMAND`, `renderEnvExample()` | nothing |
| `src/lib/config/validator.ts` | `validateConfig`, `resolveConfig` | `./schema.ts`, `./redact.ts` |
| `src/lib/config/redact.ts` | Secret-substring mask and `keepSecretsOut` | nothing |
| `src/lib/config/errors.ts` | `ConfigurationError` | `./redact.ts`, types from `./validator.ts` |
| `src/lib/config/accessor.ts` | Config_Accessor | `server-only`, `node:async_hooks`, the files above |
| `.env.example` | Rendered from the Config_Schema | none |
| `src/lib/security/signing.ts`, `src/lib/supabaseClient.ts`, `src/lib/portal/session.ts`, `src/lib/repository.ts` | Callers moved to the Config_Accessor (table below) | the accessor |

Module rules:

- The pure files import each other with explicit `.ts` extensions (allowed by `allowImportingTsExtensions` in `tsconfig.json`), so `node`, `node --test`, and webpack load them without the harness.
- `accessor.ts` is the only file under `src/`, apart from the Test_Suite files, that reads Config_Schema variables or uses `process.env` as a whole (R4.1).
- No module reads configuration at module top level. Reads happen inside functions, so the module imports of the Production_Build's page-data collection never read or sign anything.

Callers moved to the Config_Accessor:

| File | Today | After this feature |
|---|---|---|
| `src/lib/security/signing.ts` | `process.env.APP_SECRET`, accepted at 32 or more characters | `getConfig('APP_SECRET')` on every call (C4) |
| `src/lib/supabaseClient.ts` | Literal `process.env.NEXT_PUBLIC_SUPABASE_URL` and `..._ANON_KEY` at module load, which Next.js inlines at build time | `getSupabaseClient(): SupabaseClient \| null` and `isSupabaseConfigured(): boolean` read `getConfig` lazily, with the same condition as today (URL and anon key set). The module stays imported nowhere until Task 5 |
| `src/lib/portal/session.ts` | `secure: process.env.NODE_ENV === 'production'`, a build-time constant in bundles | `secure: runtimeMode() === 'Production_Server'` in `setPortalCookie` and `clearPortalCookie` (R20.2) |
| `src/lib/repository.ts` | `delay(value, ms = 120)` | `ms = isTestProcess() ? 0 : 120` (D10); the explicit `0` of `recordPortalLogin` stays |

**Config_Schema (R2.1).**

| Variable | Required | Format rule | Default | Env_Example_Placeholder | Secret_Variable | Browser_Exposed_Variable |
|---|---|---|---|---|---|---|
| `APP_SECRET` | Production_Server, Demo_Mode on or off | R2.2 | none | none | yes | no |
| `NEXT_PUBLIC_SUPABASE_URL` | Production_Server, Demo_Mode off | R2.3, R2.4 | none | `https://your-project.supabase.co` | no | yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production_Server, Demo_Mode off | R2.5 | none | `your-anon-key` | yes | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Production_Server, Demo_Mode off | R2.6 | none | `your-service-role-key` | yes | no |
| `NEXT_PUBLIC_DATA_SOURCE` | never | exactly `mock` (R2.10, R2.11) | `mock` | none | no | yes |
| `ECOURIER_DEMO_MODE` | never | exactly `true` or `false` (R2.13) | `false` | none | no | no |

**Format checks.** A value that is not accepted gets a `format` problem, unless the row says otherwise.

| Variable | Accepted values | Criterion |
|---|---|---|
| `APP_SECRET` | 32 to 4,096 characters, each from U+0020 to U+007E, with neither the first nor the last a space | R2.2 |
| `NEXT_PUBLIC_SUPABASE_URL` | `^https://H(:P)?/?$`, where H is labels of `[A-Za-z0-9-]{1,63}` joined by `.` with at most 253 characters in total, and P is `[1-9][0-9]{0,4}` with a value of at most 65535. In Development and Test, also `^http://(localhost\|127\.0\.0\.1)(:P)?/?$` | R2.3, R2.4 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | At most 4,096 characters, and either `^sb_publishable_[\x21-\x7E]+$` or a Legacy_JWT_Key whose payload `role` is `anon` | R2.5 |
| `SUPABASE_SERVICE_ROLE_KEY` | At most 4,096 characters, and either `^sb_secret_[\x21-\x7E]+$` or a Legacy_JWT_Key whose payload `role` is `service_role` | R2.6 |
| `NEXT_PUBLIC_DATA_SOURCE` | Exactly `mock`. Exactly `supabase` gets a `data_source_unavailable` problem instead of `format` | R2.10, R2.11 |
| `ECOURIER_DEMO_MODE` | Exactly `true` or exactly `false` | R2.13 |

`readLegacyJwt(value)` returns `not_jwt` unless the value matches `^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$`. It decodes the middle segment with `Buffer.from(segment, 'base64url')`, then `new TextDecoder('utf-8', { fatal: true })`, then `JSON.parse`, inside `try`; anything that is not a plain JSON object gives `undecodable` (R2.21). It never throws. An anon key or service-role key in JWT form whose `role` does not match gets `format`.

**Problem catalog.** Messages hold variable names and fixed text, never a value.

| `rule` | Raised when | `message` (the failed rule) | `fix` (the action) |
|---|---|---|---|
| `required` | `APP_SECRET` unset in Production_Server (R3.3); a Supabase_Variable unset in Production_Server while Demo_Mode is off (R3.4) | `is required to start the production server`; Supabase_Variables add `while ECOURIER_DEMO_MODE is not true` | Set the variable as its format rule says. For `APP_SECRET` the fix includes `APP_SECRET_COMMAND` (R3.8) |
| `placeholder` | A Production_Variable equals its Env_Example_Placeholder (R2.15) | `holds the placeholder value from .env.example` | Replace it with the real value, or remove the variable |
| `format` | A set value outside its format rule (R2.2 to R2.6, R2.11, R2.13) | `does not match its format rule: <formatRule>` | Set a value that matches the rule. For `APP_SECRET` the fix includes `APP_SECRET_COMMAND` (R3.8) |
| `undecodable` | Three base64url segments whose payload is not a JSON object, or a check that failed unexpectedly (R2.21) | `looks like a legacy JWT key, but its payload could not be decoded or checked` | Copy the key again from the Supabase project settings |
| `data_source_unavailable` | `NEXT_PUBLIC_DATA_SOURCE` is exactly `supabase` (R2.10) | `is supabase, but Supabase persistence is not available yet; the value must be mock` | Set `NEXT_PUBLIC_DATA_SOURCE=mock`, or remove it |
| `secret_in_browser_variable` | A `NEXT_PUBLIC_*` value starts with `sb_secret_`, is a Legacy_JWT_Key with `role` `service_role`, or equals a set `APP_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` (R2.7) | `holds a secret, and NEXT_PUBLIC_ variables are copied into browser code` | Remove the value from that variable. If a production build ran with it, rotate the secret |
| `secret_named_browser_variable` | A set `NEXT_PUBLIC_*` name matches `/SECRET\|SERVICE_ROLE/i` (R2.8) | `is a NEXT_PUBLIC_ variable, and NEXT_PUBLIC_ variables cannot hold secrets` | Remove the variable; keep secrets in variables without the `NEXT_PUBLIC_` prefix |

**Validation order (R2.17).**

1. Demo_Mode is on exactly when the raw `ECOURIER_DEMO_MODE` is `true` (R2.12).
2. For each variable in `CONFIG_VARIABLES` order: an unset value (R2.14) gets `required` when the variable is required for the Runtime_Mode and Demo_Mode, and nothing otherwise; a placeholder gets `placeholder` and no `required` (R2.15); any other value gets at most one of `format`, `undecodable`, and `data_source_unavailable`, in every Runtime_Mode (R2.16).
3. For each set `NEXT_PUBLIC_*` name of the snapshot in ascending UTF-16 code-unit order, schema names included: `secret_in_browser_variable`, then `secret_named_browser_variable`.
4. Severity is `error` in Production_Server and `warning` otherwise (R3.5).
5. Every string of every problem passes `keepSecretsOut` with the raw values of the set Secret_Variables, placeholders included (R3.16).

Each variable's checks run in `try`; an unexpected exception becomes an `undecodable` problem for that variable, and validation continues. The validator reads no file and makes no network request, so the result depends only on its two arguments (R2.17).

**Public interface.**

```ts
// src/lib/config/schema.ts (imports nothing)
export type RuntimeMode = 'Development' | 'Test' | 'Production_Build' | 'Production_Server';
export const CONFIG_VARIABLES = [
  'APP_SECRET',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'NEXT_PUBLIC_DATA_SOURCE',
  'ECOURIER_DEMO_MODE',
] as const;
export type ConfigVariable = (typeof CONFIG_VARIABLES)[number];
export interface RequiredWhen {
  readonly mode: 'Production_Server';
  readonly demoMode: 'on_or_off' | 'off';
}
export interface VariableSpec {
  readonly name: ConfigVariable;
  readonly purpose: string;                 // first comment line in .env.example
  readonly requiredWhen: RequiredWhen | null;
  readonly formatRule: string;              // used in problems and in .env.example
  readonly defaultValue: string | null;     // 'mock', 'false', or null
  readonly placeholder: string | null;      // Env_Example_Placeholder
  readonly secret: boolean;                 // Secret_Variable
  readonly browserExposed: boolean;         // name starts with NEXT_PUBLIC_
}
export const CONFIG_SCHEMA: { readonly [K in ConfigVariable]: VariableSpec };
export const SECRET_VARIABLES: readonly ConfigVariable[];
export const SUPABASE_VARIABLES: readonly ConfigVariable[];
export const PRODUCTION_VARIABLES: readonly ConfigVariable[];
/** node -e "console.log(require('crypto').randomBytes(32).toString('base64'))": 44 base64 characters. */
export const APP_SECRET_COMMAND: string;
export interface ConfigValues {
  readonly APP_SECRET: string | undefined;
  readonly NEXT_PUBLIC_SUPABASE_URL: string | undefined;
  readonly NEXT_PUBLIC_SUPABASE_ANON_KEY: string | undefined;
  readonly SUPABASE_SERVICE_ROLE_KEY: string | undefined;
  readonly NEXT_PUBLIC_DATA_SOURCE: 'mock';
  readonly ECOURIER_DEMO_MODE: boolean;
}
export type FormatVerdict = 'ok' | 'format' | 'undecodable' | 'data_source_unavailable';
export type LegacyJwt = 'not_jwt' | 'undecodable' | { readonly role: unknown };
export function isUnsetValue(value: string | undefined): boolean;   // undefined, or only space, tab, CR, LF (R2.14)
export function checkFormat(name: ConfigVariable, value: string, mode: RuntimeMode): FormatVerdict;
export function readLegacyJwt(value: string): LegacyJwt;            // never throws
export function renderEnvExample(): string;                         // the exact text of .env.example

// src/lib/config/validator.ts
export type EnvSnapshot = Readonly<Record<string, string | undefined>>;
export type ProblemRule =
  | 'required' | 'placeholder' | 'format' | 'undecodable' | 'data_source_unavailable'
  | 'secret_in_browser_variable' | 'secret_named_browser_variable';
export interface ConfigurationProblem {
  readonly variable: string;                 // a Config_Schema name, or any NEXT_PUBLIC_* name
  readonly rule: ProblemRule;
  readonly message: string;                  // the failed rule
  readonly fix: string;                      // the action that fixes it
  readonly severity: 'error' | 'warning';
}
export interface ResolvedConfig {
  readonly mode: RuntimeMode;
  readonly demoMode: boolean;
  readonly dataSource: 'mock';               // R2.9
  readonly values: ConfigValues;             // R4.2, R4.5
  readonly problems: readonly ConfigurationProblem[];
  readonly secrets: readonly string[];       // raw values of set Secret_Variables
}
export function validateConfig(env: EnvSnapshot, mode: RuntimeMode): ConfigurationProblem[];
export function resolveConfig(env: EnvSnapshot, mode: RuntimeMode): ResolvedConfig;

// src/lib/config/redact.ts (imports nothing)
export const SECRET_SUBSTRING_MIN = 8;
/** 1 for each UTF-16 code unit of `text` inside a substring of 8 or more code units that also occurs in a secret. */
export function secretSubstringMask(text: string, secrets: readonly string[]): Uint8Array;
export function containsSecretSubstring(text: string, secrets: readonly string[]): boolean;
export function keepSecretsOut(text: string, secrets: readonly string[]): string;

// src/lib/config/errors.ts
export type ConfigurationErrorRule = ProblemRule | 'test_only' | 'signing_unavailable';
export class ConfigurationError extends Error {
  readonly variable: string;                 // '*' for 'test_only'
  readonly rule: ConfigurationErrorRule;
  constructor(variable: string, rule: ConfigurationErrorRule, message: string, secrets: readonly string[]);
}
/** Checks `name === 'ConfigurationError'`, so it also works for an error created by another bundle. */
export function isConfigurationError(value: unknown): value is ConfigurationError;

// src/lib/config/accessor.ts (first statement: import 'server-only')
export type { ConfigValues, ConfigVariable, RuntimeMode } from './schema.ts';
export function runtimeMode(): RuntimeMode;          // the simulated mode inside withTestConfig
export function isTestProcess(): boolean;            // the harness marker only; ignores simulation (D10)
export function getConfig<K extends ConfigVariable>(name: K): ConfigValues[K];
export function secretValues(): readonly string[];   // for the log redactor (C8)
export function configurationError(variable: string, rule: ConfigurationErrorRule, message: string): ConfigurationError;
/** For the Startup_Guard only: the snapshot it validates and the mode to apply. */
export function beginServerStart(): { readonly mode: RuntimeMode; readonly env: EnvSnapshot };
export type TestConfigValues = Readonly<Record<string, string | undefined>>;
export function withTestConfig<T>(values: TestConfigValues, fn: () => T, options?: { readonly mode?: RuntimeMode }): T;
```

`ConfigurationError` sets `name` to `ConfigurationError`, passes its message, its `stack`, and each other string property through `keepSecretsOut` in the constructor, and is only created through `configurationError()` outside the pure core, which supplies `secretValues()`. In the edge case where a secret contains a variable name, scrubbing removes that name from the message: R4.10 and R5.9 take precedence over R4.4's naming.

**Runtime_Mode detection.**

```ts
const TEST_MARKER = Symbol.for('ecourier.test-harness.v1'); // set only by src/test/harness/setup.ts
const PHASE_KEY = 'NEXT_PHASE';                             // a variable key, so webpack cannot inline it

function detectedMode(state: ConfigState): RuntimeMode {
  if ((globalThis as Record<symbol, unknown>)[TEST_MARKER] === true) return 'Test';
  const runtime = process.env.NEXT_RUNTIME;                 // inlined in bundles: 'nodejs' or 'edge'
  if (runtime === 'nodejs' || runtime === 'edge') {
    if (process.env.NODE_ENV === 'development') return 'Development'; // inlined: 'development' only for next dev
    if (state.serverStarted) return 'Production_Server';
    return process.env[PHASE_KEY] === 'phase-production-build' ? 'Production_Build' : 'Production_Server';
  }
  return 'Production_Server';                               // unbundled without the harness: fail closed
}

export function runtimeMode(): RuntimeMode {
  return configState().overrides.getStore()?.mode ?? detectedMode(configState());
}
```

The marker is checked first, so a `NEXT_RUNTIME` or `NODE_ENV` value in the shell cannot move a Test process into another mode. `next build` never calls `register()`, so `beginServerStart()` runs only in a starting server and sets `serverStarted`. A stray `NEXT_PHASE` at `next start` therefore cannot turn a server into Production_Build. Contract with C14: before any application module loads, `setup.ts` sets the marker, removes every Config_Schema variable, every `NEXT_PUBLIC_*` variable, `NEXT_RUNTIME`, and `NEXT_PHASE` from `process.env`, and sets `NODE_ENV=test` (R15.10).

**Snapshot and caching (R4.3, R4.9, D8).**

```ts
interface ConfigState {                          // globalThis[Symbol.for('ecourier.config.v1')]
  snapshot: EnvSnapshot | undefined;             // taken once per process
  resolved: Map<RuntimeMode, ResolvedConfig>;    // resolveConfig(snapshot, mode), cached
  serverStarted: boolean;
  overrides: AsyncLocalStorage<TestOverride>;
}
interface TestOverride {
  readonly env: EnvSnapshot;
  readonly mode: RuntimeMode;
  resolved?: ResolvedConfig;
}

function takeSnapshot(): EnvSnapshot {
  const env: Record<string, string | undefined> = Object.create(null);
  for (const name of CONFIG_VARIABLES) env[name] = process.env[name];   // computed: never inlined
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('NEXT_PUBLIC_')) env[key] = process.env[key];   // for R2.7 and R2.8
  }
  return Object.freeze(env);
}

export function getConfig<K extends ConfigVariable>(name: K): ConfigValues[K] {
  const resolved = currentResolved();            // override scope, else the cached process resolution
  if (resolved.mode === 'Production_Server') {
    const problem = resolved.problems.find((p) => p.variable === name);
    if (problem) throw configurationError(name, problem.rule, `${name} ${problem.message}. ${problem.fix}`);
  }
  return resolved.values[name];
}
```

The state lives on `globalThis` under `Symbol.for`, so the instrumentation bundle, every route bundle, and every server-rendered page of one process share one snapshot, even when the bundler evaluates `accessor.ts` more than once. The snapshot is never refreshed: a changed `process.env` or a reloaded Env_File in `next dev` takes effect after a restart, and the README says so. In a Production_Server the first reader is the Startup_Guard (through `beginServerStart()`), so later reads use the values it validated. `values[name]` is the raw string when the variable is set and no problem names it; otherwise it is the default (`'mock'`, `false`) or `undefined`.

**Test overrides (R4.7, R4.11).**

```ts
export function withTestConfig<T>(values: TestConfigValues, fn: () => T, options: { readonly mode?: RuntimeMode } = {}): T {
  const state = configState();
  if (detectedMode(state) !== 'Test') {
    throw configurationError('*', 'test_only', 'only tests can supply configuration values; the Config_Accessor keeps using process.env');
  }
  const env: EnvSnapshot = Object.freeze(Object.assign(Object.create(null), values));
  return state.overrides.run({ env, mode: options.mode ?? 'Test' }, fn);
}
```

Variables that the test does not supply are unset. The scope covers everything that `fn` runs, awaited work included. A subtest created inside `fn` inherits the scope, because node:test runs each test function inside an `AsyncResource` created where the test is declared; `accessor.test.ts` checks this. Two tests that run concurrently each see only their own scope. Inside a scope, `runtimeMode()` returns the simulated mode, so tests can exercise Production_Server and Production_Build rules in-process. `isTestProcess()` ignores the scope.

**Behavior per Runtime_Mode.**

| Runtime_Mode | Detected when | Values come from | A problem names the requested variable | `withTestConfig` |
|---|---|---|---|---|
| Development | Bundled, inlined `NODE_ENV` is `development` | The snapshot, taken after Next.js loads the Env_Files | Default or `undefined` (R4.5) | ConfigurationError `test_only` (R4.11) |
| Production_Build | Bundled, not Development, `NEXT_PHASE` is `phase-production-build`, no server start | The snapshot of the build process or worker | Default or `undefined` (R4.5) | ConfigurationError `test_only` |
| Production_Server | Bundled, not Development, otherwise or after `beginServerStart()`; or unbundled without the marker | The snapshot that the Startup_Guard validated (R4.9) | ConfigurationError naming the variable and rule (R4.4) | ConfigurationError `test_only` |
| Test | Harness marker set | The scope's values, else the snapshot of the normalized environment | Default or `undefined`, unless the scope simulates Production_Server | Allowed |

**Secret scrubbing (R3.16, R4.10, R5.9).** `secretSubstringMask` builds, for each secret of 8 or more code units, the set of its 8-code-unit windows, and marks every window of `text` found in a set. The marked code units are exactly the union of all substrings of 8 or more code units that `text` shares with a secret, because each longer shared substring is covered by its 8-unit windows. `keepSecretsOut` replaces each maximal marked run with `*`, collapses `**` into `*`, and repeats until the mask is empty. No two `*` are adjacent, so every 8-unit window keeps at least four other code units, each round removes at least one of them, and the loop ends after at most `text.length` rounds. Messages never contain values, so in practice the text is returned unchanged after one pass. The log redactor of C8 uses the same mask with its own fixed marker in a single pass (R9.5).

**Env_Example (R2.18, R2.19, R2.22).** `.env.example` is the exact output of `renderEnvExample()`. Every Config_Schema variable gets a comment block with its purpose, format rule, default, when it is required, and whether it is a Secret_Variable; `APP_SECRET` also gets `APP_SECRET_COMMAND`. Values: `APP_SECRET=` empty, the Supabase_Variables with their Env_Example_Placeholders as today, `NEXT_PUBLIC_DATA_SOURCE=mock`, and `ECOURIER_DEMO_MODE=false`. Because R2.15 reports a placeholder in every Runtime_Mode, a `.env` copied unchanged from `.env.example` gives three placeholder warnings at each `next dev` start, and a demo Production_Server with those lines refuses to start; the README tells operators to delete the Supabase lines for a demo deployment. Excerpt:

```text
# APP_SECRET
#   Signs document links, tracking sessions, and courier portal sessions.
#   Format: 32 to 4,096 printable ASCII characters (U+0020 to U+007E), with no space as the first or last character.
#   Default: none. Required: production server (next start), with or without demo mode.
#   Secret: yes. Never printed in logs or messages.
#   Generate: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
APP_SECRET=
```

`CONTEXT7_API_KEY` is read by `.kiro/settings/mcp.json`, not by eCourier, so it is not a Config_Schema variable, and R2.19 forbids extra variables in `.env.example`. Its note moves to the README's developer-tools paragraph; values already in a developer's `.env` keep working. The last section of this document records this move for confirmation.

**Criterion → mechanism (Requirement 2).**

| Criterion | Mechanism |
|---|---|
| R2.1 | `CONFIG_SCHEMA`: `requiredWhen`, `formatRule`, `defaultValue`, `placeholder`, `secret` per variable |
| R2.2 | `checkFormat('APP_SECRET')`: length, U+0020 to U+007E, no space at either end |
| R2.3 | `checkFormat('NEXT_PUBLIC_SUPABASE_URL')`: anchored pattern, host length 253 or less, port 1 to 65535 without leading zeros; user name, password, longer path, query, fragment, and whitespace cannot match |
| R2.4 | The `http://` pattern for `localhost` and `127.0.0.1` applies only when the mode argument is Development or Test |
| R2.5 | `checkFormat('NEXT_PUBLIC_SUPABASE_ANON_KEY')`: length 4,096 or less; `sb_publishable_` pattern or `readLegacyJwt(...).role === 'anon'` |
| R2.6 | `checkFormat('SUPABASE_SERVICE_ROLE_KEY')`: the same with `sb_secret_` and `service_role` |
| R2.7 | Pass over every set `NEXT_PUBLIC_*` name: `secret_in_browser_variable` with the fix "remove, and rotate if a build ran with it" |
| R2.8 | Same pass: `/SECRET\|SERVICE_ROLE/i` on the name gives `secret_named_browser_variable` |
| R2.9 | `ResolvedConfig.dataSource` and `ConfigValues.NEXT_PUBLIC_DATA_SOURCE` have the type `'mock'` and are always `'mock'` |
| R2.10 | Exactly `supabase` gives `data_source_unavailable` |
| R2.11 | Any other set value gives `format`, whose rule names `mock` as the only allowed value |
| R2.12 | Demo_Mode is the comparison of the raw value with `'true'` |
| R2.13 | Any set value other than `true` or `false` gives `format`, whose rule names both |
| R2.14 | `isUnsetValue`: `undefined` or `/^[ \t\r\n]*$/` |
| R2.15 | Placeholder check before the `required` and format checks; it gives `placeholder` and the value counts as unset |
| R2.16 | Format checks run for every set variable in every mode; only `required` and the R2.4 allowance depend on the mode |
| R2.17 | Fixed order (above); a pure function of the snapshot and the mode; no file or network access |
| R2.18 | `renderEnvExample()` writes one comment block per variable from its `VariableSpec` |
| R2.19 | `env-example.test.ts` (Tests below) |
| R2.20 | README "Configuration" section: required variables per Runtime_Mode, the effect of Demo_Mode, and that browser code keeps the `NEXT_PUBLIC_` values of the Production_Build until the next build |
| R2.21 | `readLegacyJwt` never throws; per-variable `try` turns any unexpected exception into a problem; validation continues |
| R2.22 | `renderEnvExample()` values: empty `APP_SECRET`, placeholders for the Supabase_Variables, defaults for the other two |

**Criterion → mechanism (Requirement 4).**

| Criterion | Mechanism |
|---|---|
| R4.1 | Only `accessor.ts` reads Config_Schema variables or uses `process.env` as a whole; the four callers above move to `getConfig` and `runtimeMode` |
| R4.2 | `getConfig` returns `resolved.values[name]`: the raw string, the default, or `undefined` (never `''`); `ECOURIER_DEMO_MODE` as a boolean |
| R4.3 | One snapshot and one resolution per process on `globalThis`; a repeated error is rebuilt from the same cached problem, so the message is the same |
| R4.4 | In Production_Server, a problem on the requested variable throws a ConfigurationError naming the variable and the rule |
| R4.5 | In the other modes the default or `undefined` is returned |
| R4.6 | `import 'server-only'` as the first statement: in client layers Next.js 14.2.5 replaces it with `next-invalid-import-error-loader`, so `next build` fails with an import trace that names the `'use client'` module. Type-only imports are erased before bundling and do not count. `client-boundary.test.ts` gives the same answer without a build |
| R4.7 | `withTestConfig` with AsyncLocalStorage; unsupplied variables are unset; the mode defaults to Test |
| R4.8 | `env-access.test.ts` (Tests below) |
| R4.9 | Computed `process.env[name]` reads, which the define plugin never replaces, and the snapshot that `beginServerStart()` hands to the Startup_Guard |
| R4.10 | `ConfigurationError` scrubs its message, `stack`, and other string properties with `keepSecretsOut` |
| R4.11 | `withTestConfig` checks the detected mode, not the simulated one, and throws `test_only` without opening a scope |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/config/__tests__/schema.test.ts` | security | R2.1 against the table above; R2.2 to R2.6 boundaries: 31, 32, 4,096, and 4,097 characters; U+001F and U+007F; a space at either end; hosts of 63 and 64 characters per label and 253 and 254 in total; ports 0, 1, 65535, 65536, and `01`; user info, path, query, fragment; `http://` per mode; both key formats and wrong JWT roles; R2.12, R2.14, R2.15 |
| `src/lib/config/__tests__/validator.test.ts` | security | R2.7 to R2.11, R2.13, R2.16, R2.17, R2.21, R3.3 to R3.5, R3.12 as examples, and Property_Tests: the same problems for any key order of the snapshot; no exception for any string of up to 4,096 characters in any variable; no problem string contains an 8-character substring of a set Secret_Variable, including secrets built from message text |
| `src/lib/config/__tests__/env-example.test.ts` | security | `.env.example`, with CRLF read as LF, equals `renderEnvExample()`; it lists exactly the Config_Schema variables; its values follow R2.22; no Secret_Variable value passes its format rule (R2.18, R2.19, R2.22); it contains `APP_SECRET_COMMAND`, and that command prints a valid `APP_SECRET` (R3.8) |
| `src/lib/config/__tests__/accessor.test.ts` | security | R4.2, R4.4, R4.5, R4.7 (scope ends with `fn`, subtests inherit it, concurrent tests stay separate, unsupplied variables are unset), R4.10 with adversarial secrets |
| `src/lib/config/__tests__/accessor-process.test.ts` | security | Child `node` processes loaded with `src/test/harness/resolve.ts` but without the Test marker. R4.3: a value read, `process.env` changed, and a second copy of the module loaded through a query string all give the first value. R4.9: an unbundled child without the marker counts as Production_Server and reads its own environment. R4.11: `withTestConfig` throws in children whose environment selects Development (`NEXT_RUNTIME=nodejs`, `NODE_ENV=development`), Production_Build (`NEXT_PHASE=phase-production-build`), and Production_Server |
| `src/lib/config/__tests__/env-access.test.ts` | security | R4.1 and R4.8: scans every `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, and `.cjs` file under `src/` except `accessor.ts` and the Test_Suite files (names ending in `.test.ts`, and files under `src/test/` or a `__tests__` folder), after blanking comments and string contents with line numbers kept. It reports `file:line` for: `process.env` not followed by `.identifier`; `process.env.<Config_Schema name>`; `process` not followed by `.` (alias, argument, destructuring source) or followed by `[`; an import or `require` of `process` or `node:process`. For `accessor.ts` it reports any literal `process.env.<Config_Schema name>`, which Next.js would inline (D8) |
| `src/lib/config/__tests__/client-boundary.test.ts` | security | R4.6: walks the value-import graph from every module whose first statement is `'use client'`, resolving `@/`, relative, and extensionless paths and skipping `import type`, `export type`, and imports whose specifiers are all `type`. It fails, naming the client module and the chain, when the walk reaches `accessor.ts` or a module that imports `server-only` |

R4.6 is finally checked by the CI build stage. The behavior of `next-invalid-import-error-loader` was read in the Next.js source, not run, because `next build` must not run in this workspace; one implementation task confirms it once in a scratch copy of the repository.

### C3. Startup_Guard (Requirement 3)

**Responsibility.** Validate the configuration once when a Development server or a Production_Server starts, before any response. Stop a misconfigured Production_Server with exit code 1 and one actionable message. Warn and continue in Development.

**Files.** `src/instrumentation.ts`, `src/lib/config/startup-report.ts` (pure: the decision and the message texts, importable by scripts), `src/lib/config/startup-guard.ts` (writes and exits), and `next.config.js` (`experimental: { instrumentationHook: true }`).

**Public interface.**

```ts
// src/instrumentation.ts
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;      // register() also runs for the edge runtime
  try {
    const { runStartupGuard } = await import('./lib/config/startup-guard');
    await runStartupGuard();
  } catch {
    if (process.env.NODE_ENV === 'development') {         // inlined: true only under next dev
      process.stderr.write('[eCourier] Warning: the startup configuration check could not run.\n');
      return;
    }
    // Next.js ignores an error whose code is MODULE_NOT_FOUND (for example a missing chunk) and would
    // start the server unguarded; a plain Error without that code makes it exit with code 1 instead.
    throw new Error('[eCourier] The startup configuration check could not run.');
  }
}

// src/lib/config/startup-report.ts (imports ./schema.ts, ./validator.ts, ./redact.ts only)
export type GuardMode = 'Development' | 'Production_Server';
export interface StartupOutcome {
  readonly action: 'continue' | 'stop';
  readonly stdout: readonly string[];      // whole lines, each ending in \n
  readonly stderr: readonly string[];      // one write each
}
export const REPORT_HEADER: string;
export const DEMO_HINT: string;
export const IN_MEMORY_WARNING: string;
export const RANDOM_KEY_WARNING: string;
export function statusLine(demoMode: boolean): string;
export function evaluateStartup(
  env: EnvSnapshot,
  mode: GuardMode,
  validate?: (env: EnvSnapshot, mode: RuntimeMode) => ConfigurationProblem[],   // injectable for R3.18 and R3.19 tests
): StartupOutcome;

// src/lib/config/startup-guard.ts
export interface GuardIO {
  writeStdout(text: string): void;
  writeStderr(text: string): Promise<void>;   // resolves when the write has been flushed
  exit(code: 1): void;
}
export async function runStartupGuard(io?: GuardIO): Promise<void>;   // default: process.stdout, process.stderr, process.exit
```

**`runStartupGuard` steps.**

1. `const { mode, env } = beginServerStart()`. The guard mode is Development when `mode` is Development and Production_Server otherwise, because `register()` never runs during a build.
2. If this snapshot object was already reported (a `WeakSet` on `globalThis[Symbol.for('ecourier.startup-guard.v1')]`), return. A server process has one snapshot, so the guard reports once per server start (R3.13); each test scope has its own snapshot.
3. `const outcome = evaluateStartup(env, guardMode)`. An exception from `evaluateStartup` itself is handled like an exception of the validator (R3.18, R3.19).
4. Write each `stdout` line, then each `stderr` entry.
5. When `outcome.action` is `stop`: wait for the report's flush, at most 2 seconds, then `io.exit(1)`. Until then `register()` has not resolved, so `app.prepare()` is pending and no request gets a response.

**Decision: the guard exits instead of throwing.**

| Option | Exit code (R3.6) | One message (R3.7) | No secret substrings (R3.16) | Chosen |
|---|---|---|---|---|
| Throw from `register()` | 1 today, through `startServer`'s `console.error(err)` and `process.exit(1)`, an internal Next.js path | Next.js adds `An error occurred while loading instrumentation hook: ` and prints the stack trace | The stack trace is printed by Next.js, after the scrubber | no |
| Write the report, wait for the flush, `process.exit(1)` | 1, set by eCourier | Exactly the report | Every line passes `keepSecretsOut` | yes |

If the guard module cannot be loaded or fails unexpectedly, `register()` writes a warning and returns under `next dev`, and otherwise throws a plain `Error` without a `code` property. `prepareImpl` ignores only errors with the code `MODULE_NOT_FOUND`, so Next.js rethrows this one and `startServer` exits with code 1: a Production_Server stays closed in that case too.

**`evaluateStartup` rules.**

| Mode | Problems | Outcome |
|---|---|---|
| Production_Server | One or more (all have severity error, R3.5) | `stop`. `stderr` holds one report: `REPORT_HEADER`; for each problem the variable, its `message`, and `Fix:` with its `fix`; then `DEMO_HINT` once when Demo_Mode is off and a Supabase_Variable has a `required` or `placeholder` problem (R3.9) |
| Production_Server | None | `continue`. `stdout`: `statusLine(demoMode)`. `stderr`: `IN_MEMORY_WARNING`, because the Data_Source is always `mock` before Task 5 (R3.10, R3.11) |
| Production_Server | The validator threw | `stop`. `stderr`: one message stating that the configuration could not be validated, with the error name only (R3.18) |
| Development | Any | `continue`. `stderr`: one warning per problem; plus `RANDOM_KEY_WARNING` when `APP_SECRET` is unset or has a `format` problem (R3.13, R3.14) |
| Development | The validator threw | `continue`. `stderr`: one warning stating that the configuration could not be validated (R3.19) |

Every string passes `keepSecretsOut` with the raw values of the set Secret_Variables of `env`, computed from `SECRET_VARIABLES` without the validator, so the scrub also works when the validator throws (R3.16). The `fix` of an `APP_SECRET` problem contains `APP_SECRET_COMMAND` (R3.8).

Message texts. C13 matches the status line and the warning.

```text
[eCourier] Configuration check failed. The production server will not start.
  - APP_SECRET: is required to start the production server.
    Fix: Set APP_SECRET to 32 to 4,096 printable ASCII characters with no space at either end. Generate one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  - NEXT_PUBLIC_SUPABASE_URL: is required to start the production server while ECOURIER_DEMO_MODE is not true.
    Fix: Set it to the project URL from the Supabase project settings, such as https://<project-ref>.supabase.co.
  - NEXT_PUBLIC_SUPABASE_ANON_KEY: ...
  - SUPABASE_SERVICE_ROLE_KEY: ...
  A demo deployment without Supabase can set ECOURIER_DEMO_MODE=true.

stdout: [eCourier] Configuration OK. Runtime mode: Production_Server. Data source: mock. Demo mode: off.
stderr: [eCourier] Warning: all data is held in memory and is lost when the process stops (data source: mock).
stderr (Development): [eCourier] Warning: APP_SECRET is not set or not valid, so a random signing key is in use. File links, tracking sessions, and portal sessions stop working when the server process restarts.
```

**Behavior per Runtime_Mode.**

| Runtime_Mode | Guard runs | Required variables | With problems | Without problems |
|---|---|---|---|---|
| Development (`next dev`) | Yes, once per server process (a restart is a new process) | None (R3.12) | Warnings, start continues | No output, apart from `RANDOM_KEY_WARNING` when `APP_SECRET` is unset |
| Production_Server (`npm start` or `next start`, any `NODE_ENV`) | Yes, once | `APP_SECRET`; the Supabase_Variables while Demo_Mode is off | One report, exit code 1 | One status line, one in-memory warning |
| Production_Build (`next build`) | No: Next.js does not call `register()` | None | No output; the build continues | No output |
| Test | Only when a test calls it | As the simulated mode | As the simulated mode | As the simulated mode |

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R3.1 | `register()` runs in `NextNodeServer.prepareImpl`, after `loadConfig(PHASE_PRODUCTION_SERVER)` has loaded the Env_Files and before `app.prepare()` resolves; `npm start` and a direct `next start` use the same path |
| R3.2 | `next dev` awaits `runInstrumentationHookIfAvailable()` in `prepareImpl`; a restart starts a new process, which validates again |
| R3.3 | `APP_SECRET.requiredWhen = { mode: 'Production_Server', demoMode: 'on_or_off' }` gives `required` |
| R3.4 | Supabase_Variables have `demoMode: 'off'` |
| R3.5 | The validator gives severity error in Production_Server |
| R3.6 | `stop` outcome: flush, then `process.exit(1)`, a few seconds after the process start; `prepare()` never completes, so no response is sent |
| R3.7 | One `stderr` write with header, one entry per problem (variable, failed rule, fix), and footer |
| R3.8 | The `fix` of `APP_SECRET`'s `required` and `format` problems contains `APP_SECRET_COMMAND`, the same constant that `renderEnvExample()` writes |
| R3.9 | `DEMO_HINT` once, when Demo_Mode is off and a Supabase_Variable is unset or a placeholder |
| R3.10 | `statusLine(demoMode)`: one line naming Production_Server, `mock`, and `on` or `off` |
| R3.11 | `IN_MEMORY_WARNING` once on success |
| R3.12 | `required` exists only for Production_Server |
| R3.13 | One warning per problem; the `WeakSet` limits output to one report per server process |
| R3.14 | `RANDOM_KEY_WARNING` when `APP_SECRET` is unset or has a `format` problem |
| R3.15 | `next build` never calls `register()`; the Config_Accessor never throws in Production_Build (R4.5); no page or route signs at build time, because every signing caller is an API route handler or a `force-dynamic` page; the CI build stage runs with no Config_Schema variable (R12.19), so a future build-time signing call fails CI (R5.2) |
| R3.16 | Messages never interpolate values; every string passes `keepSecretsOut` |
| R3.17 | The mode comes from the build-time `NODE_ENV` inlined into the production bundle and from the server-start pin, so `NODE_ENV=development next start` is still a Production_Server (Start_Case of R14.5) |
| R3.18 | The validator's exception, or an exception of `evaluateStartup`, gives a fixed message and `stop` |
| R3.19 | The same in Development gives a warning and `continue` |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/config/__tests__/startup-report.test.ts` | security | R3.3 to R3.14 and R3.16 to R3.19 on `evaluateStartup`, as examples and as Property_Tests: for any snapshot, a Production_Server outcome is `stop` exactly when `validateConfig` reports a problem; the report names every problem's variable and fix; the demo hint appears at most once; no output contains an 8-character substring of a set Secret_Variable |
| `src/lib/config/__tests__/startup-guard.test.ts` | security | With a fake `GuardIO`: `register()` returns without output when `NEXT_RUNTIME` is not `nodejs`; the guard reports once per snapshot (R3.13); a `stop` waits for the flush and then calls `exit(1)` exactly once (R3.6); Development continues (R3.19). The test sets `process.env.NEXT_RUNTIME = 'nodejs'` for the `register()` case; the Test marker keeps the accessor in Test |
| `scripts/check-production-start.mjs` (C13) | none (script) | R3.1, R3.6 to R3.11, and R3.17 on a real `next start` (R14) |
| CI build stage | none | R3.15 |

A real `next dev` start is not automated: R3.2, R3.13, and R3.14 are covered in-process through `register()` and `runStartupGuard`, plus one manual check documented in the README (`ECOURIER_DEMO_MODE=yes npm run dev` prints one warning).

### C4. Signing_Module (Requirement 5)

**Responsibility.** Sign and verify file links, Tracking_Session tokens, and Portal_Session tokens with HMAC-SHA256 keyed by `APP_SECRET`; fail closed in a Production_Build or Production_Server without a valid `APP_SECRET`; keep every format identical to today.

**Files.** `src/lib/security/signing.ts` (changed). Callers stay unchanged: `src/lib/documents-server.ts`, `src/lib/portal/session.ts`, `src/app/api/files/[fileId]/route.ts`, `src/app/api/track/route.ts`, and `src/app/api/track/documents/route.ts`.

**Public interface.** The exports stay as they are.

```ts
export const FILE_LINK_TTL_SECONDS = 15 * 60;
export function signedFileUrl(fileId: string, ttlSeconds?: number, now?: number): string;
export function verifyFileSignature(fileId: string, exp: string | null, sig: string | null, now?: number): boolean;
export const APPLICANT_SESSION_TTL_SECONDS = 2 * 60 * 60;
export function createApplicantToken(applicantId: string, now?: number): string;
export function verifyApplicantToken(token: string | null | undefined, now?: number): string | null;
export const PORTAL_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
export function createPortalToken(applicantId: string, passwordHash: string, now?: number): string;
export function portalTokenSubject(token: string | null | undefined): string | null;   // parses only; needs no key
export function verifyPortalToken(token: string | null | undefined, applicantId: string, passwordHash: string | null | undefined, now?: number): boolean;
```

**Key selection.**

```ts
const globalKey = globalThis as typeof globalThis & { __deliveryflowSigningKeyV1?: Buffer };

function signingKey(): Buffer {
  const secret = getConfig('APP_SECRET');   // Production_Server: throws a ConfigurationError when unset or invalid (R4.4)
  if (secret !== undefined) return Buffer.from(secret, 'utf8');
  const mode = runtimeMode();
  if (mode === 'Production_Build' || mode === 'Production_Server') {
    throw configurationError('APP_SECRET', 'signing_unavailable',
      'APP_SECRET is missing or invalid, so links and sessions cannot be signed or verified in a production build or server. Set APP_SECRET as .env.example describes.');
  }
  return (globalKey.__deliveryflowSigningKeyV1 ??= randomBytes(32));   // Development and Test only
}

function mac(key: Buffer, message: string): string {
  return createHmac('sha256', key).update(message, 'utf8').digest('base64url');
}
```

`const key = signingKey();` becomes the first statement of `signedFileUrl`, `verifyFileSignature`, `createApplicantToken`, `verifyApplicantToken`, `createPortalToken`, and `verifyPortalToken`, before any input check, so a production call without a valid key raises whatever the input (R5.2). `portalTokenSubject` neither creates nor verifies, so it stays key-free and never raises. The message inputs `file\u0000<fileId>\u0000<exp>`, `applicant\u0000<payload>`, and `portal\u0000<payload>\u0000<passwordHash>`, the base64url encoding, the token shape `<applicantId>.<exp>.<sig>`, the link shape `/api/files/<encoded fileId>?exp=<exp>&sig=<sig>`, the input patterns, the expiry comparison, and the length-checked `timingSafeEqual` stay byte for byte as they are.

**Behavior per Runtime_Mode.**

| Runtime_Mode | `APP_SECRET` valid (R2.2) | `APP_SECRET` unset or invalid |
|---|---|---|
| Development | Key is the `APP_SECRET` value | One random key per process on `globalThis`, shared by all module instances; the Startup_Guard warns (R3.14) |
| Test | Key is the value that the test supplies | One random key per process |
| Production_Build | Key is the `APP_SECRET` value | Every create and verify call raises a ConfigurationError naming `APP_SECRET` (`signing_unavailable`) |
| Production_Server, Demo_Mode on or off | Key is the `APP_SECRET` value | Every create and verify call raises a ConfigurationError naming `APP_SECRET` (from the accessor). The Startup_Guard already refuses to start such a server |

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R5.1 | `signingKey()` reads `getConfig('APP_SECRET')` on every call; nothing is cached across calls, so a test scope's value applies at once |
| R5.2 | First-statement key lookup; `getConfig` raises in Production_Server and the explicit throw covers Production_Build |
| R5.3 | `globalThis.__deliveryflowSigningKeyV1 ??= randomBytes(32)`, shared by route bundles, page bundles, and reloaded modules of one process |
| R5.4 | Unchanged message inputs, encodings, and shapes; `signing-reference.test.ts` holds outputs recorded from the current module before it changes |
| R5.5 | Unchanged verification: a value created with the key in use verifies until its Expiry_Time, and `verifyApplicantToken` returns the applicant ID |
| R5.6 | Unchanged: input patterns, string comparison of the signature after a length check, and kind prefixes (`file`, `applicant`, `portal`) in the signed message. File links sign `Number(exp)`, so expiry times that differ only in leading zeros count as equal; tokens sign the `exp` text, so any change to it fails |
| R5.7 | Unchanged: `expiry <= nowSeconds(now)` rejects from the Expiry_Time on |
| R5.8 | Unchanged: the subject check, the `!passwordHash` guard (an empty hash fails), and the hash inside the signed message |
| R5.9 | The only errors that the module raises on purpose are ConfigurationErrors from `configurationError()`, which scrubs every string property. The one other error, a `URIError` from `encodeURIComponent` for a file ID with a lone surrogate, holds no secret |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/security/__tests__/signing-reference.test.ts` | security | R5.4: file links (lifetimes 900, 7,200, and 2,592,000 s), Tracking_Session tokens, and Portal_Session tokens for a fixed `APP_SECRET`, subject IDs, password hash, and creation times, compared character for character with reference strings. The task order records them from the current `signing.ts`, with `APP_SECRET` set in `process.env`, before the module changes; afterwards the test supplies the same `APP_SECRET` through `withTestConfig` |
| `src/lib/security/__tests__/signing.test.ts` | security | Property_Tests with at least 100 inputs each over the ranges of R5.5: round trip for all three kinds (R5.5); single-character changes, swapped kinds, another key, a changed `exp`, truncation, and random strings of up to 4,096 characters are rejected without an exception (R5.6), with file-link leading zeros pinned as equal; rejection at and after the Expiry_Time and acceptance one millisecond before (R5.7); Portal_Session binding to applicant ID and password hash, with missing and empty hashes (R5.8). Examples: two scopes with different `APP_SECRET` values produce different tokens that do not cross-verify (R5.1); in simulated Production_Server and Production_Build with `APP_SECRET` unset, too short, non-ASCII, padded with a space, or longer than 4,096 characters, every create and verify call raises a ConfigurationError naming `APP_SECRET` for arbitrary inputs (R5.2); in Development and Test, a token from one module instance verifies in a second instance loaded through a query string (R5.3); error message, stack, and properties hold no 8-character substring of `APP_SECRET`, including secrets that embed message text (R5.9) |

### C5. Request_ID_Service (Requirement 6)

**Responsibility.** Give every API request one Request_ID, the inbound `x-request-id` when it is well formed and a new UUID v4 otherwise. Keep it, with the other per-request facts that the envelope (C6), the log (C8), and the body readers (C9) need, in a request context that the route wrapper (C7) opens.

**Files.** `src/lib/http/request-context.ts` (new). It imports only `node:async_hooks` and `node:crypto`, so `node --test` and webpack load it without the harness.

**Public interface.**

```ts
// src/lib/http/request-context.ts
export const REQUEST_ID_HEADER = 'x-request-id';
/** R6.1: 1 to 128 characters, each A to Z, a to z, 0 to 9, '.', '_', ':', or '-'. */
export const REQUEST_ID_FORMAT = /^[A-Za-z0-9._:-]{1,128}$/;

export type ErrorFormat = 'json' | 'plain_text';                   // plain_text only for GET /api/files/[fileId]
export type UnauthorizedCode = 'session' | 'invalid_credentials';  // the code of every 401 of the route (C6)
export type BodyState = 'unread' | 'read' | 'unreadable';          // written by the body readers (C9)

export interface RequestContext {
  readonly requestId: string;
  readonly method: string;                     // request.method
  readonly path: string;                       // new URL(request.url).pathname: percent-encoded, no query string
  readonly errors: ErrorFormat;
  readonly unauthorizedCode: UnauthorizedCode;
  bodyState: BodyState;
}

/** The inbound value when headers.get('x-request-id') matches REQUEST_ID_FORMAT, else newRequestId(). Never throws. */
export function requestIdFrom(headers: Headers): string;
/** crypto.randomUUID(): RFC 9562 version 4, 36 characters, lowercase hexadecimal. */
export function newRequestId(): string;
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T;
export function currentRequestContext(): RequestContext | undefined;
/** Sets bodyState of the current context; does nothing outside a request context. */
export function markBody(state: 'read' | 'unreadable'): void;
```

The AsyncLocalStorage instance lives on `globalThis[Symbol.for('ecourier.request-context.v1')]`, so every bundle and every reloaded copy of the module in one process uses the same instance, as the Config_Accessor does with its state (C2).

**Inbound header → Request_ID.** `Headers.get()` returns repeated headers as one value joined with `, ` (verified on Node.js 24.19.0: two `x-request-id` headers `a` and `b` read as `a, b`), and Node.js joins repeated request headers of this kind the same way before Next.js builds the `NextRequest`. The format allows neither a space nor a comma, so one format check covers both cases of R6.3.

| `x-request-id` in the request | `headers.get('x-request-id')` | Request_ID |
|---|---|---|
| None | `null` | New UUID v4 (R6.2) |
| One header, such as `Trace-42:a.b_c` | `Trace-42:a.b_c` | `Trace-42:a.b_c`, letter case kept (R6.1) |
| One header that is empty, has 129 or more characters, or contains a space, `,`, `/`, `"`, or a character from U+0080 to U+00FF | That value | New UUID v4 (R6.3) |
| Two or more headers, any values | The values joined with `, ` | New UUID v4 (R6.3) |

A rejected value is stored nowhere. The context holds only the generated ID, and neither the envelope nor the log reads request headers, so a rejected value cannot reach a response header, a response body, or a Server_Log entry (R6.3, R9.4).

**Uniqueness (R6.4).** Each generated ID carries 122 random bits that `crypto.randomUUID()` draws from the operating system's random source. No part comes from a counter, the clock, or a seed, so the IDs of concurrent requests and of different processes are independent. Assumption: R6.4 is met in the probabilistic sense; among 10^12 generated IDs, the chance of any repeat is below 10^-13. Contract with C14: the harness may seed `Math.random` and the Property_Test generator, but it never replaces `node:crypto` functions, so Request_IDs stay unique in Test processes and across test runs.

**Behavior per Runtime_Mode.** The same in every mode, with one consequence in Production_Build. While `next build` tries static generation, Next.js hands route handlers a proxied request whose `headers`, `url`, `nextUrl.searchParams`, and body getters raise Next.js's dynamic-usage error (`proxyNextRequest` in `next/dist/esm/server/future/route-modules/app-route/module.js` line 354, `trackDynamicDataAccessed` in `next/dist/esm/server/app-render/dynamic-rendering.js` lines 72 to 88). `requestIdFrom(request.headers)` is the wrapper's first read of the request, so it raises that error. The wrapper passes it on unchanged (C7, R8.6), and Next.js marks the route dynamic. No API response is prerendered, so no build-time Request_ID is ever served (R6.4, R6.5). The GET handlers on paths without dynamic segments (`/api/services`, `/api/projects`, `/api/payroll/payslips`, `/api/portal/subscriptions`) already read query parameters or cookies today, so none of them changes from static to dynamic.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R6.1 | `requestIdFrom` returns the `headers.get` value unchanged when `REQUEST_ID_FORMAT` matches it |
| R6.2 | `newRequestId()` returns `crypto.randomUUID()` |
| R6.3 | Repeated headers arrive joined with `, `, which the format rejects; a rejected value is never stored |
| R6.4 | Random UUIDs from `node:crypto`, which the harness never seeds |
| R6.5 | The wrapper sets the header on every outcome (C7) |
| R6.6 | The envelope's `request_id` and the header both come from `context.requestId` (C6, C7) |
| R6.7 | The wrapper opens the context on every call, also for a direct call with a constructed `NextRequest`; nothing depends on middleware |
| R6.8 | The wrapper passes `context.requestId` to `writeErrorLogEntry`, and `log.ts` is the only module that writes Server_Log entries while requests are handled (C8) |
| R6.9 | AsyncLocalStorage keeps each request's context on its own chain of promises, across Repository calls and other waits, while other requests start and finish |

**Tests.** The full test layout is in C15.

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/http/__tests__/request-context.test.ts` | unit | R6.1: Property_Test over generated values of 1 to 128 allowed characters in mixed case, each returned unchanged. R6.2: generated IDs match `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`. R6.3: Property_Test over empty values, values of 129 to 4,096 characters, values with one disallowed character at a random position, and 2 to 5 appended headers; each gives a new ID. R6.4: 100,000 IDs from this process and 10,000 from each of two child processes are all distinct. `markBody` outside a context changes nothing |
| `src/lib/http/__tests__/route-wrapper.test.ts` (C7) | security | R6.3 end to end: a rejected inbound value appears in no response header, no body, and no captured log line. R6.5 to R6.9 through wrapped test handlers |

### C6. Error envelope and Error_Code_Catalog (Requirements 7 and 10)

**Responsibility.** Define the 13 codes, build the flat Error_Envelope (D3), and turn every 400 to 599 response of a JSON_API_Route handler into an envelope that keeps today's status, `error`, and `field`.

**Files.**

| File | Content | Imports |
|---|---|---|
| `src/lib/http/error-codes.ts` | Error_Code_Catalog, `renderErrorCodeTable()` | nothing |
| `src/lib/http/envelope.ts` | `codeFor`, `errorResponse`, `finalizeErrorResponse`, `internalErrorResponse`, `GENERIC_ERROR_MESSAGE` | `next/server`, `./error-codes`, `./request-context` |
| `README.md` | "API error codes" section: the output of `renderErrorCodeTable()` | none |

**Error_Code_Catalog (R7.4, R7.5).** The README section of R7.14 is rendered from the `meaning` values.

| Code | Status | Meaning (README) |
|---|---|---|
| `invalid_request` | 400 | The body cannot be read in the format the route reads: empty, not JSON, not a JSON object, or not multipart form data |
| `validation_failed` | 400 | An input is missing or breaks a rule; `field` names the input when the route reports one |
| `invalid_credentials` | 401 | Sign-in failed at `POST /api/portal/login` or `POST /api/track` |
| `session` | 401 | No valid courier portal session or tracking session; sign in again |
| `forbidden_origin` | 403 | The request did not come from a page of this site |
| `not_found` | 404 | The record that the request names does not exist |
| `conflict` | 409 | The request conflicts with the current state of the record |
| `duplicate` | 409 | An application with the same national ID or phone number already exists at this company |
| `payload_too_large` | 413 | The body or an uploaded file is larger than the limit |
| `unsupported_media_type` | 415 | An uploaded file is empty, unreadable, or not a JPEG, PNG, WebP, or PDF file |
| `rate_limited` | 429 | Too many failed attempts; wait before trying again |
| `internal_error` | 500 | Unexpected server error; the server log holds the details under the request ID |
| `storage_full` | 507 | Document storage is full for now; try again later |

**Public interface.**

```ts
// src/lib/http/error-codes.ts (imports nothing)
export const ERROR_CODES = {
  invalid_request: { status: 400, meaning: 'The body cannot be read in the format the route reads: …' },
  validation_failed: { status: 400, meaning: 'An input is missing or breaks a rule; …' },
  // … the other rows of the table above, in that order
  storage_full: { status: 507, meaning: 'Document storage is full for now; try again later' },
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;
export const ERROR_CODE_LIST: readonly ErrorCode[];               // catalog order
export function statusOf(code: ErrorCode): number;
export function isErrorCode(value: unknown): value is ErrorCode;  // Object.hasOwn, so 'toString' is not a code
export function renderErrorCodeTable(): string;                    // the Markdown table of the README section

// src/lib/http/envelope.ts
export const GENERIC_ERROR_MESSAGE = 'تعذّر على الخادم إكمال الطلب. حاول مرة أخرى.';
export interface ErrorEnvelope {
  readonly error: string;        // non-empty
  readonly field?: string;       // non-empty, only when the handler's response had one
  readonly code: ErrorCode;
  readonly request_id: string;
}
export interface ErrorExtras {
  readonly field?: string;
  readonly duplicate?: boolean;  // only the duplicate-application 409 of POST /api/applicants
}
export interface CodeInputs {
  readonly status: number;
  readonly bodyState: BodyState;
  readonly unauthorizedCode: UnauthorizedCode;
  readonly duplicate: boolean;
}
/** The code for a status from 400 to 599, or null for a status outside the catalog. Pure. */
export function codeFor(inputs: CodeInputs): ErrorCode | null;
/** A complete envelope for the current request context. Throws outside withApiRoute, which is a wiring error. */
export function errorResponse(status: number, message: string, extras?: ErrorExtras): NextResponse;
/** The 500 of an Unexpected_Error: the JSON envelope (R8.1) or plain text (R8.2), chosen by context.errors. */
export function internalErrorResponse(context: RequestContext): Response;
export interface FinalizedError {
  readonly response: Response;
  readonly code: ErrorCode;
  readonly field: string | undefined;
}
/** Rebuilds a 400 to 599 handler response as the envelope with the same status, error, and field. */
export function finalizeErrorResponse(response: Response, context: RequestContext): Promise<FinalizedError>;
/** A 400 to 599 handler response that no envelope can represent. */
export class InvalidErrorResponse extends Error {
  name = 'InvalidErrorResponse';
}
```

Assumption: the wording of `GENERIC_ERROR_MESSAGE` ("The server could not complete the request. Try again.") is to be confirmed by the product owner. It has Arabic letters, no Latin letters, and names no route, input, exception, or cause.

**Code selection (`codeFor`).**

| Status | Code | Criterion |
|---|---|---|
| 400 | `invalid_request` when `bodyState` is `unreadable`, else `validation_failed` | R7.7, R7.8 |
| 401 | The route's `unauthorizedCode`: `invalid_credentials` for `POST /api/portal/login` and `POST /api/track`, `session` for every other route | R7.9, R7.10 |
| 403 | `forbidden_origin`. Every 403 of a JSON_API_Route comes from the Request_Guard check (`طلب غير مسموح`) | R7.12 |
| 404 | `not_found` | R7.4 |
| 409 | `duplicate` when `duplicate` is true, else `conflict` | R7.11, R7.15 |
| 413, 415, 429, 500, 507 | `payload_too_large`, `unsupported_media_type`, `rate_limited`, `internal_error`, `storage_full` | R7.4 |
| Any other status | `null`: the response cannot become an envelope | R7.6 |

The code depends only on the status, the route option, the recorded body state, and the duplicate marker. A `code` that a handler's body carries is ignored, except `duplicate` on a 409. Today's bodies carry only `session` on 401s and `duplicate` on the one 409 of `POST /api/applicants`, and the table gives both again (R10.4).

**Two paths to an envelope.**

1. Helpers. `errorResponse` and the `json.ts` helpers built on it (C9) return the complete envelope inside the handler. C10 moves every error response of the 29 JSON_API_Route files to them.
2. Finalization. The wrapper passes every 400 to 599 response of a JSON_API_Route handler through `finalizeErrorResponse`, so an error response built any other way, such as a missed call site or `NextResponse.json({ error: outcome.error }, { status: outcome.status })` with an `outcome` from `documents-server.ts`, still leaves as an envelope. For a helper-built envelope the result has the same content, because both paths call `codeFor` with the same context.

`finalizeErrorResponse` steps:

1. Read the body with `response.text()` and parse it with `JSON.parse` inside `try`.
2. Require a JSON object whose `error` is a non-empty string; otherwise throw `InvalidErrorResponse`.
3. Keep `field` when it is a non-empty string, and leave it out otherwise (R7.3, R10.2).
4. Set `code = codeFor({ status, bodyState, unauthorizedCode, duplicate: body.code === 'duplicate' })`; `null` throws `InvalidErrorResponse`.
5. Build `{ error, field?, code, request_id: context.requestId }` with no other property (R7.2).
6. Copy the handler's headers, `Set-Cookie` and `Cache-Control` included, drop `content-type` and `content-length`, and return `NextResponse.json(envelope, { status, statusText, headers })`. Verified: the copied headers keep every `Set-Cookie` value.

The wrapper answers an `InvalidErrorResponse` like an Unexpected_Error (C7). A handler that answers a status outside the catalog, or an error body without a message, has a defect, and the Route_Tests see it as a 500.

**Response bodies, today and after.**

| Response | Today | After this feature |
|---|---|---|
| 403 from the origin check | `{"error":"طلب غير مسموح"}` | `{"error":"طلب غير مسموح","code":"forbidden_origin","request_id":"…"}` |
| 400 with a field, readable body (`POST /api/portal/password`) | `{"error":"اكتب كلمة المرور الحالية","field":"current_password"}` | The same `error` and `field`, `"code":"validation_failed"`, and `request_id` |
| The same 400 for an empty body | The same as above | The same `error` and `field`, `"code":"invalid_request"`, and `request_id` |
| 401 portal session | `{"error":"انتهت جلستك. سجّل الدخول مرة أخرى.","code":"session"}` | The same, plus `request_id` |
| 401 portal login | `{"error":"اسم المستخدم أو كلمة المرور غير صحيحة."}` | The same `error`, `"code":"invalid_credentials"`, and `request_id` |
| 409 duplicate application | `{"error":"…","field":"national_id","code":"duplicate"}` | The same, plus `request_id` |
| 500 after an exception | Empty body from Next.js | `{"error":"تعذّر على الخادم إكمال الطلب. حاول مرة أخرى.","code":"internal_error","request_id":"…"}` (C7) |

**Existing_UI_Consumers (R10).** No consumer file changes (R10.8). The consumers read `error`, `field`, and `code` as top-level strings. A search of `src/components` finds `code` compared only with `session` (ChangePasswordForm, AccountSections, ServicesList) and `duplicate` (ApplicationForm), so the new codes on other errors change nothing they do.

| What the consumers rely on | Kept by |
|---|---|
| The HTTP status of each error | Finalization never changes a status; only the defects above become 500 (R10.1) |
| The `error` text and the `field` | Copied verbatim; no field is added (R10.1, R10.2, R7.3) |
| `code === 'session'` on expired portal and tracking sessions | Every 401 outside login and track gets `session` (R10.4, R10.6) |
| `code === 'duplicate'` on duplicate applications | Kept on that 409 only (R10.4, R10.7) |
| Success bodies | Not read or changed; the wrapper only adds the header (C7, R10.5) |

**Behavior per Runtime_Mode.** The same in every mode. No envelope carries a stack trace, exception text, or debug detail, in Development and Test included (R8.3).

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R7.1 | Finalization of every 400 to 599 JSON_API_Route response, and `internalErrorResponse` for Unexpected_Errors; `NextResponse.json` sets `content-type: application/json` |
| R7.2 | Steps 2 and 5: `error` non-empty, `field` non-empty when present, `code` from the catalog, `request_id` from the context, nothing else |
| R7.3 | The envelope copies `field` only from the handler's response; the checks that this feature adds (`invalidBody()`, the R11.6 responses, the 500) carry none |
| R7.4, R7.5 | `ERROR_CODES` is an object keyed by code with one `status` each, exactly the 13 codes |
| R7.6 | `codeFor` derives the code from the status, so `statusOf(code)` equals the status |
| R7.7, R7.8 | `bodyState`, recorded by the body readers (C9) |
| R7.9, R7.10 | The `unauthorizedCode` route option (C7) |
| R7.11, R7.15 | The duplicate marker on the 409 of `POST /api/applicants`; every other 409 gets `conflict` |
| R7.12 | 403 gives `forbidden_origin` |
| R7.13 | The files route is wrapped with `errors: 'plain_text'`, so its responses are never finalized; C7 only adds the header |
| R7.14 | The README section equals `renderErrorCodeTable()` (`readme.test.ts`) |
| R10.1, R10.2 | Status, `error`, and `field` copied unchanged |
| R10.3 | `error`, `code`, `request_id`, and `field` are top-level strings |
| R10.4 | The only other baseline property is `code` (`session`, `duplicate`), which `codeFor` reproduces |
| R10.5 | Success responses are not finalized (C7) |
| R10.6, R10.7 | `session` comes only from the 401 rule of routes other than login and track, whose 401s are all session failures today (pinned in C10); `duplicate` comes only with the marker, which only `POST /api/applicants` sets (`error-code-usage.test.ts`) |
| R10.8 | No consumer file is edited; `ui-consumers.test.ts` checks their content |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/http/__tests__/error-codes.test.ts` | unit | R7.4 and R7.5: exactly the 13 codes with their statuses, in catalog order; `isErrorCode` rejects `toString`, `''`, and other strings |
| `src/lib/http/__tests__/envelope.test.ts` | security | `codeFor` for every status from 400 to 599, crossed with each body state, route option, and marker value. Property_Tests over Baseline-shaped bodies (random Arabic and ASCII `error`, optional `field`, random extra properties, random headers with several `Set-Cookie` values): the result keeps the status, the `error`, the `field` or its absence, and the headers, and has exactly the envelope keys (R7.1 to R7.3, R7.6, R10.1 to R10.4). Finalizing an envelope from `errorResponse` gives the same envelope. Non-JSON bodies, arrays, an empty `error`, and the statuses 402, 405, 418, 422, 502, and 503 raise `InvalidErrorResponse`. `GENERIC_ERROR_MESSAGE` has Arabic letters and no Latin letters |
| `src/lib/http/__tests__/error-code-usage.test.ts` | unit | Static scan of `src/app/api/**/route.ts`: `unauthorizedCode: 'invalid_credentials'` appears only in the login and track files, and the duplicate marker only in `src/app/api/applicants/route.ts` (R7.10, R7.11, R10.7) |
| `src/test/repo/readme.test.ts` | unit | R7.14: the README's "API error codes" section equals `renderErrorCodeTable()` and names no other code |
| `src/test/repo/ui-consumers.test.ts` | unit | R10.8: the SHA-256 of each of the 14 consumer files, read with CRLF as LF, equals the value recorded before this feature changes any file. A later change to a consumer updates its recorded value in the same commit |
| Route_Tests (C15) | integration | R7.7 to R7.12, R7.15, R10.1, R10.2, and R10.4 to R10.6 per route, as R22.2 requires |

### C7. Route wrapper and Unexpected_Error handling (Requirement 8)

**Responsibility.** Wrap each of the 37 Route_Handlers: open the request context, call the handler, finalize error responses, answer Unexpected_Errors with a safe 500, set `x-request-id`, and write one Error_Log_Entry per 400 to 599 response.

**Files.** `src/lib/http/route.ts` (new). It imports `NextRequest` from `next/server` as a type, `./request-context`, `./envelope`, `./log`, and `runtimeMode` from `@/lib/config/accessor`. The 30 route files export wrapped handlers (C10).

**Public interface.**

```ts
// src/lib/http/route.ts
import type { NextRequest } from 'next/server';

export interface RouteContext<P> {
  readonly params: P;
}
export type ApiHandler<P> = (request: NextRequest, context: RouteContext<P>) => Response | Promise<Response>;
export interface ApiRouteOptions {
  readonly errors?: ErrorFormat;                 // default 'json'
  readonly unauthorizedCode?: UnauthorizedCode;  // default 'session'
}
export function withApiRoute<P = Record<string, string>>(
  handler: ApiHandler<P>,
  options?: ApiRouteOptions,
): (request: NextRequest, context?: RouteContext<P>) => Promise<Response>;
```

A route file exports the result, for example `export const PATCH = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => { … })`, and keeps its other exports, such as `export const dynamic = 'force-dynamic'`. The type check that Next.js 14.2.5 generates under `.next/types` accepts the wrapped export: the first parameter is a `NextRequest`, the second parameter is not checked (`PageParams = any`), and the return type is `Promise<Response>`. Next.js calls handlers of paths without dynamic segments with `{ params: undefined }`; a direct call without a second argument gets `{ params: {} }`. `withApiRoute` only creates a closure, so the module imports of the Production_Build read no configuration.

**Route options.**

| Route_Handler | Options |
|---|---|
| `GET /api/files/[fileId]` | `{ errors: 'plain_text' }` |
| `POST /api/portal/login`, `POST /api/track` | `{ unauthorizedCode: 'invalid_credentials' }` |
| The other 34 Route_Handlers | none |

**Implementation sketch.**

```ts
type Outcome = { readonly response: Response } | { readonly thrown: unknown };

export function withApiRoute<P = Record<string, string>>(handler: ApiHandler<P>, options: ApiRouteOptions = {}) {
  const errors = options.errors ?? 'json';
  const unauthorizedCode = options.unauthorizedCode ?? 'session';
  return async function apiRoute(request: NextRequest, context?: RouteContext<P>): Promise<Response> {
    let ctx: RequestContext;
    try {
      ctx = {
        requestId: requestIdFrom(request.headers),   // first read of the request (C5)
        method: request.method,
        path: new URL(request.url).pathname,
        errors,
        unauthorizedCode,
        bodyState: 'unread',
      };
    } catch (value) {
      if (runtimeMode() === 'Production_Build') throw value;   // Next.js dynamic-usage error during next build
      return settle(fallbackContext(request, errors, unauthorizedCode), { thrown: value });
    }
    return runWithRequestContext(ctx, async () => {
      let outcome: Outcome;
      try {
        const result: unknown = await handler(request, context ?? ({ params: {} } as RouteContext<P>));
        if (!(result instanceof Response) || result.type === 'error') {
          throw new TypeError('The route handler did not return a Response.');
        }
        outcome = { response: result };
      } catch (value) {
        if (runtimeMode() === 'Production_Build') throw value; // R8.6: the same value, no log entry
        outcome = { thrown: value };
      }
      return settle(ctx, outcome);
    });
  };
}

async function settle(ctx: RequestContext, outcome: Outcome): Promise<Response> {
  let thrown = 'thrown' in outcome ? { value: outcome.thrown } : undefined;
  let response = 'response' in outcome ? outcome.response : internalErrorResponse(ctx);
  let code: ErrorCode | undefined = thrown ? 'internal_error' : undefined;
  let field: string | undefined;
  if (!thrown && ctx.errors === 'json' && response.status >= 400) {
    try {
      ({ response, code, field } = await finalizeErrorResponse(response, ctx));
    } catch (value) {
      if (runtimeMode() === 'Production_Build') throw value;
      thrown = { value };
      response = internalErrorResponse(ctx);
      code = 'internal_error';
    }
  }
  response = withRequestIdHeader(response, ctx.requestId);
  if (response.status >= 400) {
    try {
      writeErrorLogEntry({ requestId: ctx.requestId, method: ctx.method, path: ctx.path, status: response.status, code, field, thrown });
    } catch {
      // R9.6: the response never depends on logging
    }
  }
  return response;
}
```

`await handler(…)` inside `try` catches a synchronous throw and a rejected promise alike. `fallbackContext` gives a new Request_ID and the method and path when they can still be read, empty strings otherwise; the header and the log entry share that ID. `withRequestIdHeader` sets the header with `headers.set`, which also replaces an `x-request-id` that a handler set, so the response carries exactly one. When the headers are immutable, as for `Response.redirect` (verified), it copies the response into a new `Response` with the same status, status text, headers, and body stream.

**Outcomes.**

| Handler outcome | Response of a JSON_API_Route | Response of `GET /api/files/[fileId]` | Error_Log_Entry |
|---|---|---|---|
| `Response` with status 200 to 399 | The same object with `x-request-id`; the body is not read (R10.5) | The same | None |
| `Response` with status 400 to 599 | The result of `finalizeErrorResponse`, with `x-request-id` | The same object with `x-request-id` (R7.13) | `warning` or `error`; `code` and `field` for JSON_API_Routes |
| `Response` that finalization rejects (`InvalidErrorResponse`) | The 500 envelope, as for an Unexpected_Error | Not applicable | `error`, with the `InvalidErrorResponse` details |
| Thrown value, rejected promise, or a result that is not a `Response` | 500 envelope: `error` is the Generic_Error_Message, `code` is `internal_error`, plus `request_id` (R8.1) | 500, `text/plain; charset=utf-8`, the Generic_Error_Message as the whole body (R8.2) | `error`, with the R8.4 details |
| Thrown value in Production_Build | The same value is rethrown to Next.js (R8.6) | The same | None |

Both 500 forms carry only `content-type`, `cache-control: no-store`, `x-content-type-options: nosniff`, and `x-request-id`. No header and no body text comes from the thrown value (R8.3).

**Behavior per Runtime_Mode.**

| Runtime_Mode | Thrown value | Error responses | Logging |
|---|---|---|---|
| Development | Safe 500 without detail (R8.3). Next.js no longer prints the error, because nothing escapes the handler; the Error_Log_Entry carries the stack | Finalized | One entry per 400 to 599 response, to standard error |
| Test | As in Development; inside `withTestConfig(…, { mode })` the simulated mode applies | Finalized | Standard error, or the sink of `withServerLogSink` (C8) |
| Production_Server | Safe 500 | Finalized | Standard error |
| Production_Build | Rethrown unchanged: Next.js's dynamic-usage errors (C5) and any other value (R8.6) | Finalized. In practice no handler completes during a build, because the first header read raises | No entry for a thrown value |

**Next.js behavior that the wrapper relies on** (read in the Next.js 14.2.5 source, not run).

| Fact | Source |
|---|---|
| Next.js calls `handler(request, { params })` and requires `res instanceof Response`; the wrapper always returns one | `next/dist/esm/server/future/route-modules/app-route/module.js` lines 195 to 199 |
| During static generation, reading `request.headers` raises a dynamic-usage error, which the build uses to mark the route dynamic | `proxyNextRequest` (line 354), `trackDynamicDataAccessed` (`dynamic-rendering.js` lines 72 to 88) |
| A route file that exports POST, DELETE, PATCH, or OPTIONS is dynamic before any handler runs. PUT is missing from that check, so `next build` calls `GET /api/payroll/payslips` today; it reads `nextUrl.searchParams` and becomes dynamic | `hasNonStaticMethods` (`module.js` lines 276 to 278) |
| At runtime, a route that is not in the prerender manifest runs with `supportsDynamicHTML`, so `isStaticGeneration` is false and the proxy never raises. An error that escapes a handler is logged by Next.js and answered with an empty 500, the baseline of Behavior change 4 | `next/dist/server/base-server.js` lines 1286 to 1414, `static-generation-async-storage-wrapper.js` line 20 |

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R6.5 | `withRequestIdHeader` on every outcome, including success, envelope, 500, CSV, and file responses |
| R6.6 | The envelope's `request_id` and the header are both `context.requestId` |
| R6.7 | The wrapper builds the context from the request it receives; no middleware, no server |
| R6.9 | The handler runs inside `runWithRequestContext` |
| R8.1 | `internalErrorResponse` with `errors: 'json'`: exactly `error`, `code`, and `request_id` |
| R8.2 | `internalErrorResponse` with `errors: 'plain_text'` |
| R8.3 | The 500 body and headers are constants plus the Request_ID, in every Runtime_Mode; the thrown value goes only to the log |
| R8.4 | One `writeErrorLogEntry` call with `thrown` (C8) |
| R8.5 | Redaction of the log entry (C8) |
| R8.6 | `runtimeMode() === 'Production_Build'` leads to `throw value` before any log call, also for failures of the wrapper's own reads and of finalization |
| R9.2 | One `writeErrorLogEntry` call per response with status 400 to 599, with the `code` and `field` of the envelope |
| R9.6 | The response is final before logging starts; the log call gets copies of the status, code, and field, runs in `try`, and its failure is ignored |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/http/__tests__/route-wrapper.test.ts` | security | Wrapped test handlers, called directly with constructed `NextRequest`s (R6.7). R6.5 and R6.6: exactly one `x-request-id` on JSON success, CSV, binary, `Response.redirect`, envelope, and 500 responses, also when the handler set its own. R8.1 to R8.3: a thrown `Error` whose message holds a file path and a Secret_Variable value, a `TypeError`, a `ConfigurationError`, a string, a number, `undefined`, `null`, a plain object, a synchronous throw, a rejected promise, and a result that is not a `Response`, in simulated Development, Test, and Production_Server; body and headers equal the constants and contain no part of the thrown value. R8.6: in simulated Production_Build the same value is rethrown (`assert.strictEqual`) and no line is logged, also when the request's `headers` getter throws. R9.2: one line per 400 to 599 response, none for 200 to 399. R9.6: a sink that throws, and thrown values whose `name`, `message`, or `stack` getters throw, leave status, headers, and body identical to a run with a working sink. R6.8 and R6.9: 20 concurrent requests whose handlers wait on deferred promises released in random order; each captured line has the Request_ID of its own response |
| Route_Tests (C15) | integration | The real routes: the header on every response; R7.13 and R8.2 on `GET /api/files/[fileId]` |

### C8. Server logging and redaction (Requirement 9)

**Responsibility.** Build and write the one-line JSON Error_Log_Entry with the Request_ID, without request data, and with secrets, signatures, and national-ID-like digit runs redacted.

**Files.** `src/lib/http/log.ts` (new). It imports `node:async_hooks`, `node:util` (`types.isNativeError`), the `ErrorCode` type from `./error-codes`, `secretSubstringMask` from `@/lib/config/redact`, and `secretValues` and `isTestProcess` from `@/lib/config/accessor`.

**Public interface.**

```ts
// src/lib/http/log.ts
export const REDACTION_MARKER = '[REDACTED]';
export const LOGGED_TEXT_LIMIT = 4000;            // UTF-16 code units of error name, message, and stack (R8.4)

export interface ErrorLogInput {
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly status: number;                        // 400 to 599
  readonly code?: ErrorCode;                      // the envelope's code, or internal_error for an Unexpected_Error
  readonly field?: string;
  readonly thrown?: { readonly value: unknown };  // only for an Unexpected_Error; the box tells a thrown undefined from none
}
export interface ErrorLogEntry {
  readonly time: string;
  readonly severity: 'warning' | 'error';
  readonly request_id: string;
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly code?: ErrorCode;
  readonly field?: string;
  readonly error_name?: string;
  readonly error_message?: string;
  readonly error_stack?: string;
  readonly thrown_type?: string;
}
/** Pure. Never throws: every read of the thrown value runs in try. */
export function buildErrorLogEntry(input: ErrorLogInput, now: Date, secrets: readonly string[]): ErrorLogEntry;
/** JSON.stringify(entry) followed by one line feed. */
export function formatLogLine(entry: ErrorLogEntry): string;
/** Builds the entry with new Date() and secretValues(), then writes it with one call of the current sink. */
export function writeErrorLogEntry(input: ErrorLogInput): void;
/** The replacements of R9.5; with a limit, only the first `limit` code units of the text are kept. */
export function redactForLog(text: string, secrets: readonly string[], limit?: number): string;

export type LogSink = (line: string) => void;
/** Test processes only (isTestProcess()); elsewhere it throws. Lines written inside fn, awaited work included, go to sink. */
export function withServerLogSink<T>(sink: LogSink, fn: () => T): T;
```

**Entry format.** Keys appear in this order; absent keys are left out.

| Key | Value | Present | Criterion |
|---|---|---|---|
| `time` | `now.toISOString()`, such as `2026-05-03T09:15:02.417Z` | Always | R9.3 |
| `severity` | `warning` for 400 to 499, `error` for 500 to 599 | Always | R9.3, R8.4 |
| `request_id` | The `x-request-id` of the response | Always | R6.8, R9.2 |
| `method` | `request.method` | Always | R9.2 |
| `path` | `new URL(request.url).pathname`, redacted | Always | R9.2, R9.5 |
| `status` | The response status, as a number | Always | R9.2 |
| `code` | The envelope's `code`; `internal_error` for an Unexpected_Error | JSON_API_Route responses and every Unexpected_Error | R9.2, R8.4 |
| `field` | The envelope's `field` | When the envelope has one | R9.2 |
| `error_name`, `error_message`, `error_stack` | `String()` of each property, redacted, first 4,000 code units; `''` when the property is missing or its getter throws | Unexpected_Error whose value is an `Error` (`instanceof Error` or `util.types.isNativeError`) | R8.4, R8.5, R9.5 |
| `thrown_type` | `typeof` the value: `string`, `number`, `undefined`, `object` for `null` and plain objects, and so on | Unexpected_Error whose value is not an `Error` | R8.4 |

Examples:

```text
{"time":"2026-05-03T09:15:02.417Z","severity":"warning","request_id":"3f6c1d2e-8b0a-4c1d-9e7f-5a2b3c4d5e6f","method":"POST","path":"/api/portal/login","status":401,"code":"invalid_credentials"}
{"time":"2026-05-03T09:15:02.950Z","severity":"warning","request_id":"Trace-42","method":"GET","path":"/api/files/9d1f2c3b-6a4e-4f00-8a1b-2c3d4e5f6a7b","status":403}
{"time":"2026-05-03T09:15:03.002Z","severity":"error","request_id":"0a8e4c52-1d3f-4b6a-a9c7-e2f1b3d5c7a9","method":"PUT","path":"/api/payroll/payslips","status":500,"code":"internal_error","error_name":"TypeError","error_message":"Cannot read properties of undefined (reading 'net_piasters')","error_stack":"TypeError: Cannot read properties of undefined (reading 'net_piasters')\n    at …"}
```

**Redaction (R8.5, R9.5).** `redactForLog` builds one mask over the whole text. It then emits the first `limit` code units (no limit for `path`) and replaces each maximal run of masked code units with one `[REDACTED]`. Every other code unit is kept as it is.

| Rule | Marks | Reason |
|---|---|---|
| Secret substring | Every code unit inside a substring of 8 or more code units that the text shares with a value of `secretValues()` | `secretSubstringMask` of C2 (`redact.ts`) |
| Signature run | Every match of `/[A-Za-z0-9_-]{43,}/g` | The form of a Signing_Module signature |
| National-ID run | Every match of `/[0-9\u0660-\u0669\u06F0-\u06F9]{14,}/g` | The length of a national ID, in ASCII, Arabic-Indic, and Extended Arabic-Indic digits |

- The mask is computed before the cut, so a secret or a run that crosses the 4,000th code unit is still replaced. A shorter, unmasked prefix never remains.
- One pass is enough for the two pattern rules: the marker's brackets end every letter run, and the marker has no digits, so a replacement cannot create a new run. A secret that itself contains the marker text can leave `[REDACTED]` next to original characters in the log; the marker is fixed public text, so this reveals nothing new.
- `secretValues()` contract (C2): the values of the Secret_Variables that the Config_Validator treats as set, meaning neither unset (R2.14) nor an Env_Example_Placeholder (R2.15), whatever their format. Inside `withTestConfig` it returns the values of that scope. It never throws.

**Writing.** `writeErrorLogEntry` calls the sink once per entry. The default sink is `line => process.stderr.write(line)`. Assumption: entries of both severities go to standard error. R8.4 names standard error for Unexpected_Errors, R9 names no stream for 4xx entries, and one stream keeps the entries in order. One write call per entry keeps the entries of concurrent requests from interleaving inside a line (R9.1). `withServerLogSink` keeps the test sink in an AsyncLocalStorage on `globalThis[Symbol.for('ecourier.log-sink.v1')]`, so tests that run at the same time capture only their own lines. Entries of tests that capture nothing reach standard error, which `node --test` shows with the test output; C14 may install a capturing default.

**The only writer (R6.8).** No other module under `src/lib` or `src/app/api` writes to the console, `process.stdout`, or `process.stderr`, apart from the Startup_Guard (`startup-guard.ts`), which writes before the server serves requests. Today no such module writes at all; `console.error` appears only in the client component `src/app/error.tsx`. A future server log entry must go through `log.ts`, which takes the Request_ID from `currentRequestContext()`.

**Behavior per Runtime_Mode.**

| Runtime_Mode | Destination | `time` | Secrets for redaction |
|---|---|---|---|
| Development | Standard error | Wall clock | The snapshot of the server process |
| Production_Server | Standard error | Wall clock | The values that the Startup_Guard validated |
| Production_Build | Standard error; no entry in practice (C7) | Wall clock | The snapshot of the build process |
| Test | Standard error, or the sink of `withServerLogSink` | The harness's fixed clock (C14) | The `withTestConfig` scope, else the normalized environment |

**Open question.** R9.5 matches characters as they appear in the logged text. Next.js gives the path percent-encoded, so 14 Arabic-Indic digits in a path arrive as `%D9%A1%D9%A2…`, and a secret character outside the URL path set, such as a space, arrives as `%20`; neither form is matched. Matching the encoded forms would also replace characters that R9.5 says to keep, so this design follows R9.5 as written, and the last section of this document lists the question. A client-chosen `x-request-id` is logged as sent (R6.1, R9.4), even when it looks like a national ID, because R9.5 does not cover `request_id`.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R6.8 | `request_id` comes from the context that produced the response header; `log.ts` is the only writer (`log-writers.test.ts`) |
| R8.4 | `buildErrorLogEntry` with `thrown`: severity `error`, status 500, code `internal_error`, and the name, message, and stack cut to 4,000 code units, or `thrown_type` |
| R8.5 | The secret-substring rule of `redactForLog` on `error_name`, `error_message`, and `error_stack` |
| R9.1 | `JSON.stringify` writes U+000A, U+000D, and every other control character inside a string as an escape, so the only line feed is the final one; one sink call per entry |
| R9.2 | C7 calls `writeErrorLogEntry` once per 400 to 599 response, with the method, the path as percent-encoded in the request URL, the status, and the envelope's `code` and `field` |
| R9.3 | `time` from `toISOString()` at write time; `severity` from the status |
| R9.4 | `ErrorLogInput` has no member for the request, its headers, cookies, query string, client IP, or the response body; the builder writes only the keys of the table |
| R9.5 | The three mask rules on `path`, `error_name`, `error_message`, and `error_stack`; each masked run becomes one fixed marker, and every other character stays |
| R9.6 | `buildErrorLogEntry` never throws; C7 runs the write in `try` after the response is final |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/http/__tests__/log.test.ts` | security | R9.1: Property_Test with messages and stacks holding LF, CR, CRLF, U+2028, U+2029, and lone surrogates; each output is one line that ends with LF, has no other LF or CR, and parses to an object whose values equal the redacted inputs. R9.3: under the fixed clock, `time` equals the clock's ISO string; severity for 400, 499, 500, and 599. R9.4: the exact key set for each row of the format table. R8.4: texts of 3,999, 4,000, and 4,001 code units; `thrown_type` for each JavaScript type. R9.5 and R8.5: Property_Tests that compare `redactForLog` with a slow reference implementation over random text with planted secrets of 7 to 64 characters (overlapping ones, and secrets built from marker or message text included), base64url runs of 42 and 43 characters, and digit runs of 13 and 14 characters that mix the three digit sets; unmasked code units stay unchanged, and runs that cross the 4,000 boundary are replaced |
| `src/lib/http/__tests__/log-writers.test.ts` | security | R6.8: scans the `.ts` and `.tsx` files under `src/lib` and `src/app/api`, except Test_Suite files, `log.ts`, and `startup-guard.ts`, with comments and strings blanked (the scanner of `env-access.test.ts`), and reports each `console`, `process.stdout`, `process.stderr`, and `node:console` import with `file:line` |
| `src/lib/http/__tests__/route-wrapper.test.ts` (C7) | security | R6.8, R6.9, R9.2, and R9.6 through the wrapper |

### C9. Body readers and malformed bodies (Requirement 11)

**Responsibility.** Read JSON and multipart bodies without throwing, record whether the body was an Unreadable_Body for the envelope (C6), and give the route migration (C10) the helpers that turn today's crashes and wrong successes into 400s. Make the upload modules loadable under `node --test`.

**Files.**

| File | Change |
|---|---|
| `src/lib/http/json.ts` | `readJson` records the body state; new `readJsonObject`, `isJsonObject`, `stringProperty`, and `invalidBody`; the existing helpers return envelopes through `errorResponse` (C6) |
| `src/lib/http/request-guards.ts` | `readMultipartForm` records the body state and throws `UnreadableBody`. `isSameOriginRequest`, `readLimitedBody`, `BodyTooLarge`, and `clientIp` stay unchanged (pinned by R18.10, R18.11, and R18.14) |
| `src/lib/uploads/process.ts` | `UploadRejected` without a parameter property |

**Public interface.**

```ts
// src/lib/http/json.ts
import type { NextResponse } from 'next/server';
import type { FieldError } from '@/lib/payroll/rules';

export type JsonObject = Record<string, unknown>;
/** A non-null object that is not an array: what JSON.parse gives for a top-level object. */
export function isJsonObject(value: unknown): value is JsonObject;
/** As today: the parsed value, or null when the body is missing, empty, or not JSON. Records the body state. */
export function readJson(req: Request): Promise<unknown | null>;
/** The top-level JSON object, or null for every Unreadable_Body. Records the body state. */
export function readJsonObject(req: Request): Promise<JsonObject | null>;
/** The own property (Object.hasOwn) when it is a string, else undefined, as if the property were absent (R11.6). */
export function stringProperty(record: JsonObject | null, key: string): string | undefined;

export function invalidBody(): NextResponse;                                                    // 400, 'طلب غير صالح', no field
export function badRequest(message: string, extras?: { readonly field?: string }): NextResponse; // 400
export function fieldError(error: FieldError): NextResponse;                                   // 400 with field
export function notFound(message?: string): NextResponse;                                      // 404, default 'غير موجود'
export function conflict(message: string): NextResponse;                                       // 409

// src/lib/http/request-guards.ts (changed part)
export class UnreadableBody extends Error {
  name = 'UnreadableBody';
}
/** Throws UnreadableBody for an Unreadable_Body and BodyTooLarge above the limit; records the body state. */
export function readMultipartForm(request: Request, limit: number): Promise<FormData>;
```

`badRequest` narrows its second parameter from `Record<string, unknown>` to `{ field?: string }`, the only extra that callers pass today. The readers do not check the request's `content-type`; the JSON routes accept any content type today and keep doing so.

**JSON readers.**

| Body | `readJson` | `readJsonObject` | Body state |
|---|---|---|---|
| None, empty, or only whitespace | `null` | `null` | `unreadable` |
| Not valid JSON, or the body stream fails | `null` | `null` | `unreadable` |
| JSON `null` | `null` | `null` | `unreadable` |
| JSON array, string, number, or boolean | The value | `null` | `unreadable` |
| JSON object | The object | The object | `read` |

`readJson` keeps today's return values, so a route that keeps it gives every body the answer of its Baseline_Response. Only the code changes: the recorded state makes a 400 to an Unreadable_Body `invalid_request` (R7.7). Both readers catch every error of `req.json()` and never throw.

**Multipart reader.**

| Request | Result | Body state | Route answer (today's text) |
|---|---|---|---|
| `content-type` missing, or not starting with `multipart/form-data` in any letter case, at any body size | `UnreadableBody` before any byte is read | `unreadable` | 400 `طلب غير صالح`, `invalid_request` (R11.4) |
| `Content-Length` above the limit, or a stream that passes it | `BodyTooLarge` (R18.11) | `unread` | 413 with the route's text, `payload_too_large` |
| Stream error while reading | `UnreadableBody` | `unreadable` | 400 `invalid_request` |
| Within the limit but not parseable, such as no `boundary` or garbage | `UnreadableBody` | `unreadable` | 400 `invalid_request` (R11.4) |
| Valid | The `FormData` | `read` | The handler continues |

The three Multipart_Handlers keep their `catch`: `BodyTooLarge` gives the 413, and anything else gives `invalidBody()`.

**Reading rules for the route migration (C10).**

1. A JSON_Body_Handler reads its body once, through `readJson` or `readJsonObject`, and never with `req.json()`, `req.text()`, or `req.formData()`, so the body state is always recorded (`body-reader-usage.test.ts`). It reads before any check that can answer 400. The checks that come first today answer 401, 403, 404, or 409 and keep doing so (R10.1).
2. The six handlers of R11.5 start with `readJsonObject` and answer `null` with `invalidBody()`.
3. The four handlers whose Baseline_Response to a JSON array is 200 (`PATCH /api/applicants/[id]/work`, `PATCH /api/branches/[id]`, `PATCH /api/projects/[id]`, and `PATCH /api/services/[id]`) replace their `typeof body !== 'object' || body === null` check with `!isJsonObject(body)`, so arrays get their existing 400 `طلب غير صالح` (Behavior change 5).
4. `PATCH /api/applicants/[id]/status` replaces its `req.json()` with `readJson` and keeps its answers. The other 10 JSON_Body_Handlers already use `readJson` and keep it, together with their checks, which answer every Unreadable_Body with a 4xx today. C10 lists the answer of each.
5. `POST /api/track` reads `code` and `phone`, and `POST /api/supervisors` reads `name` and `phone`, through `stringProperty`, so a value of another type gets the 400 of a missing value (R11.6). C10 checks every other property read of each handler for a JSON type that would make it throw (R11.3).
6. A handler answers an unreadable or malformed body before it changes Repository data, records or resets a Failure_Limiter count, or stores or deletes a file (R11.7). Reads that come first today, such as the record lookup behind a 404 and the session lookup behind a 401, stay where they are (rule 1). The readers themselves have no side effects.

**UploadRejected (R15.1).** Node.js type stripping rejects the parameter property `constructor(readonly code: UploadErrorCode)`. As a result, `node --test` cannot load `process.ts` or the four route files that import it directly or through `documents-server.ts`: `src/app/api/applicants/route.ts`, `src/app/api/applicants/[id]/documents/route.ts`, `src/app/api/track/route.ts`, and `src/app/api/track/documents/route.ts`. The rewrite:

```ts
export class UploadRejected extends Error {
  readonly code: UploadErrorCode;
  constructor(code: UploadErrorCode) {
    super(`upload rejected: ${code}`);
    this.code = code;
  }
}
```

Verified on Node.js 24.19.0 with type stripping: the old form fails with a syntax error at `readonly code`, and the new form loads. `name` stays `Error` (inherited, as today), `message` is `upload rejected: type` for the code `type`, `code` is an own enumerable and writable property (`Object.keys` gives `['code']`, as with the parameter property), and both `instanceof UploadRejected` and `instanceof Error` are true. The callers in `POST /api/applicants` and `documents-server.ts` keep mapping `tooLarge` to 413 and every other code to 415.

**Behavior per Runtime_Mode.** The same in every mode.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R11.1 | The readers return `null` and record `unreadable`; reading rules 1, 2, and 4 give a 4xx envelope |
| R11.2 | `readJsonObject` returns `null` for arrays and primitives, and `readJson` records them as `unreadable`; reading rules 2 to 4 |
| R11.3 | `isJsonObject`, `stringProperty`, and C10's check of every property read. A crash that remained would become a 500 envelope (C7), which the Property_Tests of R22.3 report |
| R11.4 | `readMultipartForm` throws `UnreadableBody` before reading for a wrong media type, and after reading for an unparseable body within the limit; the route answers `invalidBody()`, which gets `invalid_request` from the recorded state and has no `field` |
| R11.5 | Reading rule 2 |
| R11.6 | Reading rule 5 |
| R11.7 | Reading rule 6; the readers touch neither the Repository, nor a Failure_Limiter, nor storage |
| R7.7, R7.8 | `markBody` in every reader; `codeFor` reads the state (C6) |
| R15.1 (upload modules) | The `UploadRejected` rewrite |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/lib/http/__tests__/body-readers.test.ts` | security | Each row of the two reader tables, inside a request context: return value, thrown class, and recorded state. Multipart cases: no `content-type`, `text/plain`, `MULTIPART/FORM-DATA` with and without `boundary`, garbage below the limit, a non-multipart type with a body above the limit (400, not 413), `Content-Length` above the limit, a streamed body without `Content-Length` that passes the limit (R18.11 kept), and a valid form. `stringProperty` ignores inherited properties such as `constructor` and `toString` |
| `src/lib/http/__tests__/body-reader-usage.test.ts` | unit | Static scan of `src/app/api/**/route.ts`: no call of `json`, `text`, `formData`, `arrayBuffer`, or `blob`, and no `.body` access, on the handler's request parameter (its name taken from the handler's parameter list); bodies are read only through the three readers |
| `src/lib/uploads/__tests__/process.test.ts` | unit | `UploadRejected` for each `UploadErrorCode`: `name`, `message`, `code`, `Object.keys`, and both `instanceof` checks |
| Route_Tests (C15) | integration | R11.1 to R11.7 for every JSON_Body_Handler and Multipart_Handler, through the Property_Tests of R22.3 and R22.8; loading of all 30 route files (R15.1) |

### C10. Route migration (Requirements 7, 10, and 11)

**Responsibility.** Move the 37 Route_Handlers of the 30 route files onto the route wrapper (C7), the envelope helpers (C6, C9), and the body readers (C9). Fix the malformed-body cases of Behavior change 5. Keep every other response as it is today.

**Files.** The 30 files `src/app/api/**/route.ts`. `src/lib/documents-server.ts`, `src/lib/payroll/service.ts`, and `src/lib/portal/subscriptions.ts` stay unchanged: the routes pass their `{ ok: false, status, error, field? }` outcomes to `errorResponse`. New test helper `src/test/routes/inventory.ts` (the rows of the Route_Handler table as data) and new Test_File `src/lib/http/__tests__/route-migration.test.ts`.

**Count check.** A scan of the exported method names of the 30 files gives the numbers of the glossary: 37 Route_Handlers, of which 21 are JSON_Body_Handlers, 3 are Multipart_Handlers, and 13 read no body; 27 are Staff_Handlers.

**Migration rules.**

1. Wrap. Each `export async function <METHOD>(req, { params })` becomes `export const <METHOD> = withApiRoute(async (req, { params }: RouteContext<…>) => { … }, options)` with the options of C7: `{ errors: 'plain_text' }` for `GET /api/files/[fileId]`, `{ unauthorizedCode: 'invalid_credentials' }` for `POST /api/portal/login` and `POST /api/track`, none elsewhere. The request parameter keeps its name (`req`, or `_req` when unused), because the static scans read it from the parameter list. Other exports, such as `export const dynamic = 'force-dynamic'`, stay.
2. Error responses through the helpers. Every error response of the 29 JSON_API_Route files becomes `errorResponse(status, message, { field, duplicate })` or a `json.ts` helper (`badRequest`, `fieldError`, `notFound`, `conflict`, `invalidBody`) with today's status, message, and field. The `code: 'session'` property leaves the call, because `codeFor` gives it back (C6). Only the duplicate 409 of `POST /api/applicants` passes `duplicate: true`. Route-local helpers stay and call `errorResponse`: `fail` in `applicants/route.ts` and `unauthorized` in `portal/subscriptions/route.ts`. The plain-text `refuse` of the files route stays as it is. A library outcome becomes `errorResponse(outcome.status, outcome.error, { field: outcome.field })`. Assumption: `errorResponse` leaves out a `field` that is `undefined`, as finalization step 3 does (C6), so a call without a field gives the body that `JSON.stringify` gives today.
3. Same messages, statuses, fields, and success responses. Messages stay character for character, the English ones included. No field is added or removed. Success responses keep their status, body, headers, and cookies. The only other differences are those of the last column of the Route_Handler table.
4. Same check order. No check moves. The requirements pin several orders: R19.17 (`POST /api/applicants`), R19.27 (`POST /api/track/documents`), R19.23 (track: the 400 for a missing value before the Failure_Limiter), R19.29 (status: the 400 before the 404), R19.34 (portal account: the 409 before the body), R20.4 to R20.7 and R20.11 to R20.14 (portal login and password), and R21.8 to R21.14 (subscriptions). The R11 checks sit where each handler reads its body today, which is before any check that can answer 400 and before any write (C9 rules 1 and 6).
5. Body reading follows the C9 reading rules. Rules 1 and 6 apply to all 21 JSON_Body_Handlers; the table names the other rule that each one applies.
6. No route builds a 500. The wrapper answers every Unexpected_Error (C7). The existing rethrows stay: `POST /api/applicants` deletes the files it stored and rethrows, and `processUploadedFile` and `uploadApplicantDocument` rethrow errors other than `UploadRejected` and `StorageFull`.
7. No new validation. Known_Weak_Behaviors stay, apart from the R11 cases.
8. Error responses are created per request, inside the handler. `errorResponse` throws outside a request context (C6), so a module-level response constant would fail when the route file is imported.

**Before and after: `src/app/api/portal/subscriptions/route.ts`.** Today's `POST`:

```ts
const unauthorized = () => NextResponse.json({ error: 'انتهت جلستك. سجّل الدخول مرة أخرى.', code: 'session' }, { status: 401 });

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 });
  const applicant = await readPortalApplicant(req);
  if (!applicant) return unauthorized();
  const body = (await readJson(req)) as { service_id?: unknown; action?: unknown } | null;
  const serviceId = typeof body?.service_id === 'string' ? body.service_id : '';
  if (!serviceId) return badRequest('الخدمة مطلوبة', { field: 'service_id' });
  if (body?.action !== 'subscribe' && body?.action !== 'cancel') return badRequest('إجراء غير معروف');
  const outcome = body.action === 'subscribe' ? await subscribe(applicant, serviceId) : await unsubscribe(applicant, serviceId);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ subscription: outcome.subscription, effective_week: outcome.effective_week });
}
```

After the migration, the whole file:

```ts
import { NextResponse } from 'next/server';
import { errorResponse } from '@/lib/http/envelope';
import { badRequest, readJson } from '@/lib/http/json';
import { isSameOriginRequest } from '@/lib/http/request-guards';
import { withApiRoute } from '@/lib/http/route';
import { readPortalApplicant } from '@/lib/portal/session';
import { effectiveWeekFor, subscribe, unsubscribe } from '@/lib/portal/subscriptions';
import { portalServices } from '@/lib/portal/data';

/** 401 without a Valid_Portal_Session; codeFor gives the code `session`. */
const unauthorized = () => errorResponse(401, 'انتهت جلستك. سجّل الدخول مرة أخرى.');

export const GET = withApiRoute(async (req) => {
  const applicant = await readPortalApplicant(req);
  if (!applicant) return unauthorized();
  const [services, weeks] = await Promise.all([portalServices(applicant), effectiveWeekFor(applicant.id)]);
  return NextResponse.json({ services, ...weeks }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = withApiRoute(async (req) => {
  if (!isSameOriginRequest(req)) return errorResponse(403, 'طلب غير مسموح');
  const applicant = await readPortalApplicant(req);
  if (!applicant) return unauthorized();
  const body = (await readJson(req)) as { service_id?: unknown; action?: unknown } | null; // C9 rule 4
  const serviceId = typeof body?.service_id === 'string' ? body.service_id : '';
  if (!serviceId) return badRequest('الخدمة مطلوبة', { field: 'service_id' });
  if (body?.action !== 'subscribe' && body?.action !== 'cancel') return badRequest('إجراء غير معروف');
  const outcome = body.action === 'subscribe' ? await subscribe(applicant, serviceId) : await unsubscribe(applicant, serviceId);
  if (!outcome.ok) return errorResponse(outcome.status, outcome.error);
  return NextResponse.json({ subscription: outcome.subscription, effective_week: outcome.effective_week });
});
```

Only the export form, the imports, and the error responses change. An empty body still gets 400 `الخدمة مطلوبة` with the field `service_id`; its code is `invalid_request`, while an object without `service_id` gets `validation_failed` (C6).

**Route_Handler table.** One row per Route_Handler, grouped by file; `#` is the file number, and the file of a row is `src/app/api/<path after /api/>/route.ts`. Error responses are listed in check order.

- Message keys: ORIGIN `طلب غير مسموح`; INVALID `طلب غير صالح`; SESSION `انتهت جلستك. سجّل الدخول مرة أخرى.`; RATE `محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.`; NO_APPLICANT `المتقدم غير موجود`; NO_VENDOR `الشركة غير موجودة`; NO_PROJECT `المشروع غير موجود`; NO_PAYSLIP `التقفيلة غير موجودة`; NO_ACCOUNT `الحساب غير موجود`. A function name, such as `readBranchInput`, stands for the messages that the function returns, with their fields.
- UPLOAD: the failure outcomes of `uploadApplicantDocument`, none with a field: 400 `نوع المستند غير مطلوب لهذا المتقدم`; 400 the `documentDateError` message; 413 `حجم الملف أكبر من 8 ميجابايت`; 415 the `UPLOAD_ERROR_MESSAGES` text for `type`, `empty`, or `invalid`; 507 `UPLOAD_ERROR_MESSAGES.storageFull`; 404 NO_APPLICANT when the Applicant is gone at the store.
- Notation: `message · field`. `400*` is the 400 that an Unreadable_Body gets; its code is `invalid_request`, and every other 400 gets `validation_failed` (C6). KW marks a Known_Weak_Behavior that stays. Today no error body carries a `code`, except SESSION (`session`) and the duplicate 409 (`duplicate`).
- Body: JSON (JSON_Body_Handler), Multipart (Multipart_Handler), or — (reads no body). C9 rule: the reading rule beyond rules 1 and 6; "reader" means the multipart reader table of C9.
- Every row also gets what C6 to C8 give every handler: `code` and `request_id` in error bodies and the `x-request-id` header (Behavior change 3), the 500 envelope instead of the empty 500 for an Unexpected_Error (Behavior change 4; plain text for the files route), and one Error_Log_Entry per 400 to 599 response (Behavior change 9). "Envelope only" means that nothing else changes.

| # | Route_Handler | Body | Staff | Options | C9 rule | Error responses today → code after this feature | Change |
|---|---|---|---|---|---|---|---|
| 1 | `POST /api/applicants` | Multipart | no | — | reader | 403 ORIGIN → `forbidden_origin`<br>413 `حجم الملفات المرفقة أكبر من المسموح` → `payload_too_large`<br>400* INVALID → `invalid_request`<br>400 `fullNameError` · `full_name`, `phoneError` · `phone`, `checkNationalId` · `national_id`, `اختر وسيلة النقل` · `vehicle_type`, `passwordError` · `password` → `validation_failed`<br>404 NO_VENDOR → `not_found`<br>400 `اختر منطقة خدمة صحيحة` · `zone_id` → `validation_failed`<br>409 the national-ID or phone duplicate message · `national_id` or `phone`, today with `code: duplicate` → `duplicate`<br>Per document type: 400 `ارفع <label>` · `doc_<type>` and `documentDateError` · `date_<type>` → `validation_failed`; 413 `<label>: <tooLarge text>` · `doc_<type>` → `payload_too_large`; 415 `<label>: <type or invalid text>` · `doc_<type>` → `unsupported_media_type`<br>507 `UPLOAD_ERROR_MESSAGES.storageFull` → `storage_full` | Envelope only, with the duplicate marker. A failure while storing still deletes the stored files before the rethrow, which now gets the 500 envelope |
| 2 | `GET /api/applicants/[id]/documents` | — | yes | — | — | 404 NO_APPLICANT → `not_found` | Envelope only |
| 2 | `POST /api/applicants/[id]/documents` | Multipart | yes | — | reader | 403 ORIGIN → `forbidden_origin`<br>413 `حجم الملف أكبر من 8 ميجابايت` → `payload_too_large`<br>400* INVALID → `invalid_request`<br>404 NO_APPLICANT → `not_found`<br>UPLOAD → `validation_failed`, `payload_too_large`, `unsupported_media_type`, `storage_full`, or `not_found` | Envelope only |
| 3 | `GET /api/applicants/[id]/notes` | — | yes | — | — | None: 200 for every ID, internal notes included | `x-request-id` only |
| 3 | `POST /api/applicants/[id]/notes` | JSON | yes | — | 2 | Today no body, an empty body, non-JSON, or `null` crashes with an empty 500; an array, string, number, or boolean gives 200 and stores a note with empty values; an object gives 200 and is stored as sent (KW, R22.6) | Behavior change 5: every Unreadable_Body gets 400* INVALID → `invalid_request` (R11.5). Objects unchanged (KW) |
| 4 | `POST /api/applicants/[id]/portal-account` | JSON | yes | — | 4 | 404 NO_APPLICANT → `not_found`<br>409 `لا يمكن إنشاء حساب لمتقدم مرفوض` → `conflict`<br>400* `اسم المستخدم مطلوب` → `invalid_request`, or `validation_failed` for an object without a string `username`<br>400 `usernameError` · `username`; `اسم المستخدم مستخدم لمندوب آخر` · `username` → `validation_failed`<br>404 NO_APPLICANT when the update finds no record → `not_found` | Envelope only |
| 5 | `PATCH /api/applicants/[id]/status` | JSON | yes | — | 4, replacing `req.json()` | 400* INVALID for no body, an empty body, non-JSON, or `null` → `invalid_request`<br>400* `مرحلة غير معروفة` → `invalid_request` for an array or primitive, `validation_failed` for an object without a known `status`<br>404 `Not found` (KW, R19.30) → `not_found` | Envelope only |
| 6 | `PATCH /api/applicants/[id]/supervisor` | JSON | yes | — | 2 | 400* INVALID for no body, an empty body, non-JSON, or `null` → `invalid_request`<br>404 `Not found` (KW) → `not_found`<br>Today an array or primitive gives 200 and clears the supervisor | Behavior change 5: every Unreadable_Body gets 400* INVALID (R11.2, R11.5) |
| 7 | `PATCH /api/applicants/[id]/work` | JSON | yes | — | 3 | 404 NO_APPLICANT → `not_found`<br>400* INVALID for every Unreadable_Body except an array → `invalid_request`<br>400 `المنطقة غير صالحة` or `المنطقة غير موجودة` · `zone_id`; `الفرع غير صالح`, `الفرع غير موجود`, or `هذا الفرع مؤرشف` · `branch_id`; `readPayoutInput` · `payout_method` or `payout_account` → `validation_failed`<br>404 NO_APPLICANT when the update finds no record → `not_found` | Behavior change 5: an array gets the 400* instead of 200 |
| 8 | `PATCH /api/branches/[id]` | JSON | yes | — | 3 | 404 `الفرع غير موجود`, then NO_PROJECT → `not_found`<br>400* INVALID for every Unreadable_Body except an array → `invalid_request`<br>400 `readBranchInput` · `name`, `zone_id`, or `terms_override.<key>`; `المنطقة غير موجودة` · `zone_id`; `يوجد فرع بهذا الاسم في المشروع` · `name` → `validation_failed` | Behavior change 5: an array gets the 400* instead of 200 |
| 9 | `GET /api/files/[fileId]` | — | no | `errors: 'plain_text'` | — | 403 plain text `This link has expired or is not valid. Reopen the document to get a new one.`<br>404 plain text `Not found.`<br>No code before or after (R7.13) | `x-request-id` only. An Unexpected_Error gets the plain-text 500 (R8.2) |
| 10 | `GET /api/payroll/payslips` | — | yes | — | — | 400 `applicantId مطلوب` → `validation_failed`<br>404 NO_APPLICANT → `not_found` | Envelope only |
| 10 | `PUT /api/payroll/payslips` | JSON | yes | — | 4 | 400* `readPayslipWeekInput`: INVALID · `applicant_id` for every Unreadable_Body → `invalid_request`; the other messages · `applicant_id`, `week_start`, `days.<i>.<key>`, or `extras.<key>` → `validation_failed`<br>404 NO_APPLICANT → `not_found`<br>409 from `saveWeek`: `التقفيلات للمناديب المفعّلين فقط`; `عيّن المندوب على مشروع وفرع أولًا (من ملفه، قسم العمل)` · `branch_id`; `هذه التقفيلة مدفوعة ومقفولة. أعد فتحها أولًا.`; `لا توجد شروط محاسبة للفرع` → `conflict` | Envelope only. The 409 keeps its field |
| 11 | `PATCH /api/payroll/payslips/[id]/status` | JSON | yes | — | 4 | 404 NO_PAYSLIP, then `المندوب غير موجود` → `not_found`<br>`publish`: 409 `التقفيلة مدفوعة بالفعل`, `لا يمكن نشر تقفيلة بدون شروط محاسبة`<br>`unpublish`: 409 `التقفيلة ليست منشورة`<br>`pay`: 409 `التقفيلة مدفوعة بالفعل`, `انشر التقفيلة أولًا ثم سجّل الدفع`; 400 `حدد طريقة القبض قبل تسجيل الدفع` · `method`, `اكتب <accountLabel>` · `account`<br>`reopen`: 409 `التقفيلة ليست مدفوعة`; 400 `اكتب سبب إعادة الفتح` · `reason`<br>400* `إجراء غير معروف` for a missing or unknown `action`<br>Codes: 409 → `conflict`; 400 → `validation_failed`, or `invalid_request` for an Unreadable_Body | Envelope only |
| 11 | `DELETE /api/payroll/payslips/[id]/status` | — | yes | — | — | 404 NO_PAYSLIP → `not_found`<br>409 `يمكن حذف المسودات فقط` → `conflict` | Envelope only |
| 12 | `GET /api/payroll/weeks/[weekStart]` | — | yes | — | — | 400 `vendorId مطلوب`; `readWeekStart` · `week_start` → `validation_failed` | Envelope only |
| 13 | `GET /api/payroll/weeks/[weekStart]/payout-sheet` | — | yes | — | — | 400 `vendorId مطلوب`; `readWeekStart` · `week_start` → `validation_failed` | Envelope only. The CSV response stays |
| 14 | `POST /api/portal/login` | JSON | no | `unauthorizedCode: 'invalid_credentials'` | 4 | 403 ORIGIN → `forbidden_origin`<br>400* `اكتب اسم المستخدم وكلمة المرور` → `invalid_request`, or `validation_failed` for an object<br>404 `الصفحة غير موجودة` → `not_found`<br>429 RATE → `rate_limited`<br>401 `اسم المستخدم أو كلمة المرور غير صحيحة.` → `invalid_credentials` | Envelope only |
| 15 | `POST /api/portal/logout` | — | no | — | — | 403 ORIGIN → `forbidden_origin` | Envelope only |
| 16 | `POST /api/portal/password` | JSON | no | — | 4 | 403 ORIGIN → `forbidden_origin`<br>401 SESSION, today with `code: session` → `session`<br>400* `اكتب كلمة المرور الحالية` · `current_password`; `portalPasswordError` · `new_password`; `اختر كلمة مرور مختلفة عن الحالية` · `new_password` → `validation_failed`, or `invalid_request` for an Unreadable_Body<br>429 RATE → `rate_limited`<br>400 `كلمة المرور الحالية غير صحيحة` · `current_password` → `validation_failed`<br>404 NO_ACCOUNT → `not_found` | Envelope only |
| 17 | `PATCH /api/portal/payout-method` | JSON | no | — | 4 | 403 ORIGIN → `forbidden_origin`<br>401 SESSION, today with `code: session` → `session`<br>400* `readPayoutInput`: INVALID · `payout_method` for every Unreadable_Body → `invalid_request`; `اختر طريقة القبض` · `payout_method` and the `payout_account` messages → `validation_failed`<br>404 NO_ACCOUNT → `not_found` | Envelope only |
| 18 | `GET /api/portal/subscriptions` | — | no | — | — | 401 SESSION, today with `code: session` → `session` | Envelope only |
| 18 | `POST /api/portal/subscriptions` | JSON | no | — | 4 | 403 ORIGIN → `forbidden_origin`<br>401 SESSION, today with `code: session` → `session`<br>400* `الخدمة مطلوبة` · `service_id`; 400 `إجراء غير معروف` → `validation_failed`, or `invalid_request` for an Unreadable_Body<br>404 `الخدمة غير موجودة`, `الاشتراك غير موجود` → `not_found`<br>409 `هذه الخدمة غير متاحة حاليًا`, `أنت مشترك بالفعل في هذه الخدمة`, `لا يوجد اشتراك نشط في هذه الخدمة` → `conflict` | Envelope only |
| 19 | `GET /api/projects` | — | yes | — | — | 400 `vendorId مطلوب` → `validation_failed` | Envelope only |
| 19 | `POST /api/projects` | JSON | yes | — | 4 | 404 NO_VENDOR, also for every Unreadable_Body → `not_found`<br>400 `readProjectInput` · `name`, `client_name`, or `default_terms.<key>`; `يوجد مشروع بهذا الاسم بالفعل` · `name` → `validation_failed` | Envelope only |
| 20 | `PATCH /api/projects/[id]` | JSON | yes | — | 3 | 404 NO_PROJECT → `not_found`<br>400* INVALID for every Unreadable_Body except an array → `invalid_request`<br>400 `readProjectInput`, then `readPayTerms` · `default_terms…`; `يوجد مشروع بهذا الاسم بالفعل` · `name` → `validation_failed` | Behavior change 5: an array gets the 400* instead of 200 |
| 21 | `POST /api/projects/[id]/branches` | JSON | yes | — | 4 | 404 NO_PROJECT → `not_found`<br>400* `readBranchInput`: INVALID · `name` for every Unreadable_Body → `invalid_request`; the other messages · `name`, `zone_id`, or `terms_override.<key>` → `validation_failed`<br>400 `المنطقة غير موجودة` · `zone_id`; `يوجد فرع بهذا الاسم في المشروع` · `name` → `validation_failed` | Envelope only |
| 22 | `GET /api/services` | — | yes | — | — | 400 `vendorId مطلوب` → `validation_failed` | Envelope only |
| 22 | `POST /api/services` | JSON | yes | — | 4 | 404 NO_VENDOR, also for every Unreadable_Body → `not_found`<br>400 `readServiceInput` · `name`, `description`, or `weekly_fee_piasters`; `توجد خدمة بهذا الاسم بالفعل` · `name` → `validation_failed` | Envelope only |
| 23 | `PATCH /api/services/[id]` | JSON | yes | — | 3 | 404 `الخدمة غير موجودة` → `not_found`<br>400* INVALID for every Unreadable_Body except an array → `invalid_request`<br>400 `readServiceInput`; `توجد خدمة بهذا الاسم بالفعل` · `name` → `validation_failed` | Behavior change 5: an array gets the 400* instead of 200 |
| 24 | `POST /api/supervisors` | JSON | yes | — | 2, 5 | 400* INVALID for no body, an empty body, or non-JSON → `invalid_request`<br>400 `اكتب اسم المشرف` without a `vendorId` or with a name under 3 characters, today also for an array or primitive → `validation_failed`<br>400 `رقم موبايل مصري غير صحيح` → `validation_failed`<br>Today `null`, or a `name` or `phone` that is not a string, crashes with an empty 500 | Behavior change 5: every Unreadable_Body gets 400* INVALID (R11.5); a `name` or `phone` that is not a string gets the 400 of a missing value (R11.6) |
| 25 | `DELETE /api/supervisors/[id]` | — | yes | — | — | None: 200 for every ID | `x-request-id` only |
| 26 | `POST /api/track` | JSON | no | `unauthorizedCode: 'invalid_credentials'` | 2, 5 | 400* INVALID for no body, an empty body, or non-JSON → `invalid_request`<br>400 `كود التقديم ورقم الهاتف وكلمة المرور مطلوبة` for a missing, empty, or whitespace-only code or phone, or a missing or empty password, today also for an array or primitive → `validation_failed`<br>429 RATE → `rate_limited`<br>401 `البيانات غير متطابقة. تأكد من الكود ورقم الهاتف وكلمة المرور.` → `invalid_credentials`<br>Today `null`, or a `code` or `phone` that is not a string, crashes with an empty 500 | Behavior change 5: every Unreadable_Body gets 400* INVALID (R11.5); a `code` or `phone` that is not a string gets the 400 of a missing value (R11.6) |
| 27 | `POST /api/track/documents` | Multipart | no | — | reader | 403 ORIGIN → `forbidden_origin`<br>413 `حجم الملف أكبر من 8 ميجابايت` → `payload_too_large`<br>400* INVALID → `invalid_request`<br>401 SESSION, today with `code: session` → `session`<br>409 `لا يمكن رفع مستندات لطلب مغلق` → `conflict`<br>UPLOAD, coded as in file 2 | Envelope only |
| 28 | `PATCH /api/vendors/[id]` | JSON | yes | — | 2 | 404 `Vendor not found` (KW, R21.17) → `not_found`<br>Today no body, an empty body, or non-JSON crashes with an empty 500; `null`, a number, or a boolean gives 200 with the Vendor unchanged (404 for an unknown ID); an array or string gives 200 and adds the keys `0`, `1`, … to the Vendor | Behavior change 5: every Unreadable_Body gets 400* INVALID before the Vendor lookup (R11.5). Objects stored as sent (KW, R21.18) |
| 29 | `POST /api/zones` | JSON | yes | — | 2 | Today no body, an empty body, non-JSON, or `null` crashes with an empty 500; an array or primitive gives 200 and stores a zone with empty values; an object gives 200 and is stored as sent (KW, R22.6) | Behavior change 5: every Unreadable_Body gets 400* INVALID (R11.5). Objects unchanged (KW) |
| 30 | `DELETE /api/zones/[id]` | — | yes | — | — | None: 200 for every ID | `x-request-id` only |

**Codes that the table pins for C6.**

- 401: outside `POST /api/portal/login` and `POST /api/track`, only `POST /api/portal/password`, `PATCH /api/portal/payout-method`, `GET` and `POST /api/portal/subscriptions`, and `POST /api/track/documents` answer 401, each with SESSION and only without a Valid_Portal_Session or a valid Tracking_Session. This is the fact behind `session` in R7.9 and R10.6.
- 403: only the 8 handlers with the Request_Guard check answer 403, each with ORIGIN right after `isSameOriginRequest` (R7.12): `POST /api/applicants`, `POST /api/applicants/[id]/documents`, `POST /api/track/documents`, and the 5 portal handlers other than `GET /api/portal/subscriptions`. `POST /api/track`, `GET /api/portal/subscriptions`, and the Staff_Handlers other than `POST /api/applicants/[id]/documents` have no origin check today and get none.
- 409: only `POST /api/applicants` passes the duplicate marker; every other 409 gets `conflict` (R7.11, R7.15, R10.7).
- Statuses: the handlers answer 400, 401, 403, 404, 409, 413, 415, 429, and 507, and the library outcomes 400, 404, 409, 413, 415, and 507. All are in the Error_Code_Catalog, so no route response raises `InvalidErrorResponse` (R7.6). 500 comes only from the wrapper.

**Answers to an Unreadable_Body (R11.1, R11.2, R7.7).** C9 rule 4 leaves these answers to C10. They are also the expected values of the Property_Tests of R22.3. "Before" lists the checks that answer first and keep doing so.

| JSON_Body_Handler | Before | Answer after this feature | Today |
|---|---|---|---|
| `POST /api/applicants/[id]/notes` | — | 400 INVALID, `invalid_request` | 500 for no body, empty, non-JSON, or `null`; 200 for arrays and primitives |
| `POST /api/applicants/[id]/portal-account` | 404, 409 | 400 `اسم المستخدم مطلوب`, `invalid_request` | Same status, message, and field |
| `PATCH /api/applicants/[id]/status` | — | 400 INVALID for no body, empty, non-JSON, or `null`; 400 `مرحلة غير معروفة` for arrays and primitives; both `invalid_request` | Same |
| `PATCH /api/applicants/[id]/supervisor` | — | 400 INVALID, `invalid_request` | 200 for arrays and primitives, supervisor cleared |
| `PATCH /api/applicants/[id]/work` | 404 | 400 INVALID, `invalid_request` | 200 for arrays |
| `PATCH /api/branches/[id]` | 404, 404 | 400 INVALID, `invalid_request` | 200 for arrays |
| `PUT /api/payroll/payslips` | — | 400 INVALID · `applicant_id`, `invalid_request` | Same |
| `PATCH /api/payroll/payslips/[id]/status` | 404, 404 | 400 `إجراء غير معروف`, `invalid_request` | Same |
| `POST /api/portal/login` | 403 | 400 `اكتب اسم المستخدم وكلمة المرور`, `invalid_request` | Same |
| `POST /api/portal/password` | 403, 401 | 400 `اكتب كلمة المرور الحالية` · `current_password`, `invalid_request` | Same |
| `PATCH /api/portal/payout-method` | 403, 401 | 400 INVALID · `payout_method`, `invalid_request` | Same |
| `POST /api/portal/subscriptions` | 403, 401 | 400 `الخدمة مطلوبة` · `service_id`, `invalid_request` | Same |
| `POST /api/projects` | — | 404 NO_VENDOR, `not_found` | Same |
| `PATCH /api/projects/[id]` | 404 | 400 INVALID, `invalid_request` | 200 for arrays |
| `POST /api/projects/[id]/branches` | 404 | 400 INVALID · `name`, `invalid_request` | Same |
| `POST /api/services` | — | 404 NO_VENDOR, `not_found` | Same |
| `PATCH /api/services/[id]` | 404 | 400 INVALID, `invalid_request` | 200 for arrays |
| `POST /api/supervisors` | — | 400 INVALID, `invalid_request` | 500 for `null`; 400 `اكتب اسم المشرف` for arrays and primitives |
| `POST /api/track` | — | 400 INVALID, `invalid_request` | 500 for `null`; 400 `كود التقديم ورقم الهاتف وكلمة المرور مطلوبة` for arrays and primitives |
| `PATCH /api/vendors/[id]` | — | 400 INVALID, `invalid_request` | 500 for no body, empty, or non-JSON; 200, or 404 for an unknown ID, for `null`, arrays, and primitives |
| `POST /api/zones` | — | 400 INVALID, `invalid_request` | 500 for no body, empty, non-JSON, or `null`; 200 for arrays and primitives |

The 404 of `POST /api/projects` and `POST /api/services` stays: these handlers check `vendorId` first, and a 404 is a 4xx (R11.1, R11.2, R10.1). The fields of `PUT /api/payroll/payslips`, `PATCH /api/portal/payout-method`, `POST /api/portal/password`, `POST /api/portal/subscriptions`, and `POST /api/projects/[id]/branches` stay, because their Baseline_Responses have them (R10.1); only the six handlers of R11.5 must answer without a field.

**Property reads of JSON object bodies (R11.3).** C9 rule 5 leaves this check to C10. After the R11.6 fixes, no JSON type in any property makes a handler throw. The "Properties read" column is also the input of the R22.3 generator for wrongly typed properties.

| JSON_Body_Handler | Properties read | Why no JSON type throws |
|---|---|---|
| `POST /api/applicants/[id]/notes` | `authorType`, `authorId`, `authorName`, `message`, `isPublic` | Stored as sent; nothing calls a method on them (KW, R22.6) |
| `POST /api/applicants/[id]/portal-account` | `username` | `typeof === 'string'` before `normalizeUsername` |
| `PATCH /api/applicants/[id]/status` | `status` | `PIPELINE_ORDER.includes` accepts any value |
| `PATCH /api/applicants/[id]/supervisor` | `supervisorId` | `\|\| null`, then stored |
| `PATCH /api/applicants/[id]/work` | `zone_id`, `branch_id`, `payout_method`, `payout_account` | `in` on an object, `typeof` checks, `readPayoutInput` |
| `PATCH /api/branches/[id]` | `is_active`, `name`, `zone_id`, `terms_override` | `typeof`, `Object.keys`, `readBranchInput` (`readText`, `readPayTerms` with `isRecord`, `readAmount`, `readBoolean`) |
| `PUT /api/payroll/payslips` | `applicant_id`, `week_start`, `days`, `extras`, `refresh_terms` | `readPayslipWeekInput` (`isRecord`, `Array.isArray`, `typeof`, `readCount`, `readAmount`, `readText`); `=== true` |
| `PATCH /api/payroll/payslips/[id]/status` | `action`, `method`, `account`, `reference`, `reason` | `switch` with strict comparison, `isPayoutMethod`, `typeof === 'string'` before `.trim()` |
| `POST /api/portal/login` | `slug`, `username`, `password` | `typeof === 'string'` |
| `POST /api/portal/password` | `current_password`, `new_password` | `typeof === 'string'` |
| `PATCH /api/portal/payout-method` | `payout_method`, `payout_account` | `readPayoutInput` |
| `POST /api/portal/subscriptions` | `service_id`, `action` | `typeof`, strict comparison |
| `POST /api/projects` | `vendorId`, `name`, `client_name`, `default_terms` | `typeof`, `readProjectInput` |
| `PATCH /api/projects/[id]` | `is_active`, `name`, `client_name`, `default_terms` | `typeof`, `Object.keys`, `readProjectInput`, `readPayTerms` |
| `POST /api/projects/[id]/branches` | `name`, `zone_id`, `terms_override` | `readBranchInput` |
| `POST /api/services` | `vendorId`, `name`, `description`, `weekly_fee_piasters` | `typeof`, `readServiceInput` |
| `PATCH /api/services/[id]` | `is_active`, `name`, `description`, `weekly_fee_piasters` | `typeof`, `Object.keys`, `readServiceInput` |
| `POST /api/supervisors` | `vendorId`, `name`, `phone`, `email` | `stringProperty` for `name` and `phone`, whose `.trim()` throws today (R11.6); `vendorId` is tested for truthiness and stored with `email` as sent |
| `POST /api/track` | `code`, `phone`, `password` | `stringProperty` for `code` and `phone`, whose `.trim()` and `.replace()` throw today (R11.6); `password` keeps today's truthiness test and strict `!==` comparison |
| `PATCH /api/vendors/[id]` | The whole object | Spread into the Vendor (KW, R21.18) |
| `POST /api/zones` | `vendorId`, `zoneName` | Stored as sent (KW, R22.6) |

A crash that this audit missed would become a 500 envelope (C7), which `malformed-bodies.test.ts` reports.

**The six handlers of R11.5.** Each starts with `readJsonObject` and answers `null` with `invalidBody()` (C9 rule 2). The rest is today's code. The `as` casts give the values the types that the `any` of `req.json()` gave them, so JSON objects are still stored as sent.

```ts
// src/app/api/zones/route.ts (KW: stored as sent, R22.6)
export const POST = withApiRoute(async (req) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const zone = await addZone(body.vendorId as string, body.zoneName as string);
  return NextResponse.json(zone);
});

// src/app/api/applicants/[id]/notes/route.ts (KW: stored as sent, R22.6); GET only gets the wrapper
type NoteBody = { authorType: ApplicantNote['author_type']; authorId: string; authorName: string; message: string; isPublic: boolean };
export const POST = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const { authorType, authorId, authorName, message, isPublic } = body as NoteBody;
  const note = await addNote(params.id, authorType, authorId, authorName, message, isPublic);
  return NextResponse.json(note);
});

// src/app/api/vendors/[id]/route.ts (KW: English 404, R21.17; stored as sent, R21.18)
export const PATCH = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const updated = await updateVendor(params.id, body as Partial<Vendor>);
  if (!updated) return notFound('Vendor not found');
  return NextResponse.json(updated);
});

// src/app/api/applicants/[id]/supervisor/route.ts (KW: English 404; any supervisorId value is stored)
export const PATCH = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const updated = await assignSupervisor(params.id, (body.supervisorId || null) as string | null);
  if (!updated) return notFound('Not found');
  return NextResponse.json(withoutCredentials(updated));
});
```

`POST /api/track` and `POST /api/supervisors` also read their string properties through `stringProperty` (C9 rule 5), so a value of another JSON type reads as absent and gets the 400 of a missing value, without a field (R11.6). The 400 still comes before the Failure_Limiter check of the track route, so these requests count no failure (R11.7).

```ts
// src/app/api/track/route.ts
export const POST = withApiRoute(async (req) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const rawCode = stringProperty(body, 'code');
  const rawPhone = stringProperty(body, 'phone');
  const code = normalizeCode(rawCode ?? '');
  const phone = normalizeEgyptianMobile(rawPhone ?? '');
  const password: unknown = body.password ?? ''; // as today: any JSON type, compared with !==
  if (!rawCode?.trim() || !rawPhone?.trim() || !password) {
    return badRequest('كود التقديم ورقم الهاتف وكلمة المرور مطلوبة');
  }
  const ip = clientIp(req);
  if (perCode.isBlocked(code) || perIp.isBlocked(ip)) {
    return errorResponse(429, 'محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.');
  }
  const applicant = await getApplicantByCode(code);
  if (!applicant || !phone || applicant.phone !== phone || applicant.password_hash !== password) {
    perCode.recordFailure(code);
    perIp.recordFailure(ip);
    return errorResponse(401, 'البيانات غير متطابقة. تأكد من الكود ورقم الهاتف وكلمة المرور.');
  }
  // reset, supervisor, public notes, TrackedApplicant, document views, and token: unchanged
}, { unauthorizedCode: 'invalid_credentials' });

// src/app/api/supervisors/route.ts
export const POST = withApiRoute(async (req) => {
  const body = await readJsonObject(req);
  if (!body) return invalidBody();
  const name = (stringProperty(body, 'name') ?? '').trim().replace(/\s+/g, ' ');
  const phone = normalizeEgyptianMobile(stringProperty(body, 'phone') ?? '');
  if (!body.vendorId || name.length < 3) return badRequest('اكتب اسم المشرف');
  if (!phone) return badRequest('رقم موبايل مصري غير صحيح');
  const supervisor = await addSupervisor(body.vendorId as string, name, phone, body.email as string | undefined);
  return NextResponse.json(supervisor, { status: 201 });
});
```

`stringProperty` reads own properties only. For the names it reads (`code`, `phone`, `name`), that equals today's property access, because `Object.prototype` has none of them. A non-string `password` keeps today's handling, because R11.6 names only `code` and `phone`: `0`, `false`, or `null` gets the 400 of a missing value, and any other non-string fails the strict comparison and gets the 401, counted by both Failure_Limiters, as today.

**The three Multipart_Handlers.** Each keeps its `try` around `readMultipartForm`. `BodyTooLarge` gives the route's 413, and every other error, which is an `UnreadableBody` after C9, gives `invalidBody()`, so the code comes from the recorded body state: `invalid_request` for a wrong `content-type` at any size, a stream error, or an unparseable form, and `payload_too_large` for the 413 (R11.4, R19.4).

```ts
let form: FormData;
try {
  form = await readMultipartForm(req, MAX_UPLOAD_BYTES + 64 * 1024);
} catch (error) {
  if (error instanceof BodyTooLarge) return errorResponse(413, 'حجم الملف أكبر من 8 ميجابايت');
  return invalidBody();
}
```

| Route_Handler | Size limit | 413 for the body | File checks | 507 |
|---|---|---|---|---|
| `POST /api/applicants` | 33,816,576 bytes: `4 × MAX_UPLOAD_BYTES + 256 KiB` | `حجم الملفات المرفقة أكبر من المسموح`, no field | In the route, per document: `UploadRejected` `tooLarge` → 413, any other code → 415, message `<label>: <UPLOAD_ERROR_MESSAGES[code]>`, field `doc_<type>`. An empty part counts as missing, so `empty` does not occur here | `hasRoomFor(totalBytes)` after every document is checked and before any is stored: 507 `UPLOAD_ERROR_MESSAGES.storageFull`, no field |
| `POST /api/applicants/[id]/documents` | 8,454,144 bytes: `MAX_UPLOAD_BYTES + 64 KiB` | `حجم الملف أكبر من 8 ميجابايت`, no field | `uploadApplicantDocument` (unchanged): `tooLarge` → 413, any other code (`type`, `empty`, `invalid`) → 415, message `UPLOAD_ERROR_MESSAGES[code]`, no field | `StorageFull` from `putFile` → 507, no field |
| `POST /api/track/documents` | 8,454,144 bytes | `حجم الملف أكبر من 8 ميجابايت`, no field | As the row above | As the row above |

The rewrite of `UploadRejected` (C9) keeps `code` as an own property, so both mappings work unchanged. The form read stays the first step after the origin check, before the Applicant lookup of `POST /api/applicants/[id]/documents` and before the session check of `POST /api/track/documents`, which reads the `token` from the form (R19.27). `POST /api/applicants` keeps its R19.17 order, and its `catch` around the store still deletes the stored files before it rethrows, so a 500 leaves no file and no Applicant (R19.17).

**`GET /api/files/[fileId]`.** The only route with `{ errors: 'plain_text' }`. The wrapper never finalizes its responses, so `refuse()` keeps its 403 and 404 bodies, `text/plain; charset=utf-8`, and `BASE_HEADERS`, and the file response keeps its headers and bytes; each gains only `x-request-id` (R7.13). An Unexpected_Error, such as a Configuration_Error from `verifyFileSignature`, gets the plain-text 500 of C7 (R8.2). The Error_Log_Entry of a 403 or 404 has no `code` or `field` (C8). `export const dynamic = 'force-dynamic'` stays.

```ts
export const GET = withApiRoute(
  async (req, { params }: RouteContext<{ fileId: string }>) => {
    // unchanged: refuse(403, …), refuse(404, …), or the file Response
  },
  { errors: 'plain_text' },
);
```

**Portal routes.** The six handlers under `/api/portal/` keep their cookie handling. `setPortalCookie` runs on the 200 of login and password change, and `clearPortalCookie` on the 200 of logout; no error response sets a cookie, before or after (R20.18). The wrapper adds `x-request-id` with `headers.set`, which keeps every `Set-Cookie` (C7). The `secure` flag now follows Runtime_Mode inside `src/lib/portal/session.ts` (C2), so the three cookie-setting routes need no change for R20.2. `readPortalApplicant` and the Failure_Limiter calls stay in place and in order (R20.3, R20.6, R20.7, R20.13, R20.14). The 401s of the password, payout-method, and subscriptions routes get `session` by default, and login gets `invalid_credentials` from its option.

**Known_Weak_Behaviors that stay.** C15 names each pinning test with the label of R22.4.

| Behavior | Route_Handler | Pinned by |
|---|---|---|
| English 404 `Not found` | `PATCH /api/applicants/[id]/status` | R19.30 |
| English 404 `Not found`; any `supervisorId` value is stored, without a check that the supervisor exists or works for the Vendor | `PATCH /api/applicants/[id]/supervisor` | Kept by R10.1 and R10.5 |
| English 404 `Vendor not found`; every top-level property of a JSON object stored as sent | `PATCH /api/vendors/[id]` | R21.17, R21.18 |
| JSON objects stored without validation | `POST /api/zones`, `POST /api/applicants/[id]/notes` | R22.6 |
| `vendorId` and `email` stored as sent, of any JSON type | `POST /api/supervisors` | Kept by R10.5 |
| Tracking_Password stored and compared in plain text | `POST /api/applicants`, `POST /api/track` | R19.18 (Task 5) |
| 200 without sign-in | All 27 Staff_Handlers | R22.5 |
| 200 for an unknown ID; internal notes returned | `DELETE /api/zones/[id]`, `DELETE /api/supervisors/[id]`, `GET /api/applicants/[id]/notes` | Kept by R10.5 |
| Failure_Limiter counts are lost when the process restarts | `POST /api/portal/login`, `POST /api/portal/password`, `POST /api/track` | R22.7 |

**Completion checklist.** The migration is complete when every item holds.

| # | Item | Enforced by |
|---|---|---|
| 1 | Every Route_Handler is exported as `export const <METHOD> = withApiRoute(<handler>)` or `withApiRoute(<handler>, <options>)`; no route file has `export function <METHOD>`, `export { … as <METHOD> }`, or a re-export of a method | `route-migration.test.ts` |
| 2 | The options match the inventory: `{ errors: 'plain_text' }` only in the files route, `{ unauthorizedCode: 'invalid_credentials' }` only in the login and track routes, and none elsewhere | `route-migration.test.ts`; `error-code-usage.test.ts` (C6) for the second |
| 3 | No route file reads a body except through `readJson`, `readJsonObject`, or `readMultipartForm`: no `req.json()`, `req.text()`, `req.formData()`, `req.arrayBuffer()`, `req.blob()`, or `req.body` | `body-reader-usage.test.ts` (C9) |
| 4 | Each handler calls the reader of its kind exactly once: `readJson` or `readJsonObject` for a JSON_Body_Handler (`readJsonObject` for the six of R11.5), `readMultipartForm` inside a `try` for a Multipart_Handler, none for the others | `route-migration.test.ts` |
| 5 | No JSON_API_Route file builds an error body by hand: no `NextResponse.json` or `Response.json` call whose first argument is an object literal with an `error` property, plain or shorthand; no `status` property with a numeric literal from 400 to 599; `new Response(` only in the files route and `new NextResponse(` only in the payout-sheet route | `route-migration.test.ts` |
| 6 | Every numeric literal passed as the first argument of `errorResponse` is a status of the Error_Code_Catalog | `route-migration.test.ts` |
| 7 | The duplicate marker appears only in `src/app/api/applicants/route.ts` | `error-code-usage.test.ts` (C6) |
| 8 | All 30 route files load in the Test_Runner; no helper runs when a file is imported | The import of every route file by the Route_Tests (R15.1) |
| 9 | Every response of the 37 handlers has `x-request-id`, and every 400 to 599 JSON response is an envelope whose `request_id` equals it | Route_Tests (R6.5, R22.2) |
| 10 | `npm run typecheck` and `npm run lint` pass | CI_Pipeline and `verify` (C11, C12) |

`src/lib/http/__tests__/route-migration.test.ts` (unit) parses each route file with `ts.createSourceFile` from the installed `typescript` package (5.5.4, a devDependency), so comments and string contents never match, and walks the syntax tree. It finds the route files with a recursive read of `src/app/api` and requires the set of (file, method) pairs it finds to equal the inventory in `src/test/routes/inventory.ts`. The inventory holds the rows of the Route_Handler table: path, method, body kind, Staff_Handler, and options. The test also pins today's counts of the inventory (37 handlers, 21 JSON, 3 multipart, 27 Staff_Handlers); a change to the routes updates the inventory and these counts in the same commit. A new route therefore fails the scan until it is wrapped and listed, which also brings it into the Property_Tests of R22.3. Each violation names the file and the line.

**Behavior per Runtime_Mode.** The same in every mode. The mode-dependent parts sit in other components: the cookie `secure` flag (C2), signing (C4), and the rethrow in a Production_Build (C7).

**Criterion → mechanism.** The criteria of Requirements 7, 10, and 11 that depend on the per-route migration. R6.5, R8.1, R8.2, and R9.2 hold for a handler once it is wrapped (C7); checklist item 1 covers that.

| Criterion | Per-route mechanism | Checked by |
|---|---|---|
| R7.1 | All 37 handlers are wrapped, so every 400 to 599 response of the 36 JSON_API_Route handlers leaves as an envelope; the handlers build their error responses with the helpers | `route-migration.test.ts`; the envelope assertions of every Route_Test file (R22.2) |
| R7.2, R10.4 | Calls pass only the message, the field, and the duplicate marker. Today's extra `code` values (`session` on 401s, `duplicate` on the duplicate 409) come back from `codeFor` | `portal.test.ts`, `portal-subscriptions.test.ts`, `tracking.test.ts`, `applications.test.ts` |
| R7.3, R10.2 | Each call passes a field exactly where today's body has one; `invalidBody()` and the R11.6 answers pass none | Every Route_Test file |
| R7.6 | Only catalog statuses (codes pinned above) | `route-migration.test.ts`; Route_Tests |
| R7.7, R7.8 | Every JSON_Body_Handler reads its body through `readJson` or `readJsonObject` before its first check that can answer 400; the Multipart_Handlers read through `readMultipartForm`; the other handlers read no body, so their 400s get `validation_failed` | `body-reader-usage.test.ts`, `route-migration.test.ts`, `malformed-bodies.test.ts`, every Route_Test file |
| R7.9, R10.6 | Default `unauthorizedCode`; the 401 inventory above | `portal.test.ts`, `portal-subscriptions.test.ts`, `tracking.test.ts` |
| R7.10 | `{ unauthorizedCode: 'invalid_credentials' }` on `POST /api/portal/login` and `POST /api/track` | `error-code-usage.test.ts`, `route-migration.test.ts`, `portal.test.ts`, `tracking.test.ts` |
| R7.11, R7.15, R10.7 | `duplicate: true` only on the duplicate 409 of `POST /api/applicants` | `error-code-usage.test.ts`, `applications.test.ts`, and the Route_Test of each other 409 |
| R7.12 | Each of the 8 origin checks answers `errorResponse(403, 'طلب غير مسموح')`; no other 403 exists | `applications.test.ts`, `applicant-documents.test.ts`, `tracking.test.ts`, `portal.test.ts`, `portal-subscriptions.test.ts` |
| R7.13 | `{ errors: 'plain_text' }` and the unchanged `refuse` | `files.test.ts` |
| R10.1 | Statuses, messages, fields, and check order as today (migration rules 2 to 4) | Every Route_Test file, which pins each answer of the Route_Handler table |
| R10.5 | Success responses keep their code: the same `NextResponse.json` calls, the CSV, the file bytes, and the cookies | Every Route_Test file compares the status, body, and headers of the success responses |
| R11.1, R11.2 | The answers to an Unreadable_Body (table above) | `malformed-bodies.test.ts` (Property_Tests of R22.3 and R22.8) and the per-route files |
| R11.3 | The property-read audit; `stringProperty` in the track and supervisors routes | `malformed-bodies.test.ts` |
| R11.4 | The `catch` of the 3 Multipart_Handlers answers `invalidBody()` for every error except `BodyTooLarge` | `applications.test.ts`, `applicant-documents.test.ts`, `tracking.test.ts`, `malformed-bodies.test.ts` |
| R11.5 | `readJsonObject`, then `invalidBody()`, as the first step of the six handlers | `malformed-bodies.test.ts`, `vendor-settings.test.ts`, `applicant-management.test.ts`, `tracking.test.ts` |
| R11.6 | `stringProperty` for `code` and `phone` (track) and for `name` and `phone` (supervisors) | `tracking.test.ts`, `vendor-settings.test.ts`, `malformed-bodies.test.ts` |
| R11.7 | The body checks answer before any Repository write, Failure_Limiter record or reset, and file store; no check moves | `malformed-bodies.test.ts` compares the Repository and Failure_Limiter state before and after each malformed request |

**Tests.** The Route_Tests below call the wrapped handlers in-process (R15.2). C15 gives the full layout, the shared harness, R22.1 coverage, and R22.5.

| Test_File | Category | Route_Handlers | Checks |
|---|---|---|---|
| `src/lib/http/__tests__/route-migration.test.ts` | unit | All 37, statically | Checklist items 1, 2, and 4 to 6; the inventory equals the discovered handlers |
| `src/test/routes/applications.test.ts` | integration | `POST /api/applicants` | R19.1 to R19.18 with the order of R19.17; the duplicate 409 (R7.11, R10.7); R11.4 |
| `src/test/routes/applicant-documents.test.ts` | integration | `GET` and `POST /api/applicants/[id]/documents` | Each error of the two file-2 rows: 403, 413, 400, 404, and the UPLOAD outcomes, with their codes; R11.4 |
| `src/test/routes/applicant-management.test.ts` | integration | Both handlers of `…/notes`; `POST …/portal-account`; `PATCH …/status`, `…/supervisor`, `…/work` | R19.28 to R19.34; R22.6 for notes; R11.5 for notes and supervisor; the arrays of Behavior change 5 for work |
| `src/test/routes/tracking.test.ts` | integration | `POST /api/track`, `POST /api/track/documents` | R19.19 to R19.22 and R19.24 to R19.27 (R19.23 is in `rate-limits.test.ts`, C15); R7.10; R11.5 and R11.6 for track |
| `src/test/routes/files.test.ts` | integration | `GET /api/files/[fileId]` | R7.13 and R8.2; the 200 headers plus `x-request-id` |
| `src/test/routes/payroll.test.ts` | integration | The payroll handlers other than `PUT /api/payroll/payslips`, which `payroll-week-save.test.ts` (C15) covers | R17.1 to R17.16 and R17.25 to R17.27 for these handlers; each of their 400, 404, and 409 answers, with codes and fields; the CSV response unchanged |
| `src/test/routes/projects-services.test.ts` | integration | The handlers of `projects`, `projects/[id]`, `projects/[id]/branches`, `branches/[id]`, `services`, and `services/[id]` | Each error of files 8 and 19 to 23; the arrays of Behavior change 5 |
| `src/test/routes/vendor-settings.test.ts` | integration | `PATCH /api/vendors/[id]`, both zone handlers, both supervisor handlers | R21.16 to R21.18; R22.6 for zones; R11.5 and R11.6 for supervisors |
| `src/test/routes/portal.test.ts` | integration | Portal login, logout, password, and payout method | Requirement 20 except R20.6, R20.7, and R20.14 (in `rate-limits.test.ts`, C15); R7.10; the `session` 401s (R10.6) |
| `src/test/routes/portal-subscriptions.test.ts` | integration | `GET` and `POST /api/portal/subscriptions` | R21.4 to R21.15 |
| `src/test/routes/malformed-bodies.test.ts` | integration | The 21 JSON_Body_Handlers and the 3 Multipart_Handlers | R11.1 to R11.7 through the Property_Tests of R22.3 and R22.8, with the expected answers and the property lists of the two tables above |

### C11. CI pipeline (Requirement 12)

**Responsibility.** Run the six CI_Stages through the Npm_Scripts for every pull request and every push to `main`: one job on a pinned Linux runner, a read-only Job_Token, actions pinned by commit SHA, no configuration values, and one CI_Status_Check named `ci-pipeline`.

**Files.**

| File | Content |
|---|---|
| `.github/workflows/ci.yml` | The workflow below |
| `README.md` | "CI and branch protection" section (below) |

**Interface: `.github/workflows/ci.yml`.**

```yaml
# CI_Pipeline (design C11). One job, so one CI_Status_Check: ci-pipeline.
name: CI

on:
  pull_request:
    types: [opened, reopened, synchronize]
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  ci-pipeline:
    name: ci-pipeline
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    env:
      NEXT_TELEMETRY_DISABLED: '1'
    steps:
      - name: checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - name: setup-node
        uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version-file: .nvmrc
          package-manager-cache: false
      - name: install
        run: npm ci
      - name: lint
        run: npm run lint
      - name: type-check
        run: npm run typecheck
      - name: test
        run: npm test
      - name: build
        run: npm run build
      - name: production start check
        run: npm run check:production-start
```

The file keeps a plain YAML style that `ci-workflow.test.ts` checks line by line: two-space indentation, block mappings, flow sequences only for short lists, no anchors, aliases, or block scalars, and comments only on the first line and after `uses:` values.

**Action pins.** Read on 2026-11-06 from the GitHub REST API (`/repos/<owner>/<repo>/releases/latest`, then `/git/ref/tags/<tag>`; both tags point directly at commits). The implementation task reads them again before it commits the workflow. A later bump changes the SHA and the version comment together.

| Action | Release | Published | Commit | Source |
|---|---|---|---|---|
| `actions/checkout` | v7.0.1 | 2026-07-20 | `3d3c42e5aac5ba805825da76410c181273ba90b1` | [release v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) |
| `actions/setup-node` | v7.1.0 | 2026-10-08 | `949feb2413d6458794dcd2491c4babbbce0c15c1` | [release v7.1.0](https://github.com/actions/setup-node/releases/tag/v7.1.0) |

setup-node v7.1.0 runs on `node24` and declares `node-version-file` and `package-manager-cache` in its [action.yml](https://github.com/actions/setup-node/blob/949feb2413d6458794dcd2491c4babbbce0c15c1/action.yml). `package-manager-cache` defaults to `true`, which turns on caching only when `packageManager` or `devEngines.packageManager` in `package.json` names npm. checkout v7.0.1 defaults `token` to `github.token` and `persist-credentials` to `true` ([action.yml](https://github.com/actions/checkout/blob/3d3c42e5aac5ba805825da76410c181273ba90b1/action.yml)).

**Design choices.**

| Choice | Rationale |
|---|---|
| One job. The six CI_Stages are its steps, named `install`, `lint`, `type-check`, `test`, `build`, and `production start check` | One CI_Status_Check under a fixed name (R12.18). The build output stays in the job workspace for the start check (R12.4). The default `success()` condition skips the remaining steps after a failure, and the failed step shows under its CI_Stage name (R12.5) |
| No dependency cache: no `cache:` input, and `package-manager-cache: false` | With a cache, setup-node fails on a missing Lockfile before `npm ci` runs, so the failure would show at setup-node instead of the install stage (R12.6). The explicit `false` keeps this true if someone adds a `packageManager` field |
| `persist-credentials: false` | No step pushes, so the Job_Token is not written to `.git/config` |
| `pull_request` with its default activity types listed, and no branch or path filter | R12.1 asks for a run whatever the base branch and whatever files change |
| No `concurrency` group | Each event keeps its own run and outcome (R12.1, R12.2) |
| `NEXT_TELEMETRY_DISABLED: '1'` | Not a Config_Schema variable. Next.js already disables telemetry when it detects CI (`next/dist/telemetry/storage.js` lines 82 to 91 and 275 to 276); the setting makes that explicit |
| `runs-on: ubuntu-24.04` | A GA image label that names one OS version. `ubuntu-latest` points at the same image today and will move; `ubuntu-26.04` also exists ([runner images](https://github.com/actions/runner-images)) (R12.20) |

**Behavior.**

| Event or situation | Result |
|---|---|
| A pull request is opened or reopened, or a push updates its head branch, and it has no merge conflict | One run. The Tested_Commit is the merge commit `refs/pull/<n>/merge`, which checkout uses for `pull_request` events (R12.1) |
| The pull request has a merge conflict | No run, because GitHub creates no merge commit |
| A push updates `main` | One run on the tip of `main` after the push (R12.2) |
| The commit message of a push, or of the head commit of a pull request, holds `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]`, `[actions skip]`, or a `skip-checks: true` trailer | GitHub starts no run. A required check then stays "Pending", so the pull request cannot merge ([GitHub docs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs)) |
| A step exits with a non-zero code | GitHub skips the later steps, marks that step failed under its name, and fails the job and the CI_Status_Check (R12.5, R12.18) |
| The job runs for 20 minutes | GitHub cancels the job; the check gets a non-success conclusion (R12.15) |

**Network use.** R12.16 excludes failures caused by these services.

| Step | Downloads from |
|---|---|
| checkout | github.com |
| setup-node | The runner's tool cache, else the `actions/node-versions` manifest and nodejs.org, for Node.js 24.22.2 with npm 11.19.1 |
| install | registry.npmjs.org. The Lockfile records `@next/swc-linux-x64-gnu` (checked), so `npm ci` installs the native SWC binary and the build downloads none |
| build | fonts.googleapis.com and fonts.gstatic.com: `next/font/google` in `src/app/layout.tsx` (`IBM_Plex_Sans_Arabic`, `Inter`) downloads the fonts during `next build`, and a failed download fails the build |

lint, type-check, test, and production start check need no network: the tests are network-independent by R15.3, and the start check talks only to 127.0.0.1.

**README "CI and branch protection" (R12.17).** The section names the CI_Status_Check `ci-pipeline`, lists the stages, and gives the settings for `main` under Settings → Branches (a branch protection rule, or a ruleset with the same rules), with GitHub's English labels:

| Setting | Effect |
|---|---|
| Require a pull request before merging | Changes reach `main` only through pull requests |
| Require status checks to pass before merging, with `ci-pipeline` selected | A merge waits until `ci-pipeline` has passed for the latest commit of the pull request. The check can be selected after the workflow has run once |
| Require branches to be up to date before merging | The pull request branch must contain the tip of `main`, so the merge commit that CI tested is the one that lands |
| Do not allow bypassing the above settings | Administrators follow the same rules |

The section also lists the network services above and the skip-instruction behavior.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R1.4 | setup-node reads `node-version-file: .nvmrc` on every run; no step installs another npm |
| R12.1 | `pull_request` with `opened`, `reopened`, and `synchronize`, without filters; checkout uses the merge commit |
| R12.2 | `push` with `branches: [main]` |
| R12.3 | The install step runs `npm ci`; no other step installs packages; no dependency cache |
| R12.4 | Step order and commands as above; build and production start check share the job workspace |
| R12.5 | Default `success()` condition, no `continue-on-error`, no `if:`; step names are the CI_Stage names |
| R12.6 | `npm ci` requires an existing Lockfile and exits with an error when the Lockfile does not match `package.json` ([npm docs](https://docs.npmjs.com/cli/v11/commands/npm-ci)). Verified locally: without a Lockfile, `npm ci` stops with `EUSAGE` |
| R12.7 | `npm run lint` exits 1 on any warning or error (`--max-warnings 0`, C12) |
| R12.8 | `tsc` exits with code 2 on a type error (verified with TypeScript 5.5.4) |
| R12.9 | `run-tests.mjs` exits non-zero for a failed test, a Test_File that fails to load, and a run without tests (C12) |
| R12.10 | A non-zero exit of `npm run build` fails the build step |
| R12.11 | `check-production-start.mjs` exits 1 when a Start_Case fails (C13) |
| R12.12 | No `secrets.` expression; checkout and setup-node default to `github.token`, which is the Job_Token |
| R12.13 | Top-level `permissions: contents: read` and no job-level `permissions`. GitHub sets every permission that is not listed to none ([workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)) |
| R12.14 | Both `uses:` values are 40-character commit SHAs |
| R12.15 | `timeout-minutes: 20` on the only job |
| R12.16 | Exact Node.js from `.nvmrc` with its bundled npm, packages from the Lockfile, pinned actions and runner label, no cache, and the fixed default seed and clock of the tests (C14). Outcomes depend on the network only through the services above |
| R12.17 | README section above |
| R12.18 | One job, no matrix, a fixed `name: ci-pipeline` |
| R12.19 | The workflow sets only `NEXT_TELEMETRY_DISABLED`, writes no Env_File, and contains no Config_Schema variable name. `.gitignore` keeps Env_Files out of git, and `env-files.test.ts` fails the test stage of a commit that tracks one (C12). The start check generates its own values (C13) |
| R12.20 | `runs-on: ubuntu-24.04` |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/test/repo/ci-workflow.test.ts` | unit | Reads `ci.yml` as text, with CRLF read as LF, enforces the style rules above, and checks: the triggers without `branches-ignore`, `paths`, `paths-ignore`, or `tags` (R12.1, R12.2); one `npm ci`, no other install command (`npm install`, `npm i`, `yarn`, `pnpm`, `npx`, `corepack`), no `cache:`, and `package-manager-cache: false` (R12.3, R12.6); the step names and commands in order (R12.4), with no `if:` and no `continue-on-error` (R12.5); no `secrets.` (R12.12); exactly one `permissions:` key, at the top level, holding only `contents: read` (R12.13); every `uses:` value matches `^[\w.-]+/[\w.-]+(/[^@\s]+)?@[0-9a-f]{40}$` and has a `# v<major>.<minor>.<patch>` comment (R12.14); `timeout-minutes: 20` on the job (R12.15); one job named `ci-pipeline` without `strategy` (R12.18); no Config_Schema variable name, no `.env`, and only `NEXT_TELEMETRY_DISABLED` under `env:` (R12.19); `runs-on: ubuntu-24.04` (R12.20); `node-version-file: .nvmrc` and no `node-version:` (R1.4) |
| `src/test/repo/readme.test.ts` | unit | R12.17: the "CI and branch protection" section names `ci-pipeline`, "Require status checks to pass before merging", and "Require branches to be up to date before merging" |
| First pull request on GitHub | none | R12.1, R12.2, R12.5, and R12.18 on GitHub itself, once (task list). R12.15 relies on GitHub's `timeout-minutes` |

Assumption: the GitHub Default_Branch is `main`. The local repository's current branch is `main` and it has no remote yet; the last section of this document records the question.

### C12. npm scripts and local verification (Requirement 13)

**Responsibility.** One Npm_Script per CI_Stage, Test_Scripts with exact file sets, and `verify`. Every multi-step script is a Node.js launcher, so `cmd.exe` and `sh` run the same command lines, and every launcher ignores the configuration in the shell and in Env_Files.

**Files.**

| File | Role |
|---|---|
| `package.json` | The `scripts` block below |
| `tsconfig.typecheck.json` | Scope of `typecheck` |
| `.gitignore` | Ignores every Env_File and keeps `.env.example` |
| `scripts/run-tests.mjs` | Test_Script launcher: selection, one Test_Runner invocation, after-run checks |
| `scripts/verify.mjs` | Runs the five scripts in order |
| `scripts/lib/test-files.mjs` | Test_File discovery, category lines, the five Existing_Tests, glob escaping |
| `scripts/lib/test-reporter.mjs` | `node --test` reporter that writes the test counts as JSON lines |
| `scripts/lib/child-env.mjs` | Child-process environments for the Test_Runner and for Next.js processes (D9) |
| `scripts/lib/processes.mjs` | npm and Next.js CLI paths, spawning, process-tree stop, free ports; shared with C13 |
| `README.md` | "Scripts" section: what each script runs, the category line, how to run one Test_File, the `.next` caveat of `verify` |

Rules for `scripts/`: ES modules (`.mjs`); imports of Node.js built-ins and repository files only (R13.11); no top-level side effects in `scripts/lib/`. `child-env.mjs` imports `CONFIG_VARIABLES` from `src/lib/config/schema.ts`, so the variable list has one source. Node.js 24 loads that `.ts` file by type stripping (verified on 24.19.0 for a `.ts` import from an `.mjs` file, without a warning). The `.mjs` files are linted (R13.3) and not type-checked, because R13.2 covers TypeScript files.

**Interface: Npm_Scripts.**

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "next lint --max-warnings 0 --dir src --dir scripts --file next.config.js --file postcss.config.js --file tailwind.config.ts",
  "typecheck": "tsc -p tsconfig.typecheck.json",
  "test": "node scripts/run-tests.mjs test",
  "test:unit": "node scripts/run-tests.mjs unit",
  "test:integration": "node scripts/run-tests.mjs integration",
  "test:security": "node scripts/run-tests.mjs security",
  "test:payroll": "node scripts/run-tests.mjs payroll",
  "check:production-start": "node scripts/check-production-start.mjs",
  "verify": "node scripts/verify.mjs"
}
```

`dev`, `build`, and `start` stay as they are. `lint` gains `--max-warnings 0` (Behavior change 10): `next lint` 14.2.5 reports an error result when warnings exceed the maximum (`next/dist/lib/eslint/runLintCheck.js` line 210) and then exits 1. `test:payroll` changes from three folder patterns to the five Existing_Tests files (Behavior change 11). No script uses `&&`, environment assignments, quotes, or glob characters, and none needs arguments after `--`, which Windows PowerShell 5.1 can drop when it runs `npm.ps1` (R13.10).

**Lint scope (R13.3).** When `--dir` or `--file` is given, `next lint` lints only those paths, with the CLI's default extensions `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, and `.tsx` (`next/dist/bin/next` line 91, `next/dist/cli/next-lint.js` lines 30 and 55 to 66).

| Path | Covers |
|---|---|
| `--dir src` | Every JavaScript and TypeScript file under `src/`, Test_Files and the harness included |
| `--dir scripts` | The launchers and `scripts/lib/` |
| `--file next.config.js`, `--file postcss.config.js`, `--file tailwind.config.ts` | The root files that Node.js runs during `build`, `dev`, `start`, and `lint`. ESLint with the repository configuration reports 0 problems on them today (checked) |

`public/sw.js` runs in browsers, not Node.js, and stays out. ESLint skips files and folders whose names start with `.`; none exists under `src/` or `scripts/`, and `npm-scripts.test.ts` fails if one appears.

**Interface: `tsconfig.typecheck.json` (R13.2).**

```json
{
  "extends": "./tsconfig.json",
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules", ".next"]
}
```

The `include` is the one of `tsconfig.json` without `.next/types/**/*.ts`. TypeScript's `**` skips folders whose names start with `.` (verified: with `exclude: ["node_modules"]` only, `tsc --listFilesOnly` lists no file under `.next`), so `.kiro` and `.git` stay out of both configs, and `.next` enters `tsconfig.json` only through its explicit `.next/types/**/*.ts` entry. Every compiler option comes from `tsconfig.json`: `noEmit: true`, so no JavaScript, declaration, or source map file is written, and `incremental: true`, which writes `tsconfig.typecheck.tsbuildinfo` at the repository root, next to the config. The existing `*.tsbuildinfo` line of `.gitignore` keeps that file out of git. Verified with TypeScript 5.5.4 in a scratch folder: the build info lands there, and a type error in `.next/types/` fails `tsc -p tsconfig.json` with exit code 2 but not `tsc -p tsconfig.typecheck.json`. `next build` still checks the route types under `.next/types`, so the CI build stage covers them.

**Interface: `.gitignore` (R12.19, D9).** The secrets block becomes:

```text
# Secrets: no Env_File is committed; .env.example is the documented template
.env
.env.*
!.env.example
```

`.env.*` covers today's `.env.local` and `.env.*.local` lines, and also `.env.production`, `.env.development`, and `.env.test`, which Next.js loads and today's file does not ignore.

**Interface: `scripts/run-tests.mjs`.**

```text
node scripts/run-tests.mjs <test | unit | integration | security | payroll>
exit 0   every selected Test_File ran and reported at least one test, and none failed
exit 1   a test failed or timed out, a Test_File failed to load or reported no test, no Test_File matched,
         0 tests were reported, or (test only) a Route_Handler got no 2xx response (R22.1)
exit 2   unknown or extra arguments
```

```js
// scripts/lib/test-files.mjs
export const TEST_FILE_SUFFIX = '.test.ts';
export const CATEGORIES = ['unit', 'integration', 'security'];
/** First line of every Test_File except the Existing_Tests. A byte order mark and a CR are tolerated. */
export const CATEGORY_LINE = /^\uFEFF?\/\/ @test-category (unit|integration|security)\r?$/;
/** The Existing_Tests keep their bytes (R15.9), so their categories live here. */
export const EXISTING_TESTS = Object.freeze({
  'src/lib/payroll/__tests__/engine.test.ts': 'unit',
  'src/lib/payroll/__tests__/rules.test.ts': 'unit',
  'src/lib/payroll/__tests__/payout-sheet.test.ts': 'unit',
  'src/lib/__tests__/money.test.ts': 'unit',
  'src/lib/security/__tests__/password.test.ts': 'security', // Password_Module
});
export function discoverTestFiles(root) {}   // repository-relative POSIX paths, sorted by UTF-16 code units
export function categoryOf(root, file) {}    // { category } or { problem }
export function selectTestFiles(root, script) {} // { files, problems: [{ file, message }] }
export function globLiteral(file) {}         // a glob pattern that matches only `file`

// scripts/lib/test-reporter.mjs
/** node --test reporter: one JSON line per test:summary event and per failed top-level test. */
export default async function* testReporter(source) {}
export function readTestReport(reportFile, root) {} // { perFile: Map<file, tests>, failed: Set<file> }
```

**Test_File discovery (R13.4, R13.10).**

| Rule | Detail |
|---|---|
| Root | The repository root, the parent folder of `scripts/` |
| Walk | Every folder, including dot folders such as `.kiro` and `.github`, except folders named `node_modules` or `.next` at any depth, and `.git`. Excluding `.git` is an assumption: it holds git's object store, not working files |
| Links | Symbolic links and junctions are not followed, so the walk cannot loop or leave the repository |
| Match | File names that end with `.test.ts` |
| Order | Repository-relative paths with `/`, sorted by UTF-16 code units: the same list on Windows and Linux |
| Fixtures | Every `.test.ts` file in the repository is a Test_File and runs. A test that needs runnable fixture files writes them to a folder under `os.tmpdir()` (rule for C15) |

**Categories (R13.5, R13.6).**

| Test_File | Category |
|---|---|
| One of the five Existing_Tests | From `EXISTING_TESTS`: four unit, and `password.test.ts` security because it tests the Password_Module |
| Any other | Its first line: exactly `// @test-category unit`, `// @test-category integration`, or `// @test-category security` |
| Any other, without a valid first line | No category. `test` still runs the file (R13.4), no category script does, and `test-files.test.ts` fails with the file name (R13.6). The category scripts print such files as a warning, without changing their exit code |

Authors pick the category with R13.5's precedence: the first of security, integration, and unit that the file fits, and unit when none fits. Every Tests table of this document states the category of each file it adds; C15 does the same for its files.

| Script | Test_Files |
|---|---|
| `test` | Every discovered Test_File |
| `unit`, `integration`, `security` | The Test_Files of that category |
| `payroll` | The five `EXISTING_TESTS` paths. A missing one is reported by name, and the script exits 1 (R13.8) |

**Test_Runner invocation (R13.4).** One invocation per script: `process.execPath`, working folder at the repository root, `stdio: 'inherit'`, and the environment from `testRunnerEnv` (below).

```text
node --import <file URL of src/test/harness/setup.ts>
     --test --test-isolation=process --test-concurrency=2
     --test-timeout=60000 --test-force-exit
     --test-reporter=spec --test-reporter-destination=stdout
     --test-reporter=<file URL of scripts/lib/test-reporter.mjs> --test-reporter-destination=<temp folder>/report.jsonl
     <globLiteral(file) for each selected Test_File, in sorted order>
```

| Part | Why |
|---|---|
| `--import <setup.ts>` | Loads the harness of C14 in every test process. A preload passed with `--import` runs in each child process of process isolation (verified); on Node.js 24.19.0 it does not run in the parent runner process, which runs no test (verified in C14) |
| `--test-isolation=process`, `--test-concurrency=2` | Decision below |
| `--test-timeout=60000` | A test that hangs fails after 60 s as `testTimeoutFailure`, also inside a child process (verified), instead of holding the run until the 20-minute job limit. Contract with C14: the fixed clock replaces `Date`, not the timers that `node:test` uses for this limit |
| `--test-force-exit` | A Test_File that leaves a handle open, such as a listening server, otherwise keeps its child process and the run alive. Verified: still running after 8 s without the flag, finished after 0.8 s with it |
| Two reporters | `spec` for people, set explicitly so the output is the same on a terminal and in CI; the JSON reporter for the after-run checks. File URLs keep paths with spaces, such as `New folder`, intact (verified) |
| `globLiteral` | `node --test` treats each argument as a glob pattern. Verified on Node.js 24.19.0: `a/[id]/bracket.test.ts` matches nothing and the run exits 0 with 0 tests, and `g/@(e)/t.test.ts` matches nothing because of extglob syntax. Wrapping each `[`, `]`, `{`, `}`, `(`, `)`, `*`, and `?` in a class (`[[]`, `[]]`, `[(]`, and so on) matches the literal path (verified for `[id]`, `(group)`, `@(e)`, `!(n)`, `+(p)`, and `{x}`). `!`, `+`, and `@` stay unchanged, because `[!]` opens a negated class. A path that starts with `!` or `#` is refused with a message |
| Argument length | The command line stays far below the 32,767-character limit of Windows for the expected number of files; above 30,000 characters `run-tests.mjs` stops with a message instead of a truncated run |

**Decision: isolation and concurrency.** Measured on the developer machine with Node.js 24.19.0: 14 logical processors and 15.4 GB of memory, of which 0.5 GB was free while `next dev` ran; `node -e 0` took 140 ms, and a process that imports `next/server` took 490 ms and held 49 MB.

| Option | Memory | Time | Test independence (R15.6, R15.11) | Failure containment | Counts and coverage |
|---|---|---|---|---|---|
| Process isolation, default concurrency (`availableParallelism() - 1`, 13 here) | Up to 13 children of 50 to 150 MB: more than the free memory of the developer machine | Lowest wall time on many cores | Each Test_File starts in a fresh process | A crash or `process.exit` ends one file | Per-file summaries; coverage crosses processes |
| **Process isolation, concurrency 2 (chosen)** | The parent and 2 children, about 250 to 400 MB with the processes that tests spawn | Estimate for the 76 Test_Files of this design (C15 lists them): 0.3 to 0.8 s of start cost per file, so 11 to 30 s, plus about 30 s of test work on a 2- or 4-vCPU runner | A Test_File runs in the same kind of fresh process, with the same preload and environment, alone or in the suite, so no other file can change its result. Only the order of tests inside a file remains, which the per-test state reset of C14 covers | Same | Same |
| No isolation (`--test-isolation=none`) | One process, about 200 to 400 MB | Lowest CPU time; files run one at a time, because the runner fixes concurrency at 1 | All files share modules, `process.env`, timers, and globals, so a leak from one file can change another file's result | One crash or `process.exit` ends the run | No per-file summaries (verified); coverage in one process |

The fixed concurrency gives the same file set and exit code on every machine (R13.10), and results do not depend on file order or concurrency (R15.6). Tests inside one file run one after another unless the file asks for concurrency, so the per-test reset of C14 needs no coordination across files. C15 relies on process isolation: Route_Test files run in separate processes, so route coverage is collected through hit files (below).

`--test-global-setup` can also set the exit code of a run (verified), but `run-tests.mjs` already runs after the Test_Runner exits and owns the file list and the temporary folder, so the after-run checks live there.

**After-run checks.** The JSON reporter writes the `test:summary` events. With process isolation, each Test_File that ran tests produces a summary whose `file` names it and whose `counts.tests` counts its tests, skipped and todo tests included. The runner also invents one top-level entry, named after the path, for a Test_File that declares no test (a pass) or fails to load (a failure); such a file has no per-file summary. Verified on 24.19.0: a run of one file without tests reports `# tests 1`.

| Check | Rule | Message |
|---|---|---|
| Matched files (R13.9) | At least one Test_File was selected | `No tests ran: <script> matched no Test_File.` |
| Per-file results | Every selected Test_File has a per-file summary with `counts.tests` of at least 1 | `No test results for <file>: it failed to load, declares no tests, or did not run.` |
| Total (R13.9) | The per-file `counts.tests` add up to at least 1. The invented entries do not count | `No tests ran: the Test_Runner reported 0 tests for <script>.` |
| Route coverage (R22.1, `test` only, after everything else passed) | Every Route_Handler in `src/test/routes/inventory.ts` has a hit with a status from 200 to 299 | `R22.1: no Route_Test got a 2xx response from: <METHOD path>, ...` |

The per-file rule also catches a file that the glob escape failed to match. Exit code: the Test_Runner's when it is non-zero, else 1 when a check fails, else 0. `run-tests.mjs` prints the number of files and tests and the elapsed time. When `GITHUB_ACTIONS` is `true` and the run took more than 120 s, it also prints a `::warning::` annotation that names R13.12, without changing the exit code. On Ctrl+C it waits for the Test_Runner, which gets the signal from the console too, removes the temporary folder, and exits 130.

Route coverage contract with C10, C14, and C15:

| Part | Owner | Contract |
|---|---|---|
| Hit folder | C12 | For `test`, `run-tests.mjs` creates `<temp folder>/route-hits/` and passes its path in `ECOURIER_TEST_ROUTE_HITS_DIR`; for the other scripts it removes that variable. It deletes the temporary folder after the checks |
| Hit records | C14 (`callRoute`), used by the Route_Tests of C15 | When the variable is set, the Route_Test helper that calls a handler appends one line per response, such as `{"method":"PATCH","route":"/api/applicants/[id]/status","status":200}`, to `<folder>/<pid>.jsonl` with `appendFileSync`. `route` is the inventory path, not the request URL |
| Inventory | C10 | `src/test/routes/inventory.ts` has no value imports (type imports only), so `run-tests.mjs` loads it with Node.js type stripping, without the harness. `route-migration.test.ts` keeps it equal to the discovered Route_Handlers in the same run, which brings a new handler into this check |

**Environment (D9, R13.14).**

| Variable | Test_Runner (`testRunnerEnv`) | Next.js process (`nextProcessEnv`: `verify` steps and Start_Cases) |
|---|---|---|
| Config_Schema variable | Removed | `''`, or the Start_Case value. A variable that exists in the environment, even with an empty value, takes precedence over Env_Files in `@next/env`, and the Config_Validator treats `''` as unset (R2.14) |
| Any other `NEXT_PUBLIC_*` name, from the shell or named in an Env_File | Removed | `''`, so an Env_File cannot add a browser variable that R2.7 or R2.8 would report |
| `NODE_ENV` | Removed; the harness sets `test` (C14) | Removed, so Next.js sets it; only the Start_Case of R14.5 sets `development` |
| `NEXT_RUNTIME`, `NEXT_PHASE`, `ECOURIER_TEST_ROUTE_HITS_DIR` | Removed (the last one is set again for `test`) | Removed |
| Everything else, such as `PATH`, `npm_execpath`, and the seed variable of C14 | Kept | Kept |

`envFileNames(root)` reads names, never values, from each file at the root whose name matches `^\.env(\..+)?$`, except `.env.example`. After CRLF is read as LF, every line that starts with optional spaces, an optional `export `, and a name of `[\w.-]` characters followed by `=` or by `:` and a space contributes that name. This is a superset of the names that the dotenv parser of `@next/env` accepts, so a mismatch can only blank an extra name. On Windows, names compare without regard to case, as the process environment does. No script writes to an Env_File (R14.9).

```js
// scripts/lib/child-env.mjs
export const CONFIG_VARIABLE_NAMES;                          // CONFIG_VARIABLES from src/lib/config/schema.ts
export function envFileNames(root) {}                        // { files: string[], names: string[] }
export function testRunnerEnv(base = process.env) {}         // a new object; `base` is not changed
export function nextProcessEnv(base, root, options = {}) {}  // options: { set?: { [ConfigVariable]: string }, nodeEnv?: 'development' }

// scripts/lib/processes.mjs (shared with C13)
export function npmCliPath(env = process.env) {}  // npm_execpath when its file name is npm-cli.js, else the npm next to process.execPath; null if absent
export function nextBinPath(root) {}              // createRequire(<root>/package.json).resolve('next/dist/bin/next')
export function spawnTree(args, options) {}       // process.execPath with args; POSIX: detached, its own process group; Windows: windowsHide
export async function stopTree(child, limitMs = 10_000) {} // { stopped, detail }
export async function freePort() {}               // listen on 127.0.0.1 port 0, read the port, close
export async function isPortFree(port) {}

// scripts/verify.mjs
export const VERIFY_STEPS = ['lint', 'typecheck', 'test', 'build', 'check:production-start'];
/** Runs each step after the previous one exits 0; returns the first non-zero exit code, or 0. */
export async function runSteps(steps, runStep) {}
```

**`verify` (R13.7).**

| Situation | Result |
|---|---|
| Start | Prints a warning when `.next/static/development` exists: `.next` holds `next dev` output, `next build` replaces `.next`, and a running `next dev` needs a restart afterwards (risk recorded in Part 1) |
| Each step | `process.execPath <npm-cli.js> run <step>` with `stdio: 'inherit'` and `nextProcessEnv(process.env, root)`, so every step sees the configuration that CI has: no Config_Schema or `NEXT_PUBLIC_*` value and no `NODE_ENV` (R12.19). Next.js warns against a non-standard `NODE_ENV` for `next build` (`next/dist/bin/next` lines 48 to 57) |
| A step exits non-zero or ends by a signal | Prints `verify: <step> failed (exit code <n>); the remaining steps did not run.` and exits with that code, or 1 after a signal |
| All five steps exit 0 | Prints the time of each step and exits 0 |
| Ctrl+C | The step gets the signal from the console too; `verify` waits for it to exit, then exits 130 |
| npm CLI not found | Exits 1 with a message |

`verify` does not run `npm ci` (R13.7).

**Behavior.**

| Situation | Script | Result |
|---|---|---|
| A test fails or times out, or a Test_File fails to load | Test_Scripts | Non-zero exit (R13.13) |
| A Test_File declares no test | Test_Scripts | Exit 1, naming the file |
| No Test_File has the category | `test:unit`, `test:integration`, `test:security` | Exit 1, `No tests ran` (R13.9) |
| A Test_File lacks a valid category line | `test` | The file runs, and `test-files.test.ts` fails, naming it (R13.6) |
| An Env_File or the shell sets Config_Schema variables or `NODE_ENV` | Test_Scripts, `verify`, `check:production-start` | The same exit code as without them (R13.14) |
| ESLint reports one warning | `lint` | Exit 1 (R13.13) |
| Extra arguments, such as `npm test -- --x` | Test_Scripts | Exit 2 with the usage line; the file set stays fixed (R13.4) |

To run one Test_File during development: `node --import ./src/test/harness/setup.ts --test <file>` (README "Scripts").

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R13.1 | The `scripts` block. `build` is `next build`; `check:production-start` runs C13 on the existing `.next` |
| R13.2 | `tsconfig.typecheck.json`: the include of `tsconfig.json` without `.next/types`, every compiler option inherited, `noEmit` |
| R13.3 | `next lint --dir src --dir scripts` and `--file` for the three root files, with the default extensions |
| R13.4 | `discoverTestFiles` over the whole repository; every file in one `node --test` invocation |
| R13.5 | One category line per Test_File and fixed categories for the five Existing_Tests; authors apply R13.5's precedence |
| R13.6 | `test-files.test.ts` partitions the discovered files with the function that `run-tests.mjs` uses |
| R13.7 | `verify.mjs` and `runSteps` |
| R13.8 | The `EXISTING_TESTS` keys |
| R13.9 | No selected file, or 0 tests in the per-file summaries (the runner's invented entries excluded), gives exit 1 with `No tests ran` |
| R13.10 | Node.js launchers without shell syntax, sorted POSIX paths, case-insensitive environment names on Windows, CRLF tolerance in category lines, fixed concurrency |
| R13.11 | The scripts run `node`, `next`, and `tsc`, and npm through `npm-cli.js`. `scripts/**/*.mjs` import only `node:` modules and repository files and resolve `next/dist/bin/next` from the declared `next` package. Nothing is installed or downloaded |
| R13.12 | Process isolation with concurrency 2, the 0 ms Repository delay of D10, the Property_Test minimums of C15, and the 60 s limit per test; estimated 30 to 70 s on the CI runner. No hard limit: a limit near 120 s would turn runner-speed noise into failures (R12.16), so the time is printed and annotated instead (open question) |
| R13.13 | `--max-warnings 0`; exit code 2 of `tsc`; the Test_Runner's non-zero exit for failed, timed-out, or unloadable files |
| R13.14 | `testRunnerEnv`, `nextProcessEnv`, and the environment normalization of the harness (C14) |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/test/repo/npm-scripts.test.ts` | unit | R13.1: the `scripts` block equals the one above. R13.3: `lint` has `--max-warnings 0`, `--dir src`, `--dir scripts`, and a `--file` for each root `.js`, `.cjs`, `.mjs`, `.ts`, `.mts`, or `.cts` file other than `.d.ts` files; no file or folder under `src/` or `scripts/` has a name that starts with `.`. R13.2: `tsconfig.typecheck.json` extends `./tsconfig.json`, sets no `compilerOptions`, `files`, or `references`, and its `include` equals that of `tsconfig.json` without entries under `.next/`. R13.11: every import specifier in `scripts/**/*.mjs` starts with `node:` or `.` and resolves inside the repository. R13.7: `VERIFY_STEPS` has the five steps in order; `runSteps` with a fake runner stops at the first non-zero code and returns it, and returns 0 after five zeros |
| `src/test/repo/test-files.test.ts` | unit | R13.4: in a temporary tree, discovery finds `.test.ts` files at any depth, in dot folders and in `[id]`, `(group)`, and `@slot` folders, skips `node_modules`, `.next`, `.git`, and links, and returns a sorted list. R13.5 and R13.6: on the real repository, every Test_File has exactly one category, the three category sets are disjoint, and their union is the `test` set; each violation names the file. R13.8: the five `EXISTING_TESTS` files exist. `globLiteral` for each special character |
| `src/test/repo/run-tests.test.ts` | unit | `run-tests.mjs` end to end in a temporary repository: a copy of `scripts/` and `src/lib/config/schema.ts`, a stub harness, a stub inventory, and fixture files generated by the test. Cases: no Test_File gives exit 1 and `No tests ran` (R13.9); a file without tests gives exit 1 naming it; a failing test, a timed-out test, and a file that fails to load give a non-zero exit (R13.13); passing files in `[id]` and `(group)` folders give exit 0; a category without files gives exit 1; `payroll` runs its five files and not a sixth in the same folder (R13.8); with two inventory handlers and a hit for one, `test` exits 1 naming the other and `integration` exits 0 (R22.1); the stub harness ran in every test process. The cases run as concurrent subtests |
| `src/test/repo/child-env.test.ts` | security | R13.14 and R14.9: `testRunnerEnv` and `nextProcessEnv` for a shell and Env_Files that set every Config_Schema variable, `NODE_ENV`, `NEXT_PUBLIC_EXTRA_SECRET`, and, on Windows, mixed-case names. A sentinel value that appears only in an Env_File appears nowhere in the result; the bytes and modification times of the Env_Files are unchanged. Cross-check with the real loader: a child process started with the `nextProcessEnv` result calls `loadEnvConfig` from `@next/env`, resolved through the installed `next`, on a temporary folder with `.env`, `.env.local`, and `.env.production`, and reports every Config_Schema variable and every `NEXT_PUBLIC_*` name as `''` or the set value. `run-tests.mjs` in a temporary repository with such an Env_File and shell runs a fixture that sees no Config_Schema variable |
| `src/test/repo/env-files.test.ts` | security | R12.19: `.gitignore` has `.env`, `.env.*`, and then `!.env.example`. When `git` runs and the root is a work tree, `git check-ignore --no-index` ignores `.env`, `.env.local`, `.env.production`, `.env.development.local`, and `.env.test` and keeps `.env.example`, and `git ls-files` lists no Env_File. Without git the test passes without these checks, so its outcome is the same everywhere |
| `src/test/repo/readme.test.ts` | unit | The "Scripts" section names every Npm_Script and the category line |
| `src/test/repo/processes.test.ts` (C13) | unit | The helpers of `processes.mjs` |

### C13. Production_Start_Check (Requirement 14)

**Responsibility.** Start the built eCourier six times as a Production_Server with prepared configurations. Prove that it refuses to start without configuration and serves `GET /` with complete or demo configuration, that its output contains no generated secret, and that no process of a Start_Case outlives it.

**Files.**

| File | Role |
|---|---|
| `scripts/check-production-start.mjs` | Entry point: precondition, Start_Case loop, Probes, process control, report, exit code |
| `scripts/lib/start-cases.mjs` | Pure: Start_Case table, generated values, expectations, secret checks, report text. Imports `startup-report.ts`, `validator.ts`, `redact.ts`, and `schema.ts` from `src/lib/config` (pure, C2 and C3) |
| `scripts/lib/processes.mjs` | Spawning, process-tree stop, free ports, npm and Next.js CLI paths (C12) |
| `scripts/lib/child-env.mjs` | `nextProcessEnv` (C12) |

**Interface.**

```text
npm run check:production-start     (node scripts/check-production-start.mjs, no arguments)
exit 0     all six Start_Cases ran and passed (R14.5)
exit 1     a Start_Case failed, or .next holds no usable production build
exit 130   interrupted by Ctrl+C or SIGTERM, after the running Start_Case was stopped (R14.8)
```

```js
// scripts/lib/start-cases.mjs
export const CASE_LIMIT_MS = 60_000;   // R14.1 to R14.4: exit, or first response, within 60 s of the launch
export const PROBE_EVERY_MS = 500;     // R14.10: at most 1 s between Probes
export const STOP_LIMIT_MS = 10_000;   // R14.8
export const OUTPUT_WAIT_MS = 2_000;   // after the first response, the longest wait for the startup lines
export const START_CASES;              // the six rows below, in order
export function generateValues(configuration, randomBytes) {} // { values, secrets: [{ name, value, randomPart }] }
export function expectedNames(startCase) {}                   // the variables that a refusing case must name
export function selfCheck(startCase, values) {}               // validateConfig(values, 'Production_Server') gives exactly the expected problems
export function evaluate(startCase, observation, generated) {} // { passed, failures: string[] }
export function maskGenerated(text, generated) {}             // hides generated secret values and their 8+ character pieces
export function caseReport(startCase, launch, observation, result, generated) {} // the text of R14.11
// observation: { launchError, exitCode, exitAfterMs, firstResponse: { status, afterMs } | null, output, stopped, stopDetail }
// output: the Case_Output, stdout and stderr chunks in arrival order, decoded as UTF-8 after the processes stop
```

**Start_Cases (R14.5).** `<port>` is a new free port for each case. `<npm-cli>` and `<next-bin>` come from `processes.mjs`.

| # | Id | Start command | Config_Schema values set | `NODE_ENV` | Outcome |
|---|---|---|---|---|---|
| 1 | `unset/npm` | `node <npm-cli> start -- -p <port> -H 127.0.0.1` | none: all six are `''` | unset | Refuse, naming the 4 Production_Variables (R14.1) |
| 2 | `unset/next` | `node <next-bin> start -p <port> -H 127.0.0.1` | none | unset | Refuse, naming the 4 Production_Variables (R14.1) |
| 3 | `unset/next-node-env-development` | As case 2 | none | `development` | Refuse, naming the 4 Production_Variables (R14.1, R3.17) |
| 4 | `app-secret-only/npm` | As case 1 | `APP_SECRET` | unset | Refuse, naming the 3 Supabase_Variables (R14.2) |
| 5 | `complete/npm` | As case 1 | `APP_SECRET`, the 3 Supabase_Variables, `NEXT_PUBLIC_DATA_SOURCE=mock`, `ECOURIER_DEMO_MODE=false` | unset | Serve, with `statusLine(false)` (R14.3) |
| 6 | `demo/npm` | As case 1 | `APP_SECRET`, `ECOURIER_DEMO_MODE=true` | unset | Serve, with `statusLine(true)` (R14.4) |

| Outcome | Expectations, all required |
|---|---|
| Refuse | The start command exits with code 1 at most 60,000 ms after the launch. No Probe gets an HTTP response. The Case_Output names each expected variable, matched with no letter, digit, or `_` on either side |
| Serve | The first HTTP response to a Probe has status 200 and arrives at most 60,000 ms after the launch. The Case_Output contains the case's `statusLine` text and `IN_MEMORY_WARNING`, exactly as `startup-report.ts` exports them (C3) |
| Every case | The Case_Output contains no value of a Secret_Variable that the case sets and no substring of 8 or more characters of the random part of such a value (R14.7). Every process of the case stopped within 10 s (R14.8) |

`GET /` answers 200 on a healthy server: `src/app/page.tsx` is `force-dynamic` and renders from the Repository, there is no `src/middleware.ts`, and `next.config.js` has no redirects (checked).

**Generated values (R14.6).** New values for each Start_Case of each run, from `crypto.randomBytes`.

| Variable | Value | Random part | Secret_Variable |
|---|---|---|---|
| `APP_SECRET` | 32 random bytes in base64url: 43 characters of `[A-Za-z0-9_-]`, valid by R2.2 | All 43 characters | yes |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co`, where `<ref>` is 20 random lowercase letters | `<ref>` | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `sb_publishable_` and 24 random bytes in base64url (32 characters) | The 32 characters | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | `sb_secret_` and 24 random bytes in base64url (32 characters) | The 32 characters | yes |

Before each launch, `selfCheck` requires that `validateConfig(values, 'Production_Server')` gives no problem for cases 5 and 6 and only `required` problems, for exactly the expected variables, for cases 1 to 4. Otherwise the case fails without a launch, with `generated configuration does not match the Config_Schema`, so a later schema change shows up as a clear check failure instead of a puzzling start result.

**Procedure for one Start_Case.**

```mermaid
flowchart TD
  A["generate values and selfCheck"] --> B["freePort: listen on 127.0.0.1 port 0, close"]
  B --> C["spawnTree: start command, nextProcessEnv, stdout and stderr piped"]
  C --> D["Probe GET / at launch and every 500 ms"]
  D --> E{"first of: exit, HTTP response, 60 s"}
  E -->|HTTP response| F["wait for the startup lines, at most 2 s"]
  E -->|exit or 60 s| G["stopTree and port check, at most 10 s"]
  F --> G
  G --> H["evaluate on the whole Case_Output"]
  H --> I["PASS line, or FAIL block (R14.11)"]
```

| Step | Detail |
|---|---|
| Launch | `spawn(process.execPath, args, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, detached: <true on POSIX> })`. A spawn `error` (such as ENOENT) or a missing npm CLI fails the case, and the loop goes on (R14.11) |
| Probes | `http.get({ host: '127.0.0.1', port, path: '/', agent: false })` at the launch and every 500 ms. Each Probe stays open until the case ends, so a slow first render still counts. Next.js binds the port before the Startup_Guard runs and holds requests until `prepare()` resolves, so a refused start closes the held Probes without a response |
| End of waiting | The first of: the start command exits, a Probe gets a response, 60 s pass. Pending Probes are then destroyed |
| Stop | `stopTree`, then `isPortFree(port)` until it is true, both within 10 s. The Case_Output is complete when both pipes have closed |
| Evaluate | `evaluate` on the observation, after the stop |

**Process control (R14.8).**

| Aspect | Windows | Linux |
|---|---|---|
| Process tree | `npm start`: node (npm), then `cmd.exe`, then node (`next start`). Direct: node (`next start`). `next start` serves in its own process and forks no worker (`next/dist/cli/next-start.js` line 25; checked `start-server.js`, `router-server.js`, `render-server.js`) | The same with `sh`. `detached: true` makes the root the leader of a new process group |
| Stop | `<SystemRoot>\System32\taskkill.exe /pid <root> /T /F` (verified on a `node --test` tree) | `process.kill(-pid, 'SIGKILL')` on the group |
| Confirmation | The root's `exit` event, and the port free again | `process.kill(-pid, 0)` raises `ESRCH`, and the port is free again |
| Not stopped within 10 s | The case fails with `processes of the Start_Case still run (<detail>)`, and the next case gets a new port | Same |
| Ctrl+C or SIGTERM to the check | Kill the running tree at once, wait for the confirmation (at most 10 s), print the interrupted case, exit 130. On Windows the children also get the console's Ctrl+C | Same. The detached group does not get the terminal's SIGINT, so the check must stop it |
| The check crashes | A `process.on('exit')` handler kills the running tree synchronously (`spawnSync` of `taskkill`) | `process.kill(-pid, 'SIGKILL')` in the same handler |

The check stops only processes it started: the tree under the root it spawned and, on Linux, that root's process group.

**Ports (R14.10).** `freePort()` listens on `127.0.0.1` port 0, reads the port that the operating system picked from its ephemeral range (by default 49152 to 65535 on Windows and 32768 to 60999 on Linux), closes the listener, and the launch follows at once. It retries for port 3000 and for the ports that `next start` refuses as reserved, all at or below 10080 (`next/dist/lib/helpers/get-reserved-port.js`, `next/dist/cli/next-start.js` lines 22 to 23); neither occurs in those ranges. The `-p` option takes precedence over a `PORT` variable. Binding to 127.0.0.1 also avoids the Windows firewall prompt.

**Precondition: a production build.** `next start` needs `.next/BUILD_ID` and throws `Could not find a production build in the '.next' directory` without it (`next/dist/server/next-server.js` lines 545 to 550). `next build` and `next dev` both empty `.next`, apart from `cache`, when they start (`next/dist/build/index.js` lines 691 to 692, `next/dist/server/dev/hot-reloader-webpack.js` line 475), and `next dev` writes no `BUILD_ID`: the `.next` of the running dev server in this workspace has none, and it has `static/development`.

| `.next` state | Result |
|---|---|
| Non-empty `BUILD_ID`, no `static/development` | The Start_Cases run |
| `BUILD_ID` missing or empty | Exit 1 before any launch: `check:production-start needs the output of npm run build in .next, and .next/BUILD_ID is missing. Run npm run build first. next dev empties .next when it starts, so stop next dev before npm run build or npm run verify.` The six Start_Cases are listed as not run |
| `BUILD_ID` and `static/development` | Exit 1 before any launch: `.next mixes a production build with next dev output. Stop next dev and run npm run build again.` |

The precondition reports a missing build once. Without it, every Start_Case would fail for the same reason, and Next.js's message would be buried in six failure blocks; R14.11 governs Start_Cases that run.

**Output.** One line per passed case, one block per failed case (R14.11), and a summary.

```text
[check:production-start] PASS 1/6 unset/npm: exit 1 after 4.1 s, no HTTP response
[check:production-start] FAIL 5/6 complete/npm
  command: npm start -- -p 52817 -H 127.0.0.1   (node <npm-cli.js> start -- -p 52817 -H 127.0.0.1)
  Config_Schema variables set: APP_SECRET, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_DATA_SOURCE, ECOURIER_DEMO_MODE. NODE_ENV: unset
  failed expectations:
    - first HTTP response: expected status 200 within 60 s, got 500 after 6.3 s
    - Case_Output lacks: [eCourier] Warning: all data is held in memory and is lost when the process stops (data source: mock).
  Case_Output (stdout and stderr in arrival order, generated secrets masked):
    | > deliveryflow-saas@1.0.0 start
    | ...
[check:production-start] 5 of 6 Start_Cases passed. Failed: complete/npm
```

The printed Case_Output shows `<APP_SECRET value>` (or the name of the other variable) in place of each generated secret value, and `<part of APP_SECRET>` in place of each other piece of 8 or more characters of a random part. A leak therefore shows where it happened, and no key-shaped string such as `sb_secret_…` lands in CI logs, where secret scanners could flag it. The expectations run on the unmasked text.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R14.1 | Cases 1 to 3: Refuse, naming the 4 Production_Variables |
| R14.2 | Case 4: Refuse, naming the 3 Supabase_Variables |
| R14.3 | Case 5: Serve with `statusLine(false)` and `IN_MEMORY_WARNING` |
| R14.4 | Case 6: Serve with `statusLine(true)` and `IN_MEMORY_WARNING` |
| R14.5 | `START_CASES`; exit 0 only when all six ran and passed |
| R14.6 | `generateValues` for each case from `crypto.randomBytes` |
| R14.7 | `evaluate`: the Case_Output fails when it includes a set secret value or when `containsSecretSubstring(output, [randomPart])` from `redact.ts` (C2) is true |
| R14.8 | `stopTree` and the port check within 10 s after every case and on Ctrl+C, before the next launch or the exit; the exit handler as the last resort |
| R14.9 | `nextProcessEnv`: the case's values, `''` for every other Config_Schema variable and for every `NEXT_PUBLIC_*` name of the shell and the Env_Files, `NODE_ENV` only in case 3. Env_Files are only read, for names |
| R14.10 | `freePort` on 127.0.0.1 for each case; `-p <port> -H 127.0.0.1`; Probes every 500 ms until exit, response, or 60 s |
| R14.11 | The loop never stops early; each failure block has the command, the names of the set variables, each failed expectation, and the Case_Output; exit 1 after the last case |

The same run checks R3.1, R3.6 to R3.11, and R3.17 on a real `next start` (C3).

**Tests.** The check itself runs as the last CI stage, on the build of the same run. Test_Files cover its parts without a build:

| Test_File | Category | Checks |
|---|---|---|
| `src/test/repo/start-cases.test.ts` | security | R14.5: the six rows, their order, commands, values, and outcomes. R14.6: two calls give different values, and every generated configuration passes `selfCheck`. `evaluate` with constructed observations: exit 1 at 60,000 ms passes and at 60,001 ms fails; exit code 0, or any response, fails Refuse; status 200 at 60,000 ms passes and 307 fails Serve; a missing variable name, status line, or warning fails. R14.7: the full value fails, an 8-character piece of the random part fails, a 7-character piece passes, and `sb_secret_` alone passes. An unstopped tree fails (R14.8). `maskGenerated` leaves no 8-character piece of a random part. `caseReport` contains the command, the names of the set variables, each failure, and the masked Case_Output (R14.11) |
| `src/test/repo/processes.test.ts` | unit | `freePort` returns a port that can be bound and is neither 3000 nor reserved. `spawnTree` of a three-level tree of `node` processes, whose last process listens on a port, followed by `stopTree`, leaves no process of the tree and a free port within 10 s on the running OS (R14.8). `stopTree` on a tree that already exited returns at once. `npmCliPath` and `nextBinPath` name existing files |
| CI stage `production start check` | none | R14.1 to R14.11, and R3.1, R3.6 to R3.11, and R3.17, on the real build |

**Assumptions and open questions for the last section (C11 to C13).**

| # | Item | Why it is open |
|---|---|---|
| 1 | The GitHub Default_Branch is `main` | The local branch is `main`; no GitHub repository exists yet |
| 2 | `npm test` has no hard 120 s limit (R13.12); the time is printed and annotated | A hard limit trades visibility for flaky failures on slow runners (R12.16) |
| 3 | Test_File discovery skips `.git` | The glossary defines a Test_File by location outside `node_modules` and `.next` only |
| 4 | Categories come from one comment line per file, chosen by the author with R13.5's precedence | R13.5 states a precedence for files that "fit" several categories, which no tool can decide |
| 5 | A missing production build stops the check before any Start_Case | R14.11 describes failing Start_Cases, not a missing build |
| 6 | The printed Case_Output masks the generated secrets | R14.11 asks for the Case_Output; the values are synthetic, but key-shaped strings in CI logs can trigger secret scanners |
| 7 | The action SHAs are re-read when the workflow is committed | Newer releases may exist by then |
| 8 | Residual risk: a runner that needs more than 60 s for a start, or a test that needs more than 60 s, fails the stage | Limits of R14.1 to R14.4 and of `--test-timeout` |
| 9 | Residual risk: on Windows, `taskkill /T` cannot reach a process whose parent already exited; the port check reports such a process | Windows builds the tree from parent process IDs |

### C14. Test harness (Requirement 15)

**Responsibility.** Let the built-in Test_Runner load route files and server modules unchanged. Fix the Runtime_Mode, environment, time zone, and clock of every test process. Give Property_Tests a seeded generator. Start every test unit from the state right after the Seeded_Demo_Data loads. Provide the fixtures, request builders, and route-call helper that the Test_Files of C15 use. Nothing outside `src/test/` imports the harness, so it adds no runtime behavior.

**Files.** All under `src/test/harness/`.

| File | Role |
|---|---|
| `setup.ts` | The `--import` preload of C12. Runs the steps of the next table in order |
| `resolve.ts` | Resolve hook. Registers itself on import, so it can also be loaded alone with `--import` (C2's `accessor-process.test.ts`) |
| `network-guard.ts` | Blocks network use other than loopback. Installs itself on import, also when loaded alone with `--import` |
| `environment.ts` | Orchestrator check, environment normalization, the frozen copy and its restore |
| `clock.ts` | The fixed `Date` and `clock` |
| `random.ts` | Seed reading and `Random` |
| `generators.ts` | `gen`, the generators of the Property_Tests |
| `property.ts` | `property()` and its failure message |
| `state.ts` | Store registry, Repository copy, test-unit tracking, reset, unit-end checks, `tempDir()`, `resetState()` |
| `egypt.ts` | National IDs and mobile numbers that the validators accept |
| `files.ts` | Sample document files |
| `fixtures.ts` | `fixtures`, `SEEDED`, `TEST_APP_SECRET`, `FIXTURE_TERMS` |
| `requests.ts` | `headers`, `body`, `sessions`, `cookiesOf` |
| `routes.ts` | `callRoute`, `expectError`, `expectPlainError`, route-hit records |
| `names.ts` | `knownWeak`, `KNOWN_WEAK_LABEL` |
| `children.ts` | `childNodeArgs`, for tests that start Node.js processes |
| `index.ts` | Re-exports the test-facing API, imported as `@/test/harness` |
| `__tests__/*.test.ts` | Self-tests (Tests below) |

Module rules:

- Erasable TypeScript only: no enums, namespaces, parameter properties, or decorators. Private state uses `#` fields.
- `setup.ts` imports the modules of steps 1 to 7 with explicit `.ts` paths. Those modules import only `node:` modules, each other, and `src/lib/config/schema.ts` (pure, C2), so they load before any hook exists. Application modules load only after step 2: in step 8, and in the helpers that tests import later.
- Only `setup.ts`, `resolve.ts`, and `network-guard.ts` act when imported.
- `setup.ts` is the only writer of the Test marker, and `accessor.ts` (C2) is its only reader.

**Preload order (`setup.ts`).**

| Step | Action | Reason for the position |
|---|---|---|
| 1 | Do nothing more in the `node --test` orchestrator: `--test` in `process.execArgv`, `NODE_TEST_CONTEXT` unset, and no `--test-isolation=none` | Verified on Node.js 24.19.0: with process isolation the preload runs only in the child process of each Test_File (`NODE_TEST_CONTEXT=child-v8`); with `--test-isolation=none` or without `--test`, it runs in the one process that runs the tests. The check keeps test hooks out of the orchestrator if a later release preloads it too |
| 2 | Import `resolve.ts` | Every later application import resolves (R15.1) |
| 3 | Set the Test marker | Before any application module calls `runtimeMode()` (C2) |
| 4 | Normalize the environment, set `TZ=UTC`, and keep a frozen copy | Before the Config_Accessor takes its snapshot (R15.10) |
| 5 | Install the fixed clock at the default instant | Before the Seeded_Demo_Data is generated (R15.5) |
| 6 | Import `network-guard.ts` | Before any module could connect while it loads (R15.3) |
| 7 | Read `ECOURIER_TEST_SEED` | An invalid seed stops the Test_File before any test runs (R15.7) |
| 8 | `await import()` of `src/lib/repository.ts`, which generates the Seeded_Demo_Data, then of `src/lib/storage.ts` and `src/lib/security/rate-limit.ts`. Check that their three `globalThis` stores exist, and keep a `structuredClone` of the Repository store | The reset needs the state right after the Seeded_Demo_Data loads (R15.11). Measured: about 160 ms per process, most of it the scrypt hash of the demo portal account. A missing store, for example after a key bump to `__deliveryflowDbV4`, fails every Test_File with a message that names `state.ts` |
| 9 | Register the root `beforeEach` and `afterEach` hooks of `state.ts` from `node:test` | Last, because registering a hook starts the root test of the process |

**Test units.** A test unit is a test whose ancestors are all suites: each `test()` or `it()` at the top level of a file or inside `describe()`. A subtest created with `t.test()` belongs to the unit of its parent. Verified on Node.js 24.19.0 for hooks that the preload registers: they run before and after every test at every depth, but not for suites; they run before the file's own `beforeEach` and `afterEach` hooks; `t.fullName` joins the test names with ` > `; an error thrown by such an `afterEach` fails that test; and a test that `--test-name-pattern` filters out runs no hook.

| Event in `state.ts` | Action |
|---|---|
| `beforeEach(t)` while no test is in progress | A unit starts: the reset (State reset below), then the stores become usable |
| `beforeEach(t)` for a test whose `fullName` starts with the running unit's `fullName` followed by ` > ` | Subtest: nothing |
| `beforeEach(t)` while another unit is in progress | Units run concurrently (a `concurrency` option): no reset, and the store helpers throw until every unit has ended |
| `afterEach(t)` of the unit | The unit-end checks: recorded network attempts and unchecked error responses. A failure is thrown, which fails the unit. The stores stop being usable |
| A store helper (`fixtures.*`, `callRoute`, `sessions.*`, `resetState`) while the stores are not usable, or while two tests run of which neither contains the other | Throws `the in-memory stores can be used only inside a test, one test at a time (R15.6, R15.11); build fixtures in the test or in a beforeEach hook of the file` |

The reset runs when a unit starts, not when one ends, so a unit that `--test-timeout` cancels cannot leave state for the next one. Root hooks run in the order of registration, so the harness's `afterEach` runs before a file's own `afterEach` hooks, which therefore cannot use the store helpers. Files need no cleanup hooks for in-memory state.

**Module resolution (`resolve.ts`, R15.1).** One synchronous `module.registerHooks({ resolve })` hook, which serves `import`, `import()`, and `require` alike. The repository root is the folder two levels above `src/test/harness/`.

| Specifier | Importer | Result |
|---|---|---|
| `server-only` | Any | `data:text/javascript,`, an empty module, as Next.js gives server layers. The real `next/dist/compiled/server-only` throws on import |
| `@/<path>` | Any | `<root>/src/<path>`, then the extension rule. `resolve.test.ts` pins `paths` in `tsconfig.json` to `{ "@/*": ["./src/*"] }` |
| `./<path>`, `../<path>` | A file in the repository outside `node_modules` | The extension rule |
| `<package>/<subpath>` without an extension, for a package in `<root>/node_modules` without an `exports` map | A file in the repository outside `node_modules` | `<subpath>.js`, else `<subpath>/index.js`, inside the package. Today this covers `next/server`, `next/headers`, and `next/navigation`: `next@14.2.5` has no `exports` map, and ESM adds no extension, so these subpaths do not resolve otherwise. Imports inside `node_modules` keep Node.js's own resolution |
| Anything else | Any | Node.js's default resolution |

| Rule | Detail |
|---|---|
| Extension rule | The path as written when it names a file; else `<path>.ts`; else `<path>/index.ts`. A `.tsx` result, or a path that only a `.tsx` file matches, fails with `ERR_HARNESS_TSX: <specifier> from <importer> is a .tsx module, which Node.js type stripping cannot load` |
| Query and fragment | Kept, so a test can load a second copy of a module (C2, C4) |
| Format hint | A `.ts` result inside the repository gets `format: 'module-typescript'`. Without the hint, Node.js first parses each such file as CommonJS and prints `MODULE_TYPELESS_PACKAGE_JSON` once per process (verified), a line on the standard error of every test process |
| Paths | Converted only with `fileURLToPath` and `pathToFileURL`, so `New folder`, `[id]`, and `(group)` work. The inside-the-repository check ignores letter case on Windows |

Verified with these rules on Node.js 24.19.0: the Repository, `src/lib/portal/session.ts` (`next/headers`, `next/navigation`), and 26 of the 30 route files load. The other four fail with `ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX` on the `UploadRejected` parameter property, which C9 removes.

**Test marker and environment (R15.10).** Step 3 defines `globalThis[Symbol.for('ecourier.test-harness.v1')]` as `true`, neither writable nor configurable. Step 4 then changes `process.env`:

| Variable | Action |
|---|---|
| The six Config_Schema variables (`CONFIG_VARIABLES` of `schema.ts`) | Deleted |
| Every other name that starts with `NEXT_PUBLIC_`, compared in upper case on Windows, where names ignore case | Deleted |
| `NEXT_RUNTIME`, `NEXT_PHASE` | Deleted |
| `NODE_ENV` | `test` |
| `TZ` | `UTC`. An assignment to `process.env.TZ` changes the local time of `Date` and the default time zone of `Intl` at once, also on Windows (verified on Node.js 24.19.0) |
| Anything else, such as `PATH`, `ECOURIER_TEST_SEED`, `ECOURIER_TEST_ROUTE_HITS_DIR`, and `NODE_TEST_CONTEXT` | Kept |

| Aspect | Rule |
|---|---|
| Restore | At each unit start, `process.env` gets the frozen copy back: added names are deleted, changed and deleted names restored, and `TZ` is assigned again |
| Env_Files | No test process reads one. Next.js loads them only in `next dev`, `next build`, and `next start`, and no application module imports `@next/env` (`environment.test.ts`) |
| Other values and modes | Only through `withTestConfig(values, fn, { mode })` (C2), around `callRoute`, `sessions`, and other calls; the scope covers awaited work |
| Why UTC | Date code that ignored Africa/Cairo would give different results on a developer machine in Cairo and on the UTC CI runner. With one zone the results agree, and `timezone.test.ts` shows that the code does not depend on the zone |

**Clock (R15.5).**

```ts
// src/test/harness/clock.ts
/** Wednesday, 11 November 2026, 12:00 in Africa/Cairo, on standard time (UTC+02:00). */
export const DEFAULT_INSTANT = '2026-11-11T12:00:00+02:00';
export const DEFAULT_EPOCH_MS = 1_794_391_200_000;      // Date.parse(DEFAULT_INSTANT), verified
export interface TestClock {
  now(): number;
  /** Fixes the clock at another instant for the rest of the current test unit. */
  set(instant: number | string | Date): void;           // a safe integer of milliseconds, or ISO 8601 with Z or an offset
  /** set(now() + ms); ms is a safe integer and may be negative. */
  advance(ms: number): void;
  /** An Africa/Cairo local date and time; refuses one that does not exist or that occurs twice. */
  setCairo(local: string): void;                        // YYYY-MM-DDTHH:MM, optional :SS and .mmm
}
export const clock: TestClock;
/** Step 5, and again at each unit start. */
export function installFixedClock(): void;
```

| Aspect | Behavior |
|---|---|
| `new Date()`, `Date.now()`, `Date()` | The fixed instant. `Date()` returns its string form |
| Other constructor forms, `Date.parse`, `Date.UTC`, `Date.prototype` | Built-in behavior: the replacement is a function whose `prototype` is the built-in `Date.prototype` and whose own prototype is the built-in `Date`. `instanceof Date` and the static methods work, and code in `next/server` sees the clock (verified: a cookie set with `maxAge` gets `Expires` from the fixed instant) |
| Passing time | None. The instant moves only through `set`, `advance`, and `setCairo` (R15.5) |
| Timers, `performance.now()`, `process.hrtime()` | Real. The Repository delay is 0 ms in a Test process (D10), and `--test-timeout` still ends a hanging test (verified: a test that never settled was cancelled at its 1.5 s limit while `Date` was fixed) |
| Unit start | `globalThis.Date` is the harness clock again, at `DEFAULT_EPOCH_MS` |
| `t.mock.timers` with `Date` | Allowed: it captures the harness clock as the original and puts it back when its test ends |
| `setCairo` | Tries the offsets +02:00 and +03:00 and keeps each one whose Africa/Cairo reading through `Intl` equals the local time. No match means a time in the spring gap, two matches a time in the autumn overlap; both throw, and `set` with an explicit offset picks one |
| Not covered | `Intl.DateTimeFormat.prototype.format()` and `formatToParts()` without an argument read the real clock, because they call the built-in `Date.now`. eCourier always passes a date (`cairoToday(now)`), and `clock.test.ts` covers the date helpers that routes call |

The default instant is a mid-week noon, outside Egyptian summer time (last Friday of April to last Thursday of October since 2023), and after 2026-10-04, the reference week of the Existing_Tests. Its Cairo_Date is 2026-11-11 and its Week_Start 2026-11-08, so the Seeded_Demo_Data holds a paid week 2026-10-25 and a published week 2026-11-01.

**Seed (R15.7).**

| `ECOURIER_TEST_SEED` | Seed of the run |
|---|---|
| Unset or empty | The default seed `20261111` |
| 1 to 10 decimal digits with a value of at most 4,294,967,295 | That value, printed without leading zeros |
| Anything else, such as `-1`, `+7`, ` 7`, `0x10`, `1e3`, `1.5`, or `4294967296` | Step 7 throws `ECOURIER_TEST_SEED must be a decimal integer from 0 to 4294967295; got "<value>"`, so each Test_File of the run fails to load with that message |

The README "Scripts" section (C12) names the variable, its range and default, and the rerun commands; `readme.test.ts` checks that it names `ECOURIER_TEST_SEED`. `testRunnerEnv` keeps the variable (C12).

```ts
// src/test/harness/random.ts
export const DEFAULT_SEED = 20_261_111;
export function runSeed(): { readonly seed: number; readonly isDefault: boolean };
/** sfc32, its four words filled by SplitMix32 from fnv1a32(key); the first 12 outputs are dropped. */
export class Random {
  /** key: `${seed}\u001f${testKey}\u001f${label}\u001f${index}` */
  static forInput(seed: number, testKey: string, label: string, index: number): Random;
  uint32(): number;
  float(): number;                          // [0, 1), 53 random bits
  int(min: number, max: number): number;    // safe integers, both ends included, uniform by rejection
  bool(probability?: number): boolean;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
  fork(label: string): Random;              // an independent stream for one part of an input
}
```

Each input draws from its own stream, keyed by the run seed, the `fullName` of the test, the property label, and the input index. An input therefore depends neither on other inputs nor on other tests or their order (R15.6), and a run with the same seed draws it again (R15.8). Renaming a test changes its inputs; raising `runs` keeps the earlier ones.

**Generators.**

```ts
// src/test/harness/generators.ts
export interface Gen<T> {
  generate(random: Random, context: { readonly index: number }): T;
  /** How a failure message prints the value; formatInput when absent. */
  show?(value: T): string;
}
export type CodePointRange = readonly [first: number, last: number];
export type JsonType = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export const RANGES: Readonly<Record<'printableAscii' | 'arabicLetters' | 'arabicIndicDigits' | 'extendedArabicIndicDigits'
  | 'fullWidthUpper' | 'fullWidthLower' | 'arabicPresentationForms' | 'surrogates', CodePointRange>>;
/** The ranges of the Password_Sample glossary entry. */
export const PASSWORD_SAMPLE_RANGES: readonly CodePointRange[];
/** The properties that a JSON_Body_Handler reads, with the JSON types it accepts for each. */
export interface BodySpec { readonly properties: Readonly<Record<string, JsonType | readonly JsonType[]>> }
export type BodyCase =
  | { readonly kind: 'invalid_json'; readonly text: string }
  | { readonly kind: 'non_object'; readonly type: Exclude<JsonType, 'object'>; readonly text: string }
  | { readonly kind: 'wrong_type'; readonly property: string; readonly value: JsonValue; readonly text: string };
/** The table below, plus constant, oneOf, frequency, array, uniqueArray, record, tuple, map, and chain. */
export const gen: GeneratorLibrary;
```

| Generator | Values | Main users |
|---|---|---|
| `integer(min, max)` | Safe integers in the range. The ends and their neighbors together with probability 1/8, otherwise uniform | Counts, indexes |
| `piasters(max = 10_000_000)` | Whole piasters from 0 to `max`, with 0, 1, 99, 100, and `max` drawn often | Valid_Week_Input (R16) |
| `text({ ranges, minLength, maxLength })` | Code points from the ranges; lengths in UTF-16 code units. An unpaired surrogate only when the ranges include `RANGES.surrogates` | Request_IDs, names, adversarial strings |
| `passwordSample()` | A Password_Sample: 1 to 64 code units from `PASSWORD_SAMPLE_RANGES`, a third of them mixing several ranges | R18 |
| `digits(length, kind)` | Western, Arabic-Indic, or Extended Arabic-Indic digits | National IDs, phones, R9.5 |
| `calendarDate({ from, to })` | Real dates written YYYY-MM-DD | Birth, issue, and expiry dates |
| `weekStart({ fromYear = 2000, toYear = 2099 })` | Sundays written YYYY-MM-DD | R16, R17 |
| `instant({ from, to })` | Epoch milliseconds | Clock moves, Expiry_Time |
| `hhmm()` | `00:00` to `23:59` | Pay_Terms day windows |
| `validWeekInput()` | Exactly the Valid_Week_Input of the glossary | R16 |
| `jsonValue({ maxDepth = 3, types })` | Any JSON value; all six types appear in 100 draws | R11, R22.3 |
| `jsonOfType(type)` | A value of the named JSON type | Wrong-type properties |
| `malformedJsonText()` | Text that `JSON.parse` rejects, of at least 12 kinds: empty, whitespace only, truncated object, truncated array, unterminated string, trailing comma, single quotes, unquoted key, comment, `NaN`, `undefined`, two values in a row, and a raw control character in a string | R11, R22.3 |
| `bodyCaseFor(spec)` | By input index: 0 to 4 invalid JSON of five different kinds; 5 to 9 one array, string, number, boolean, and `null`; 10 to 14 an object in which one property of `spec` holds a value of another JSON type; from 15 any of the three | The quotas of R22.3 for 20 or more inputs |
| `nationalId({ age, gender, governorate })` | Valid national IDs (`egypt.ts`) for an age range at the Cairo_Date of the clock | R19 |
| `egyptianMobile({ forms })` | One local number written as local, with `+20`, `0020`, or `20`, as the bare 10 digits, with spaces, dashes, or brackets, or in Arabic-Indic digits | R19.2 |

**Property_Tests (R15.8, R15.12).**

```ts
// src/test/harness/property.ts
export type PropertyKind = 'pure' | 'route' | 'password';
export interface PropertyOptions {
  readonly label?: string;        // default ''; tells several properties of one test apart
  readonly runs?: number;         // default 100
  readonly kind?: PropertyKind;   // default 'pure'
  readonly freshState?: boolean;  // resetState() before each input; default false
}
export function property<T>(t: TestContext, options: PropertyOptions, input: Gen<T>,
  check: (value: T, index: number) => void | Promise<void>): Promise<void>;
export function formatInput(value: unknown): string;
/** name 'PropertyFailure'; cause: the error that the check threw. */
export class PropertyFailure extends Error {}
```

| Rule | Detail |
|---|---|
| Number of inputs (R15.12) | Exactly `runs`, unless an input fails. `runs` below 100 for `pure`, or below 20 for `route` or `password`, throws before the first input |
| `route` | Each input must make at least one `callRoute` call, counted in an AsyncLocalStorage scope around the input; an input without one fails the property. `password` is declared by the author and not counted |
| Failure (R15.8) | The first failing input stops the property, which throws a `PropertyFailure` with the message below |
| Printing | `show` of the generator, else `formatInput`: JSON-like, with strings through `JSON.stringify` (control characters and lone surrogates escaped), and `-0`, `NaN`, `Infinity`, bigints, `undefined`, and dates as ISO text. Byte arrays print in hexadecimal up to 4,096 bytes; longer ones print as length, SHA-256, and the first 64 bytes, and the seed and index draw the full value again |
| R22.2 | Error responses inside an input are exempt from the unit-end check of `expectError` |

```text
Property "<label, or the test name>" failed at input 37 of 100 (seed 20261111, the default).
Input: {"username":"fx.courier1","password":"Ａb3ﺍ"}
Cause: AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: ...
Run it again with the same inputs:
  PowerShell: $env:ECOURIER_TEST_SEED='20261111'; node --import ./src/test/harness/setup.ts --test --test-name-pattern="<name>" <file>
  sh:         ECOURIER_TEST_SEED=20261111 node --import ./src/test/harness/setup.ts --test --test-name-pattern='<name>' <file>
```

`<name>` is the test name with regular-expression characters escaped, and `<file>` is the repository-relative form of `t.filePath`.

**State reset (R15.11).** At each unit start, in this order:

| State | Created by | Reset |
|---|---|---|
| Repository store `globalThis.__deliveryflowDbV3` | `repository.ts` in step 8, from the Seeded_Demo_Data | The object stays, because the module holds it in `const db`. Each key of the step-8 copy gets a new `structuredClone` of its array, and keys that the copy lacks are deleted. Functions such as `removeZone`, which assign a new array to `db.zones`, keep working |
| Document storage `globalThis.__deliveryflowFilesV1` | `storage.ts`, step 8 | `files.clear()` and `totalBytes = 0` |
| Failure_Limiter `globalThis.__deliveryflowLimitsV1` | `rate-limit.ts`, step 8 | `clear()`. The limiters that route modules create at load keep using the same Map |
| Fallback signing key `globalThis.__deliveryflowSigningKeyV1` | `signing.ts`, at the first signing call without `APP_SECRET` | Deleted. The next call creates a new key through `??=` (C4) |
| Config_Accessor state `globalThis[Symbol.for('ecourier.config.v1')]` | `accessor.ts` (C2) | `snapshot = undefined`, `resolved.clear()`, `serverStarted = false`; the `overrides` AsyncLocalStorage stays. The next read takes a snapshot of the restored environment, so a test that called `beginServerStart()` leaves nothing behind |
| Request context and log sink: `Symbol.for('ecourier.request-context.v1')`, `Symbol.for('ecourier.log-sink.v1')` | C5, C8 | Nothing to clear. Each AsyncLocalStorage holds a value only inside a `runWithRequestContext` or `withServerLogSink` callback, so no value outlives its request or test. The instances stay, because every copy of those modules shares them |
| `process.env`, `TZ` | Step 4 | The frozen copy |
| Clock | Step 5 | `DEFAULT_EPOCH_MS` |
| Fixture counters, recorded network attempts, unchecked error responses, `tempDir()` folders | Harness | Emptied; the folders are deleted |

After the reset, the Repository holds the Seeded_Demo_Data as this process generated it, the document storage holds no file, and the Failure_Limiter holds no failure: the state of R15.11. `resetState()` repeats the four store rows and the fixture counters inside a unit, for example between the inputs of a `freshState` property. `state.test.ts` guards the registry: after all 30 route files are loaded, every own property of `globalThis` whose name starts with `__deliveryflow` and every symbol whose description starts with `ecourier.` must have a row.

**Fixtures.** Builders write records straight into the store arrays, with no Repository delay and no random ID, and return frozen copies. They work only while the stores are usable (Test units).

```ts
// src/test/harness/fixtures.ts
/** 43 printable ASCII characters, valid by R2.2 and visibly not a real secret; for withTestConfig. */
export const TEST_APP_SECRET = 'ecourier-test-signing-key-not-a-secret-0001';
/** The reference terms of the Existing_Tests: 100 EGP a day, 50 per day order, 70 per night order, day 08:00 to 20:00. */
export const FIXTURE_TERMS: PayTerms;
/** The fixed parts of the Seeded_Demo_Data. Every other seeded value is random and is read during the test. */
export const SEEDED: {
  readonly vendorId: 'v-001';
  readonly vendorSlug: 'fast-delivery';
  readonly applicantIds: readonly string[];       // a-001 to a-018
  readonly applicationCodes: readonly string[];   // #AMZ-1001 to #AMZ-1018
  readonly trackingPassword: '1234';
  readonly portal: { readonly applicantId: 'a-014'; readonly username: 'amz1014'; readonly password: 'demo1234' };
};
export type ApplicantOverrides = Partial<Applicant> & {
  readonly birthDate?: string; readonly gender?: Gender; readonly governorate?: string;
  readonly trackingPassword?: string; readonly checkDigit?: 'valid' | 'mismatch';
};
export interface PortalAccount { readonly applicant: Applicant; readonly username: string; readonly password: string }
export interface Scene {
  readonly vendor: Vendor; readonly zone: ServiceZone; readonly supervisor: Supervisor;
  readonly project: Project; readonly branch: Branch; readonly service: OptionalService;
  readonly applicant: Applicant; readonly courier: Applicant; readonly account: PortalAccount;
}
export const fixtures: {
  vendor(overrides?: Partial<Vendor>): Vendor;
  zone(vendor: Vendor, overrides?: Partial<ServiceZone>): ServiceZone;
  supervisor(vendor: Vendor, overrides?: Partial<Supervisor>): Supervisor;
  project(vendor: Vendor, overrides?: Partial<Project>): Project;
  branch(project: Project, overrides?: Partial<Branch>): Branch;
  service(vendor: Vendor, overrides?: Partial<OptionalService>): OptionalService;
  applicant(vendor: Vendor, overrides?: ApplicantOverrides): Applicant;
  courier(branch: Branch, overrides?: ApplicantOverrides): Applicant;
  portalAccount(applicant: Applicant, options?: { readonly username?: string; readonly password?: string; readonly mustChangePassword?: boolean }): PortalAccount;
  note(applicant: Applicant, overrides?: Partial<ApplicantNote>): ApplicantNote;
  document(applicant: Applicant, type: DocumentTypeCode,
    options?: { readonly file?: SampleFileKind | Uint8Array; readonly date?: string | null; readonly uploadedBy?: DocumentUploader }): ApplicantDocument;
  payslip(courier: Applicant, options: { readonly weekStart: string; readonly status?: PayslipStatus;
    readonly days?: readonly DayInput[]; readonly extras?: Partial<WeeklyExtras> }): Payslip;
  subscription(applicant: Applicant, service: OptionalService,
    options: { readonly startedWeek: string; readonly endedWeek?: string | null }): ServiceSubscription;
  /** A vendor with a zone, a supervisor, a project, a branch in the zone, a service, a new applicant, and a courier with a portal account. */
  scene(): Scene;
};
```

| Field | Fixture value | Reason |
|---|---|---|
| IDs | `fx-<kind>-<n>`, such as `fx-vendor-1`, `fx-applicant-2`, and `fx-payslip-1`; `n` counts from 1 per kind in each unit | The same IDs in every run and order, and never a seeded ID (`v-001`, `a-001`) or a Repository ID (`<prefix>-<UUID>`) |
| Vendor | Slug `fx-vendor-<n>`, status `active`, trial ended 30 days before the clock, plan ending 30 days after it; the other fields shaped like `mockVendor` | Separate from `v-001`, whose applicants carry random values |
| Application code | `#AMZ-` and seven digits from `9000001` | `generateAppCode` makes four- or six-digit codes, and the seeded codes are `#AMZ-1001` to `#AMZ-1018`. The tracking lookup reads it, and `suggestUsername` turns it into a valid username (`amz9000001`) |
| Phone | `012` and eight digits from the counter, such as `01200000001` | Accepted by `normalizeEgyptianMobile`; seeded applicants and supervisors have `010` numbers |
| National ID | Born 25 years before the Cairo_Date of the clock (28 February for 29 February); governorate `88`; sequence from the counter; an odd gender digit for male (default) or an even one for female; the check digit of `nationalIdCheckDigit`, or another digit with `checkDigit: 'mismatch'`. `birth_date`, `gender`, and `governorate_code` come from `parseNationalId` | Valid and of age for any clock from 1925 to 2099. Seeded IDs use other governorates |
| Tracking_Password | `fx-track-<n>`, stored as given in `password_hash`, as `POST /api/applicants` does today (Known_Weak_Behavior, Task 5) | |
| Portal account | Username `fx.courier<n>`; password `Fixture-pass<n>`, hashed with `hashPassword` once per distinct password per process | Passes `usernameError` and `portalPasswordError`; one scrypt run per password |
| Courier | Status `activated`, the branch and its project, `vodafone_cash` to its own phone | A valid Branch_Assignment |
| Times | `created_at`, `updated_at`, `published_at`, and `payout.paid_at`: the instant of the clock | |
| Payslip | `result` from `calculatePayslip` with the current terms of the Branch_Assignment, the given days and extras, and the fees of the Service_Subscriptions that cover the week; `terms_snapshot` holds the same terms; `payout` comes from the courier, with reference `FX-REF-<n>` when paid | The calculation of `savePayslip` |
| Document | Bytes stored with `putFile`; `file_id`, `mime_type`, `size_bytes`, and `original_name` set; the date of the Document_Date_Rule of the type: an expiry one year after the clock, an issue date seven days before it | Real files for `GET /api/files/[fileId]` and the document views |

`files.ts` holds the samples as byte constants. `sampleFile(kind)`, for `jpeg`, `png`, `webp`, and `pdf`, gives the smallest files that `sniffFileType` and `stripImageMetadata` accept; `sampleFile('pdf', { size })` pads with a PDF comment before `%%EOF` to any size from its minimum, for the 8 MiB limits. The rejected samples are `textFile()`, `truncatedPng()`, `pdfWithoutEof()`, and `jpegHeaderOnly()`. `fixtures.test.ts` keeps the builders in line with the store: each record has exactly the keys of the seeded record of its type.

**Requests (R15.2).**

```ts
// src/test/harness/requests.ts
export const TEST_HOST = 'ecourier.test';        // a reserved name (RFC 6761), never looked up
export const TEST_ORIGIN = 'http://ecourier.test';
export type HeaderSet = Readonly<Record<string, string>>;
export type CrossSiteKind = 'foreign_origin' | 'other_port' | 'host_case' | 'null_origin' | 'malformed_origin'
  | 'fetch_cross_site' | 'fetch_same_site' | 'no_origin';
export const headers: {
  sameOrigin(extra?: HeaderSet): HeaderSet;
  sameOriginByFetchMetadata(extra?: HeaderSet): HeaderSet;
  forwardedHost(extra?: HeaderSet): HeaderSet;
  crossSite(kind: CrossSiteKind, extra?: HeaderSet): HeaderSet;
  fromIp(ip: string, extra?: HeaderSet): HeaderSet;    // x-forwarded-for, which clientIp reads
};
export interface FilePart { readonly filename: string; readonly contentType: string; readonly bytes: Uint8Array }
export type MultipartParts = Readonly<Record<string, string | FilePart>> | readonly (readonly [string, string | FilePart])[];
export type MalformedMultipartKind = 'no_content_type' | 'wrong_media_type' | 'missing_boundary' | 'wrong_boundary'
  | 'truncated' | 'no_closing_boundary' | 'not_multipart';
/** Opaque; built only through `body`. */
export interface RequestBody { readonly kind: string }
export const body: {
  none(): RequestBody;
  json(value: unknown): RequestBody;
  text(text: string, contentType?: string): RequestBody;
  multipart(parts: MultipartParts, options?: { readonly contentLength?: 'exact' | 'omit' }): RequestBody;
  /** Bytes of the encoded body, to size a file so that the body meets a limit exactly. */
  multipartLength(parts: MultipartParts): number;
  malformedMultipart(kind: MalformedMultipartKind, parts?: MultipartParts): RequestBody;
  oversize(limit: number, by: 'content_length' | 'stream'): RequestBody;
  stream(chunks: Iterable<Uint8Array> | AsyncIterable<Uint8Array>, contentType: string): RequestBody;
  endless(contentType?: string): RequestBody & { readonly cancelled: Promise<true> };
};
export const sessions: {
  /** The cookie of a Valid_Portal_Session, signed with the key in use; issuedAt defaults to the clock. */
  portal(account: PortalAccount, options?: { readonly issuedAt?: number | string; readonly passwordHash?: string | null;
    readonly tamper?: 'signature' }): Readonly<Record<string, string>>;
  /** A Tracking_Session token for the `token` field of POST /api/track/documents. */
  tracking(applicant: Applicant, options?: { readonly issuedAt?: number | string; readonly tamper?: 'signature' }): string;
  /** Signs in through POST /api/portal/login and returns the cookie that the response set. */
  login(account: PortalAccount, vendor: Vendor): Promise<Readonly<Record<string, string>>>;
};
export interface SetCookie { readonly name: string; readonly value: string; readonly attributes: Readonly<Record<string, string | true>> }
/** The Set-Cookie headers of a response (headers.getSetCookie()), parsed. */
export function cookiesOf(result: RouteResult): readonly SetCookie[];
```

| Header builder | Headers | `isSameOriginRequest` |
|---|---|---|
| `sameOrigin()` | `host: ecourier.test`, `origin: http://ecourier.test` | true |
| `sameOriginByFetchMetadata()` | `host`, `sec-fetch-site: same-origin`, no `origin` | true (R18.14) |
| `forwardedHost()` | `host: internal.ecourier.test`, `x-forwarded-host: ecourier.test`, `origin: https://ecourier.test` | true (R18.10) |
| `crossSite('foreign_origin')` | `origin: https://attacker.example` | false |
| `crossSite('other_port')` | `origin: http://ecourier.test:8443` | false |
| `crossSite('host_case')` | `host: ECOURIER.test`, `origin: http://ecourier.test` | false: the Origin_Host is lowercase, and the comparison is character for character |
| `crossSite('null_origin')`, `crossSite('malformed_origin')` | `origin: null`, `origin: http://` | false |
| `crossSite('fetch_cross_site')`, `crossSite('fetch_same_site')` | No `origin`; `sec-fetch-site: cross-site` or `same-site` | false |
| `crossSite('no_origin')` | Neither header | false |

| Body builder | Body | Headers it sets |
|---|---|---|
| `json(value)` | `JSON.stringify(value)` as UTF-8 | `content-type: application/json`, `content-length` |
| `text(text, contentType)` | The text as UTF-8, such as malformed or non-object JSON | `content-type` (default `application/json`), `content-length` |
| `multipart(parts)` | Encoded by the harness, not by `FormData`, so the bytes are the same in every run: CRLF lines, boundary `ecourier-test-boundary`, file parts with `filename` (UTF-8, with `"` and line breaks percent-encoded as browsers do) and `content-type` | `content-type: multipart/form-data; boundary=…`; `content-length` unless `contentLength: 'omit'` |
| `malformedMultipart(kind)` | A body that `readMultipartForm` cannot read: no content type, `text/plain`, no boundary or another boundary, cut in the middle, no closing boundary, or plain text | As the kind says |
| `oversize(limit, 'content_length')` | A short body with `content-length: <limit + 1>` | A multipart content type |
| `oversize(limit, 'stream')` | `limit + 1` bytes in 64 KiB chunks, without `content-length`. The same zero-filled chunk is enqueued again and again, so the stream adds no memory | A multipart content type |
| `stream(chunks, contentType)`, `endless()` | A `ReadableStream` body without `content-length` (`duplex: 'half'`). `endless` never ends, and its `cancelled` promise resolves when the reader cancels it (R18.11) | The given content type |

Sessions sign through the Signing_Module (C4) with the key in use, so a test that sets `APP_SECRET` with `withTestConfig` builds the session and calls the route inside the same scope. `tamper: 'signature'` replaces the last signature character with another base64url character. An `issuedAt` more than the lifetime in the past gives an expired token, and `passwordHash` signs a portal token for another hash, such as the one from before a password change. Verified: `NextRequest` keeps the `origin`, `host`, and `cookie` headers that a test sets; `requests.test.ts` checks the same for `content-length` and `x-forwarded-host`.

**Route calls (R15.2, R22.1, R22.2).**

```ts
// src/test/harness/routes.ts
import { ROUTE_INVENTORY, type RouteMethod, type RoutePath } from '@/test/routes/inventory';   // C10
export interface RouteCall {
  readonly method: RouteMethod;
  readonly route: RoutePath;                             // the inventory path, such as '/api/applicants/[id]/status'
  readonly params?: Readonly<Record<string, string>>;    // one value per dynamic segment
  readonly query?: Readonly<Record<string, string>>;
  readonly headers?: HeaderSet;                          // default headers.sameOrigin()
  readonly cookies?: Readonly<Record<string, string>>;
  readonly body?: RequestBody;                           // default body.none()
}
export interface RouteResult {
  readonly method: RouteMethod;
  readonly route: RoutePath;
  readonly status: number;
  readonly headers: Headers;
  readonly bytes: Uint8Array;
  readonly text: string;                                 // the bytes as UTF-8
  readonly json: unknown;                                // parsed when the content type is application/json, else undefined
  readonly logLines: readonly string[];                  // the Error_Log_Entries written during the call (C8)
}
export function callRoute(call: RouteCall): Promise<RouteResult>;
export interface ExpectedError { readonly status: number; readonly error: string; readonly code: ErrorCode; readonly field?: string }
/** R22.2 for a JSON_API_Route: status, error, code, field or its absence, request_id equal to x-request-id, no other property. */
export function expectError(result: RouteResult, expected: ExpectedError): void;
/** For GET /api/files/[fileId], which answers errors in plain text. */
export function expectPlainError(result: RouteResult, expected: { readonly status: number; readonly text: string }): void;
```

| Step of `callRoute` | Detail |
|---|---|
| 1 | Throws unless the stores are usable (Test units) |
| 2 | Finds the `ROUTE_INVENTORY` row with this method and path; an unknown pair throws |
| 3 | Imports `<root>/src/app<route>/route.ts` once per process and takes the export named after the method |
| 4 | Builds `http://ecourier.test<route>` with each `[name]` replaced by `encodeURIComponent(params[name])`, then adds `query`. A missing or extra parameter throws |
| 5 | `new NextRequest(url, { method, headers, body, duplex: 'half' })`; `cookies` become one `cookie` header |
| 6 | Calls the handler with `(request, { params })` inside `withServerLogSink(line => logLines.push(line), …)` (C8). No server starts, no port opens, and no middleware runs: eCourier has no `src/middleware.ts` (C13) |
| 7 | Reads the response body once |
| 8 | When `ECOURIER_TEST_ROUTE_HITS_DIR` is set, appends `{"method":"<METHOD>","route":"<inventory path>","status":<n>}` and a line feed to `<dir>/<pid>.jsonl` with `appendFileSync`: the record that the coverage check of `npm test` reads (C12, R22.1) |
| 9 | Counts the call for a `route` property input, and records a 400 to 599 response of a JSON_API_Route outside Property_Test inputs as unchecked |

`expectError` marks its result as checked. At the end of a unit, an unchecked error response fails the unit with `R22.2: the <status> response of <METHOD> <route> was not checked with expectError`. Log lines of a call go to its `logLines`, so an outer `withServerLogSink` receives none of them. C15 lists the expected values per route. C10 names the inventory file and its rows; this component fixes the exports that `routes.ts` and `run-tests.mjs` use: `ROUTE_INVENTORY`, a readonly array of rows with at least `method` and `path`, and the derived types `RouteMethod` and `RoutePath`.

**KNOWN-WEAK names (R22.4).**

```ts
// src/test/harness/names.ts
export type KnownWeakTask = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 'unplanned';
/** 'KNOWN-WEAK(Task 5) <description>' or 'KNOWN-WEAK(unplanned) <description>'; throws for any other task. */
export function knownWeak(task: KnownWeakTask, description: string): string;
export const KNOWN_WEAK_LABEL: RegExp;    // /KNOWN-WEAK\((?:Task (?:[2-9]|1[0-8])|unplanned)\)/
```

Use: `it(knownWeak(5, '[KW-01] POST /api/track compares the Tracking_Password in plain text'), async () => { … })`. The approved plan has 18 tasks (listed in C15), and Task 1 is this feature, so a pinned weakness names Task 2 to 18, or `unplanned`. C15 checks that no test with the label is declared with `skip` or `todo`, and that each Known_Weak_Behavior has exactly one labeled test.

**Network isolation (R15.3).**

| Patched entry point | Covers |
|---|---|
| `net.Socket.prototype.connect` | `net.connect`, `tls.connect`, `http`, `https`, `http2`, and `fetch` and `WebSocket`, whose built-in client connects through `net` (verified for `fetch`: the attempt was stopped before any DNS lookup) |
| `dgram.Socket.prototype.connect` and `send` | UDP |
| `dns.lookup`, `dns.resolve*`, `dns.promises.lookup`, `dns.promises.resolve*` | Name lookups |

| Target | Result |
|---|---|
| `localhost`, `127.0.0.0/8`, `::1`, `::ffff:127.0.0.0/104`, a Unix socket, or a Windows named pipe | Allowed: these work without a network, and the C12 and C13 tests listen on 127.0.0.1 |
| Any other host or address | The socket is destroyed on the next tick with `ERR_TEST_NETWORK_BLOCKED` (`R15.3: tests must not use the network; <kind> to <host>:<port> was blocked`), before a DNS lookup or a packet, and the attempt is recorded. DNS calls fail the same way |
| An attempt recorded during a unit | The unit-end check fails the unit with the list of attempts, also when the code under test caught the error |
| An attempt outside a unit (while a file loads, or in a `before` hook) | The next unit fails with it. With no unit left, `setup.ts` sets `process.exitCode = 1` and writes the attempt to standard error, which fails the Test_File |

With or without a network connection, a test that tries to reach another host fails the same way, and every other test never reaches the network, so the results are the same. No test can depend on Supabase: step 4 removes the Supabase_Variables, `supabaseClient.ts` is imported nowhere (C2), and its host is blocked. No Test_File starts a browser, and `network-guard.test.ts` checks that the Lockfile holds no browser driver. The guard works per process: `childNodeArgs('harness')` gives the `--import` flag of `setup.ts`, `childNodeArgs('resolve')` those of `resolve.ts` and the guard, and `childNodeArgs('guard')` that of the guard alone. Test_Files that start Node.js processes pass one of them.

**Independence (R15.4, R15.6).**

| Source of variation | Mechanism |
|---|---|
| Other Test_Files, run one at a time or concurrently | One process per Test_File (C12). Outside the process: temporary folders come from `tempDir()` (`mkdtemp` under `os.tmpdir()`), ports from port 0, and hit files are per process ID; tests write nothing into the repository |
| Other tests of the file, and their order | The reset at each unit start; inputs keyed by test name, not drawn from a shared stream; fixture counters per unit; concurrent use of the stores refused |
| A run of one test (`--test-name-pattern`) or of one file | The same preload and the same reset; filtered-out tests run no hook (verified) |
| The wall clock | The fixed clock, also while step 8 generates the Seeded_Demo_Data |
| Random values of the Seeded_Demo_Data (`Math.random` in `mockData.ts`) | Tests build fixtures, whose IDs, codes, phones, national IDs, and slugs cannot equal a seeded value, and use only the `SEEDED` values. Other seeded values are read from the Repository during the test and never appear as literals in a Test_File |
| Values that eCourier draws during a test: record IDs, application codes, salts, one-time passwords, Request_IDs, the fallback key | Not seeded: `node:crypto` (C5) and `Math.random` stay as they are. Tests assert their format, or read them from the response and use them; a Baseline_Response comparison treats them as equal by format |
| Time zone, environment variables, Env_Files | Step 4 |
| Network, Supabase, browser | Network isolation |

**Behavior per Runtime_Mode.** The harness runs in Test processes only. Tests reach the Development, Production_Build, and Production_Server rules in-process by wrapping calls in `withTestConfig(values, fn, { mode })` (C2). Nothing in the harness changes a code path of another mode.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R15.1 | `resolve.ts`, with C9's `UploadRejected` change; `route-loading.test.ts` loads all 30 route files |
| R15.2 | `callRoute` with `requests.ts`: the exported handler gets a `NextRequest` with the method, URL, headers, cookies, and JSON, multipart, or streamed body that the test sets, and `{ params }`; no server, port, or middleware |
| R15.3 | `network-guard.ts`; no Supabase_Variables; no browser |
| R15.4 | The fixed clock, per-input streams, fixtures outside the seeded value space, and assertions by format for generated values |
| R15.5 | Step 5 before step 8; `clock.set`, `advance`, and `setCairo` for the rest of a unit; the default instant again at each unit start |
| R15.6 | One process per Test_File, the reset per unit, per-input streams, and the concurrency check |
| R15.7 | `ECOURIER_TEST_SEED`, named in the README, and `DEFAULT_SEED`; `Random.forInput`; the randomness scan of `random.test.ts` |
| R15.8 | The `PropertyFailure` message: the seed, the input index, the printed input, the cause, and the rerun commands |
| R15.9 | The five files stay as they are, and the preload loads them like any Test_File: they import with explicit `.ts` paths and read no clock. `existing-tests.test.ts` |
| R15.10 | Step 4, and the path handling of `resolve.ts` on Windows and Linux. CI covers Linux, and `npm run verify` on the developer machine covers Windows (C12) |
| R15.11 | The reset table |
| R15.12 | `property()`: at least 100 inputs, or 20 for `route` (counted) and `password` |

**Tests.** Self-tests under `src/test/harness/__tests__/`. A "child run" starts `node` with `childNodeArgs` on Test_Files that the test writes to a `tempDir()` folder, and reads the results through the reporter of C12.

| Test_File | Category | Checks |
|---|---|---|
| `resolve.test.ts` | unit | In a child process started with `childNodeArgs('resolve')`: every row of the two resolution tables, including a folder index, a kept query string, a `.tsx` target refused with `ERR_HARNESS_TSX`, a package with an `exports` map left to Node.js, and paths with spaces, `[id]`, and `(group)`. The child's standard error stays empty, so no `MODULE_TYPELESS_PACKAGE_JSON` appears. `paths` in `tsconfig.json` is `{ "@/*": ["./src/*"] }` |
| `route-loading.test.ts` | integration | R15.1: the 30 route files and `src/lib/portal/session.ts` import without an error, and their exported methods equal the 37 rows of `ROUTE_INVENTORY` |
| `clock.test.ts` | unit | R15.5: `DEFAULT_EPOCH_MS` equals `Date.parse(DEFAULT_INSTANT)` and reads as Wednesday 12:00 at GMT+2 in Africa/Cairo; each row of the clock table; the clock stays still across a 20 ms timer; `set`, `advance`, and `setCairo`, which refuses a time in the 2026 spring gap and one in the 2026 autumn overlap and accepts the minutes next to them; the next test starts at the default instant; the seeded vendor `v-001` has a `created_at` 20 days before the default instant. In a child run, a test that never settles fails at `--test-timeout=1000` |
| `timezone.test.ts` | unit | R15.10: with `process.env.TZ` set in turn to UTC, Africa/Cairo, and America/New_York, `cairoToday`, `weekStartOf`, `weekDatesLabel`, `formatIsoDate`, `documentDateError`, and `payoutSheetCsv` give the same output for instants around Cairo midnight between Saturday and Sunday, around UTC midnight, and around the 2026 Cairo DST changes; the next test runs with `TZ=UTC` |
| `random.test.ts` | unit | R15.7: each row of the seed table, with the message of every rejected form; equal streams for equal keys, and different streams when the seed, test name, label, or index differs; `int` bounds, including `min === max`. The randomness scan: no Test_File and no file under `src/test/` other than `random.ts` calls `Math.random`, `randomBytes`, `randomInt`, `randomUUID`, or `getRandomValues`, except on a line marked `// random-ok: <reason>` |
| `generators.test.ts` | unit | Over 1,000 draws each: every value stays in its range; `passwordSample` gives 1 to 64 code units from the Password_Sample ranges without an unpaired surrogate and covers each range; `JSON.parse` rejects every `malformedJsonText`; `jsonValue` gives all six JSON types; `weekStart` gives Sundays from 2000 to 2099; `validWeekInput` stays inside Valid_Week_Input; `nationalId` passes `parseNationalId` and the age rule; every `egyptianMobile` form normalizes to its local number; `bodyCaseFor` meets the quotas of R22.3 for 20 inputs |
| `property.test.ts` | unit | R15.8 in child runs: a failing property reports the seed, the index, the printed input, the cause, and both rerun commands; a rerun with that seed fails at the same input, and another seed draws other inputs. Two child files that declare the same tests in opposite orders draw the same inputs per test. R15.12: `runs: 99` with `pure` and `runs: 19` with `route` are refused, and a `route` input without a route call fails |
| `state.test.ts` | integration | R15.11 and R15.6 in a child run of two generated Test_Files with the same two tests in opposite orders. The changing test touches every row of the reset table: a zone through `callRoute`, a stored file, a Failure_Limiter failure, a signing key, the config snapshot after `beginServerStart()`, `process.env`, and the clock. The checking test finds the state of R15.11: the Repository equal to the step-8 copy, no file, no limiter entry, no signing key, the normalized environment, and the default instant. Each test also passes alone with `--test-name-pattern`. In-process: the Repository object stays the same (a fixture is visible through `getVendorById`); subtests share their unit's state; fixtures in a `describe` body and in concurrent units throw; after all route files load, the `globalThis` stores and `ecourier.` symbols equal the registry |
| `fixtures.test.ts` | integration | Each builder's record has exactly the keys of the seeded record of its type, and the Repository's readers return it. National IDs pass `parseNationalId` and the age rule at the default clock and at clocks set to 2000-01-01 and 2099-12-31. Fixture IDs, codes, phones, national IDs, and slugs differ from every seeded value. `SEEDED` matches the Seeded_Demo_Data. `fixtures.payslip` equals `calculatePayslip` for its inputs. The sample files pass `sniffFileType` and `stripImageMetadata`, and the rejected samples do not. `sessions.portal` gives a Valid_Portal_Session (a portal route answers 2xx), and `sessions.login` succeeds |
| `requests.test.ts` | security | The last column of the header table through `isSameOriginRequest`. `body.multipart` reads back through `readMultipartForm` as the given parts, Arabic file names included; every `malformedMultipart` kind fails to read; both `oversize` forms raise `BodyTooLarge`; the reader cancels `endless`. `NextRequest` keeps the `host`, `x-forwarded-host`, `content-length`, and `cookie` headers that the builders set |
| `routes.test.ts` | integration | `callRoute` refuses unknown pairs and missing or extra parameters, passes `params`, captures log lines, never calls `net.Server.prototype.listen` (spied with `t.mock.method`), and writes hit lines in C12's format only when `ECOURIER_TEST_ROUTE_HITS_DIR` is set. `expectError` fails for each wrong part. In a child run, an unchecked error response fails its unit with the R22.2 message, and one inside a Property_Test input does not |
| `network-guard.test.ts` | unit | R15.3 in a child run with the guard: `fetch` of `https://example.invalid/`, `http.get` of `203.0.113.1`, `net.connect` to a host name, `tls.connect`, `dns.lookup`, and a UDP `send` each fail with `ERR_TEST_NETWORK_BLOCKED` and fail their test, also when the error is caught. A server on 127.0.0.1 port 0 answers through `127.0.0.1` and `localhost`. The Lockfile has no `playwright`, `puppeteer`, `selenium-webdriver`, `webdriverio`, or `cypress` package |
| `environment.test.ts` | security | R15.10 in child runs whose environment sets every Config_Schema variable (valid and invalid values), `NODE_ENV` to `production`, `development`, and `x`, `NEXT_PUBLIC_EXTRA`, `NEXT_RUNTIME=nodejs`, `NEXT_PHASE=phase-production-build`, `TZ=America/New_York`, and, on Windows, mixed-case names: `runtimeMode()` is Test, `getConfig` gives each default or `undefined`, `NODE_ENV` is `test`, and `TZ` is `UTC`. The orchestrator check over a table of `execArgv` and `NODE_TEST_CONTEXT` values. No application module imports `@next/env`, and the Test marker text appears only in `setup.ts` and `accessor.ts` |
| `names.test.ts` | unit | R22.4: `knownWeak` output for tasks 2 to 18 and `unplanned`; tasks 0, 1, 19, and 2.5 refused; `KNOWN_WEAK_LABEL` matches exactly those forms |
| `existing-tests.test.ts` | unit | R15.9: the five Existing_Tests files, with CRLF read as LF, have the SHA-256 values recorded when this feature starts, and a child run of them under the preload reports 35 passing tests |

**Assumptions and open questions (C14).**

| # | Item | Why it is open |
|---|---|---|
| 1 | R15.11's "test" is read as the test unit: subtests created with `t.test()` share their unit's state and run in the order the unit awaits them | A reset before each subtest would remove the state that its parent test built |
| 2 | The default instant is 2026-11-11 12:00 at UTC+02:00 | Any fixed instant meets R15.5; this one avoids summer time, week boundaries, and midnight |
| 3 | Test processes run with `TZ=UTC`, and `timezone.test.ts` checks the date code under three zones | R15.10 allows the harness to fix the zone; the check keeps zone-dependent code visible |
| 4 | `Math.random` stays unseeded; fixtures keep tests independent of the Seeded_Demo_Data | Seeding would fix the demo data but hide a test that depends on it (R15.4) |
| 5 | No shrinking. Byte inputs above 4,096 bytes print as length, hash, and first bytes | The seed and the index reproduce the full input (R15.8) |
| 6 | The harness counts route calls per `route` input but not hashes per `password` input | Counting hashes would need a hook into the Password_Module |
| 7 | KNOWN-WEAK labels name Task 2 to 18 or `unplanned` | The approved plan has 18 tasks (C15), and Task 1 is this feature. The steering file `structure.md` still says "Task 1 of 5" |
| 8 | Child processes get the network guard only through `childNodeArgs` | The guard patches the process that loads it |
| 9 | `Intl` formatting without a date argument reads the real clock | It calls the built-in `Date.now`, not the global `Date` |
| 10 | Store helpers refuse concurrent tests, and a file's own `afterEach` hooks cannot use them | node:test runs root hooks in the order of registration, so the harness's `afterEach` runs first |
| 11 | The inventory exports `ROUTE_INVENTORY`, `RouteMethod`, and `RoutePath` | C10 names the file and its rows, not its exports |
| 12 | The orchestrator check of step 1 guards against a later Node.js release; 24.19.0 does not preload the orchestrator. A change to that, to root hooks, or to `module.registerHooks` shows first in `resolve.test.ts`, `state.test.ts`, and `existing-tests.test.ts` | Behaviors verified on 24.19.0 only |

### C15. Test suites, route coverage, and KNOWN-WEAK labels (Requirements 16 to 22)

**Responsibility.** Pin today's behavior with Characterization_Tests: payroll calculation and money (R16), the payslip lifecycle and week saving (R17), the security modules (R18), applications, tracking, and applicant management (R19), the courier portal (R20), and subscriptions (R21). Give every Route_Handler a Route_Test with a 2xx answer, and label every pinned weakness (R22). All Test_Files use the harness of C14 (`callRoute`, `expectError`, fixtures, `property()`, `knownWeak`) and run under the runner of C12, which checks route coverage after `npm test`. C15 also owns the one code change of R16 to R22: Behavior change 6 in `src/lib/security/password.ts` (R18.4).

#### Test_File layout

The design has 76 Test_Files: the 5 Existing_Tests, 60 files that C1 to C14 name, and 11 new files of C15. Two of the new files, `payroll-week-save.test.ts` and `rate-limits.test.ts`, are the ones that C10 refers to. Placement rules for the C15 files:

- The Existing_Tests stay byte-identical (R15.9). New tests of their modules go in new files beside them, named `<module>-properties.test.ts`.
- A test of one library module goes in the `__tests__` folder beside that module. The payslip status rules live in the route handler `src/app/api/payroll/payslips/[id]/status/route.ts`, not in a library module, so they stay in `payroll.test.ts` (C10).
- Route_Tests go in `src/test/routes/`, a few files per area, under the names that C10 gave. Repository scans go in `src/test/repo/`.
- Each file except the Existing_Tests starts with the category line of C12, picked by R13.5's precedence. A test that needs runnable fixture files writes them under `os.tmpdir()` (C12).
- `src/test/routes/inventory.ts` (C10) and the modules of `src/test/harness/` (C14) are helpers, not Test_Files.

| Test_File | Category | Component | Requirements |
|---|---|---|---|
| `src/lib/__tests__/money-properties.test.ts` | unit | C15 | R16.9 to R16.12 |
| `src/lib/__tests__/money.test.ts` | unit | existing | R13.8, R15.9 |
| `src/lib/config/__tests__/accessor-process.test.ts` | security | C2 | R4.3, R4.9, R4.11 |
| `src/lib/config/__tests__/accessor.test.ts` | security | C2 | R4.2, R4.4, R4.5, R4.7, R4.10 |
| `src/lib/config/__tests__/client-boundary.test.ts` | security | C2 | R4.6 |
| `src/lib/config/__tests__/env-access.test.ts` | security | C2 | R4.1, R4.8 |
| `src/lib/config/__tests__/env-example.test.ts` | security | C2 | R2.18, R2.19, R2.22, R3.8 |
| `src/lib/config/__tests__/schema.test.ts` | security | C2 | R2.1 to R2.6, R2.12, R2.14, R2.15 |
| `src/lib/config/__tests__/startup-guard.test.ts` | security | C3 | R3.6, R3.13, R3.19 |
| `src/lib/config/__tests__/startup-report.test.ts` | security | C3 | R3.3 to R3.14, R3.16 to R3.19 |
| `src/lib/config/__tests__/validator.test.ts` | security | C2 | R2.7 to R2.11, R2.13, R2.16, R2.17, R2.21, R3.3 to R3.5, R3.12 |
| `src/lib/http/__tests__/body-reader-usage.test.ts` | unit | C9 | R7.7, R7.8 (C10 checklist item 3) |
| `src/lib/http/__tests__/body-readers.test.ts` | security | C9 | R7.7, R7.8, R11.1, R11.2, R11.4 at reader level; R18.11 for `readMultipartForm` |
| `src/lib/http/__tests__/envelope.test.ts` | security | C6 | R7.1 to R7.3, R7.6, R10.1 to R10.4 |
| `src/lib/http/__tests__/error-code-usage.test.ts` | unit | C6 | R7.10, R7.11, R10.7 |
| `src/lib/http/__tests__/error-codes.test.ts` | unit | C6 | R7.4, R7.5 |
| `src/lib/http/__tests__/log-writers.test.ts` | security | C8 | R6.8 |
| `src/lib/http/__tests__/log.test.ts` | security | C8 | R8.4, R8.5, R9.1, R9.3 to R9.5 |
| `src/lib/http/__tests__/request-context.test.ts` | unit | C5 | R6.1 to R6.4 |
| `src/lib/http/__tests__/request-guards.test.ts` | security | C15 | R18.10, R18.11, R18.14 |
| `src/lib/http/__tests__/route-migration.test.ts` | unit | C10 | R7.1, R7.6 to R7.8, R7.10 (checklist items 1, 2, and 4 to 6); the inventory equals the discovered handlers (R22.1) |
| `src/lib/http/__tests__/route-wrapper.test.ts` | security | C7, with rows in C5 and C8 | R6.3, R6.5 to R6.9, R8.1 to R8.3, R8.6, R9.2, R9.6 |
| `src/lib/payroll/__tests__/engine-properties.test.ts` | unit | C15 | R16.1 to R16.7, R16.13 to R16.15 |
| `src/lib/payroll/__tests__/engine.test.ts` | unit | existing | R16.8 (its reference case), R13.8, R15.9 |
| `src/lib/payroll/__tests__/payout-sheet.test.ts` | unit | existing | R13.8, R15.9 |
| `src/lib/payroll/__tests__/rules.test.ts` | unit | existing | R13.8, R15.9 |
| `src/lib/portal/__tests__/data.test.ts` | integration | C15 | R17.28, R17.29 (`portalPayslips`, `portalPayslip`) |
| `src/lib/portal/__tests__/subscriptions.test.ts` | integration | C15 | R21.1 to R21.3 (`effectiveWeekFor` reads Payslips from the Repository) |
| `src/lib/security/__tests__/password-properties.test.ts` | security | C15 | R18.1 to R18.9, R18.13; R18.4 with Behavior change 6 |
| `src/lib/security/__tests__/password.test.ts` | security | existing | R13.8, R15.9 |
| `src/lib/security/__tests__/rate-limit.test.ts` | security | C15 | R18.12, R18.15, R22.7 (KW-08) |
| `src/lib/security/__tests__/signing-reference.test.ts` | security | C4 | R5.4 |
| `src/lib/security/__tests__/signing.test.ts` | security | C4 | R5.1 to R5.3, R5.5 to R5.9 |
| `src/lib/uploads/__tests__/process.test.ts` | unit | C9 | R15.1 for the upload modules |
| `src/test/harness/__tests__/clock.test.ts` | unit | C14 | R15.5 |
| `src/test/harness/__tests__/environment.test.ts` | security | C14 | R15.10 |
| `src/test/harness/__tests__/existing-tests.test.ts` | unit | C14 | R15.9 |
| `src/test/harness/__tests__/fixtures.test.ts` | integration | C14 | R15.4 |
| `src/test/harness/__tests__/generators.test.ts` | unit | C14 | Generator ranges; the body quotas of R22.3 |
| `src/test/harness/__tests__/names.test.ts` | unit | C14 | R22.4 (`knownWeak`, `KNOWN_WEAK_LABEL`) |
| `src/test/harness/__tests__/network-guard.test.ts` | unit | C14 | R15.3 |
| `src/test/harness/__tests__/property.test.ts` | unit | C14 | R15.8, R15.12 |
| `src/test/harness/__tests__/random.test.ts` | unit | C14 | R15.7 |
| `src/test/harness/__tests__/requests.test.ts` | security | C14 | R15.2; the header cases of R18.10 and R18.14 |
| `src/test/harness/__tests__/resolve.test.ts` | unit | C14 | R15.1, R15.10 (paths) |
| `src/test/harness/__tests__/route-loading.test.ts` | integration | C14 | R15.1 |
| `src/test/harness/__tests__/routes.test.ts` | integration | C14 | R15.2; hit lines (R22.1); `expectError` (R22.2) |
| `src/test/harness/__tests__/state.test.ts` | integration | C14 | R15.6, R15.11 |
| `src/test/harness/__tests__/timezone.test.ts` | unit | C14 | R15.10 |
| `src/test/repo/child-env.test.ts` | security | C12 | R13.14, R14.9 |
| `src/test/repo/ci-workflow.test.ts` | unit | C11 | R1.4, R12.1 to R12.6, R12.12 to R12.15, R12.18 to R12.20 |
| `src/test/repo/engine-check.test.ts` | unit | C1 | R1.3, R1.6 |
| `src/test/repo/env-files.test.ts` | security | C12 | R12.19 |
| `src/test/repo/known-weak-labels.test.ts` | unit | C15 | R22.4 |
| `src/test/repo/npm-scripts.test.ts` | unit | C12 | R13.1 to R13.3, R13.7, R13.11 |
| `src/test/repo/processes.test.ts` | unit | C13, with a row in C12 | R14.8 |
| `src/test/repo/readme.test.ts` | unit | C1, with rows in C6, C11, and C12 | R1.5, R7.14, R12.17; the "Scripts" section |
| `src/test/repo/run-tests.test.ts` | unit | C12 | R13.8, R13.9, R13.13, R22.1 |
| `src/test/repo/start-cases.test.ts` | security | C13 | R14.5 to R14.8, R14.11 |
| `src/test/repo/test-files.test.ts` | unit | C12 | R13.4 to R13.6, R13.8 |
| `src/test/repo/toolchain.test.ts` | unit | C1 | R1.1, R1.2, R1.7, R1.8 |
| `src/test/repo/ui-consumers.test.ts` | unit | C6 | R10.8 |
| `src/test/routes/applicant-documents.test.ts` | integration | C10 | Every error of the two file-2 handlers (R7.12, R10.1); R11.4 |
| `src/test/routes/applicant-management.test.ts` | integration | C10 | R11.5, R19.28 to R19.34, R22.6 for notes (KW-07); KW-02, KW-09, KW-10, KW-13 |
| `src/test/routes/applications.test.ts` | integration | C10 | R7.11, R10.7, R11.4, R19.1 to R19.18 (KW-01) |
| `src/test/routes/files.test.ts` | integration | C10 | R7.13, R8.2 |
| `src/test/routes/malformed-bodies.test.ts` | integration | C10 | R11.1 to R11.7, R22.3, R22.8 |
| `src/test/routes/payroll-week-save.test.ts` | integration | C15, cited in C10 | `PUT /api/payroll/payslips`: R17.13 (unknown Applicant), R17.16 to R17.24, R17.27 |
| `src/test/routes/payroll.test.ts` | integration | C10 | The other payroll handlers: R17.1 to R17.16, R17.25 to R17.27 |
| `src/test/routes/portal-subscriptions.test.ts` | integration | C10 | R21.4 to R21.15 |
| `src/test/routes/portal.test.ts` | integration | C10 | R7.10, R10.6, R20.1 to R20.5, R20.8 to R20.13, R20.15 to R20.18 |
| `src/test/routes/projects-services.test.ts` | integration | C10 | Every error of files 8 and 19 to 23 (R10.1); the arrays of Behavior change 5 (R11.2) |
| `src/test/routes/rate-limits.test.ts` | security | C15, cited in C10 | R19.23, R20.6, R20.7, R20.14: the Failure_Limiter through the routes |
| `src/test/routes/staff-without-sign-in.test.ts` | integration | C15 | R22.5 (KW-05); a 2xx for each Staff_Handler (R22.1) |
| `src/test/routes/tracking.test.ts` | integration | C10 | R7.10, R11.5, R11.6, R19.19 to R19.22, R19.24 to R19.27; R19.3 and R19.4 for `POST /api/track/documents` |
| `src/test/routes/vendor-settings.test.ts` | integration | C10 | R11.5, R11.6, R21.16 to R21.18 (KW-03, KW-04), R22.6 for zones (KW-06); KW-11, KW-12 |

Every file under `src/test/routes/` also checks, for each response it receives, `x-request-id` (R6.5), the per-route envelope criteria that C6 gives the Route_Tests (R7.7 to R7.12, R7.15, R10.1, R10.2, R10.4 to R10.6), the success bodies and headers (R10.5), and the error assertions of R22.2 through `expectError` (C14).

#### Route coverage (R22.1, R22.5)

After `npm test`, `run-tests.mjs` fails the run when a Route_Handler of `src/test/routes/inventory.ts` has no hit with a status from 200 to 299 (C12). The table names the test of record for each hit. All files are in `src/test/routes/`. Staff marks the Staff_Handlers.

| # | Route_Handler | Staff | Test_File | 2xx test |
|---|---|---|---|---|
| 1 | `POST /api/applicants` | no | `applications.test.ts` | R19.1 stores a valid application (201) |
| 2 | `GET /api/applicants/[id]/documents` | yes | `applicant-documents.test.ts` | lists the document views of an Applicant |
| 2 | `POST /api/applicants/[id]/documents` | yes | `applicant-documents.test.ts` | stores a staff upload as the current document |
| 3 | `GET /api/applicants/[id]/notes` | yes | `applicant-management.test.ts` | lists the notes, Internal_Notes included |
| 3 | `POST /api/applicants/[id]/notes` | yes | `applicant-management.test.ts` | adds a note with every property set |
| 4 | `POST /api/applicants/[id]/portal-account` | yes | `applicant-management.test.ts` | R19.31 creates a portal account (201) |
| 5 | `PATCH /api/applicants/[id]/status` | yes | `applicant-management.test.ts` | R19.28 sets each of the six statuses |
| 6 | `PATCH /api/applicants/[id]/supervisor` | yes | `applicant-management.test.ts` | assigns a supervisor of the Vendor |
| 7 | `PATCH /api/applicants/[id]/work` | yes | `applicant-management.test.ts` | sets the zone, branch, and payout details |
| 8 | `PATCH /api/branches/[id]` | yes | `projects-services.test.ts` | updates a branch |
| 9 | `GET /api/files/[fileId]` | no | `files.test.ts` | serves a signed link with its headers |
| 10 | `GET /api/payroll/payslips` | yes | `payroll.test.ts` | lists the Payslips of a Courier |
| 10 | `PUT /api/payroll/payslips` | yes | `payroll-week-save.test.ts` | R17.17 creates a draft Payslip (201) |
| 11 | `PATCH /api/payroll/payslips/[id]/status` | yes | `payroll.test.ts` | R17.1 publishes a draft |
| 11 | `DELETE /api/payroll/payslips/[id]/status` | yes | `payroll.test.ts` | R17.14 deletes a draft |
| 12 | `GET /api/payroll/weeks/[weekStart]` | yes | `payroll.test.ts` | loads the week of a Vendor |
| 13 | `GET /api/payroll/weeks/[weekStart]/payout-sheet` | yes | `payroll.test.ts` | R17.25 lists the published Payslips as CSV |
| 14 | `POST /api/portal/login` | no | `portal.test.ts` | R20.1 signs in a Portal_User |
| 15 | `POST /api/portal/logout` | no | `portal.test.ts` | R20.17 clears the cookie |
| 16 | `POST /api/portal/password` | no | `portal.test.ts` | R20.8 changes the password |
| 17 | `PATCH /api/portal/payout-method` | no | `portal.test.ts` | R20.15 stores the payout details |
| 18 | `GET /api/portal/subscriptions` | no | `portal-subscriptions.test.ts` | R21.4 lists the services and weeks |
| 18 | `POST /api/portal/subscriptions` | no | `portal-subscriptions.test.ts` | R21.5 subscribes to an active service |
| 19 | `GET /api/projects` | yes | `projects-services.test.ts` | lists the projects of a Vendor |
| 19 | `POST /api/projects` | yes | `projects-services.test.ts` | creates a project |
| 20 | `PATCH /api/projects/[id]` | yes | `projects-services.test.ts` | updates a project |
| 21 | `POST /api/projects/[id]/branches` | yes | `projects-services.test.ts` | adds a branch |
| 22 | `GET /api/services` | yes | `projects-services.test.ts` | lists the services of a Vendor |
| 22 | `POST /api/services` | yes | `projects-services.test.ts` | creates a service |
| 23 | `PATCH /api/services/[id]` | yes | `projects-services.test.ts` | updates a service |
| 24 | `POST /api/supervisors` | yes | `vendor-settings.test.ts` | adds a supervisor |
| 25 | `DELETE /api/supervisors/[id]` | yes | `vendor-settings.test.ts` | removes a supervisor |
| 26 | `POST /api/track` | no | `tracking.test.ts` | R19.19 signs in with code, phone, and password |
| 27 | `POST /api/track/documents` | no | `tracking.test.ts` | R19.24 uploads with a Tracking_Session (201) |
| 28 | `PATCH /api/vendors/[id]` | yes | `vendor-settings.test.ts` | R21.16 sets `subscription_status` |
| 29 | `POST /api/zones` | yes | `vendor-settings.test.ts` | adds a zone |
| 30 | `DELETE /api/zones/[id]` | yes | `vendor-settings.test.ts` | removes a zone |

Two other sources also produce 2xx hits: `staff-without-sign-in.test.ts` for the 27 Staff_Handlers, and the valid body of R22.8 in `malformed-bodies.test.ts` for the 21 JSON_Body_Handlers. The tests of record do not depend on them, so coverage holds when Task 3 turns the R22.5 tests into refusal checks.

**R22.5.** One file pins the Known_Weak_Behavior for every Staff_Handler.

| Part | Design |
|---|---|
| File | `src/test/routes/staff-without-sign-in.test.ts` (integration) |
| Handler list | `ROUTE_INVENTORY.filter((row) => row.staff)` from `src/test/routes/inventory.ts` (C10, C14), in inventory order. A Staff_Handler added to the inventory gets a test without an edit to this file |
| Cases | `STAFF_CASES`, keyed `<METHOD> <path>`: a function that builds its fixtures (C14) and returns a `RouteCall` with valid inputs, the default `headers.sameOrigin()`, and no `cookies` |
| Test per handler | Named `knownWeak(3, '[KW-05] <METHOD> <path> answers 2xx without sign-in')`, written once in the loop as a template literal. It fails with `R22.5: add a valid request for <METHOD> <path> to STAFF_CASES` when the case is missing, asserts that the `RouteCall` has no `cookies` and no `authorization` or `cookie` header, and asserts a status from 200 to 299 |
| Extra test | Unlabeled: every `STAFF_CASES` key is a Staff_Handler |

How the inventory marks a Staff_Handler: each `ROUTE_INVENTORY` row has `staff: boolean`, computed in `inventory.ts` as `!NON_STAFF.has(key)` with `key` = `<METHOD> <path>`. `NON_STAFF` names the ten Route_Handlers that the glossary excludes: `POST /api/applicants`, `POST /api/track`, `POST /api/track/documents`, `GET /api/files/[fileId]`, and the six under `/api/portal/`. A new row is therefore a Staff_Handler unless someone adds it to `NON_STAFF`, as the glossary defines Staff_Handlers by exclusion. The computation needs no import, so `run-tests.mjs` still loads the file with type stripping alone (C12), and `route-migration.test.ts` pins the count of 27 (C10).

#### KNOWN-WEAK labels (R22.4)

The approved production-readiness plan has 18 tasks. A label names Task 2 to 18, or `unplanned` (C14).

| Task | Scope | Task | Scope |
|---|---|---|---|
| 1 | Guardrails: this feature, never a label | 10 | Manual contracts and entitlements |
| 2 | Tenant, membership, and permission schema | 11 | Onboarding and invitations |
| 3 | Staff authentication | 12 | Observability, support, and analytics |
| 4 | Authorization: RLS, RBAC, and audit | 13 | Imports, pagination, and safe exports |
| 5 | Supabase recruitment and private documents; hashes the Tracking_Password | 14 | Privacy, security, and launch certification |
| 6 | Governed activation and Courier records | 15 | Shifts |
| 7 | Persisted organization configuration and B2B clients | 16 | Yard safety |
| 8 | Transaction-safe payroll and subscriptions | 17 | Dispatch MVP |
| 9 | Courier portal identity: revocable sessions and durable rate limits | 18 | Incidents, disputes, and reconciliation |

Each row below is one Known_Weak_Behavior with exactly one labeled test declaration. The `[KW-nn]` ID at the start of the test description ties the test to its row. The labels are proposals to confirm, except KW-01, whose task R19.18 sets. "C10 only" marks a Known_Weak_Behavior that C10 lists and that no requirement names; R10.1 and R10.5 keep it, so its test pins the Baseline_Response.

| ID | Criterion | Behavior | Test_File | Proposed label | Reason | Status |
|---|---|---|---|---|---|---|
| KW-01 | R19.18 | `POST /api/applicants` stores the `password` value in `password_hash` without trimming or hashing, and `POST /api/track` compares it in plain text | `src/test/routes/applications.test.ts` | `KNOWN-WEAK(Task 5)` | Task 5 hashes the Tracking_Password | Set by R19.18 |
| KW-02 | R19.30 | `PATCH /api/applicants/[id]/status` answers an unknown ID with 404 and the English `Not found` | `src/test/routes/applicant-management.test.ts` | `KNOWN-WEAK(Task 5)` | Task 5 moves the applicant routes to Supabase and rewrites their lookups | To confirm |
| KW-03 | R21.17 | `PATCH /api/vendors/[id]` answers an unknown ID with 404 and the English `Vendor not found` | `src/test/routes/vendor-settings.test.ts` | `KNOWN-WEAK(Task 10)` | Task 10 replaces the Vendor plan update with contracts and entitlements | To confirm |
| KW-04 | R21.18 | `PATCH /api/vendors/[id]` sets every top-level property of a JSON object as sent; one subtest per body of R21.18 | `src/test/routes/vendor-settings.test.ts` | `KNOWN-WEAK(Task 10)` | As KW-03 | To confirm |
| KW-05 | R22.5 | A Staff_Handler answers 2xx without a cookie or an `authorization` header; one test per Staff_Handler (27 today) | `src/test/routes/staff-without-sign-in.test.ts` | `KNOWN-WEAK(Task 3)` | Task 3 adds staff authentication | To confirm |
| KW-06 | R22.6 | `POST /api/zones` stores a JSON object as sent, also with an empty or missing `zoneName` or a `vendorId` of no Vendor | `src/test/routes/vendor-settings.test.ts` | `KNOWN-WEAK(Task 7)` | Task 7 persists the organization configuration, zones included | To confirm |
| KW-07 | R22.6 | `POST /api/applicants/[id]/notes` stores a JSON object as sent, also with an empty or missing `message` or an `[id]` of no Applicant | `src/test/routes/applicant-management.test.ts` | `KNOWN-WEAK(Task 5)` | Task 5 moves notes to Supabase, where `applicant_notes` references `applicants` (`0001_init.sql`) | To confirm |
| KW-08 | R22.7 | A Failure_Limiter key blocked in one Node.js process is not blocked in a newly started one, a child started with `childNodeArgs('harness')` (C14) | `src/lib/security/__tests__/rate-limit.test.ts` | `KNOWN-WEAK(Task 9)` | Task 9 makes the rate limits durable | To confirm |
| KW-09 | C10 only | `PATCH /api/applicants/[id]/supervisor` answers an unknown ID with 404 and the English `Not found` | `src/test/routes/applicant-management.test.ts` | `KNOWN-WEAK(Task 5)` | As KW-02 | To confirm |
| KW-10 | C10 only | `PATCH /api/applicants/[id]/supervisor` stores any truthy `supervisorId` as sent, without checking that the supervisor exists or works for the Vendor | `src/test/routes/applicant-management.test.ts` | `KNOWN-WEAK(Task 5)` | In `0001_init.sql`, `assigned_supervisor_id` references `supervisors`; the key does not check the Vendor, which may fall to Task 4 | To confirm |
| KW-11 | C10 only | `POST /api/supervisors` stores `vendorId` and `email` as sent, of any JSON type | `src/test/routes/vendor-settings.test.ts` | `KNOWN-WEAK(Task 7)` | Task 7 persists supervisors with the organization configuration | To confirm |
| KW-12 | C10 only | `DELETE /api/zones/[id]` and `DELETE /api/supervisors/[id]` answer 200 for an unknown ID | `src/test/routes/vendor-settings.test.ts` | `KNOWN-WEAK(Task 7)` | As KW-11 | To confirm |
| KW-13 | C10 only | `GET /api/applicants/[id]/notes` answers 200 and an empty list for an unknown ID | `src/test/routes/applicant-management.test.ts` | `KNOWN-WEAK(Task 5)` | As KW-02. Internal_Notes reach callers without sign-in through KW-05 | To confirm |

**Static scan.** `src/test/repo/known-weak-labels.test.ts` (unit) holds the table above as `KNOWN_WEAK_ROWS` (`id`, `file`, `task`) and checks every Test_File against it.

Decision: the scan reads test names from source, parsed with `ts.createSourceFile` from the installed `typescript` package (5.5.4, a devDependency, without type checking), as `route-migration.test.ts` does (C10). Reading the reporter output of C12 was rejected for two reasons:

- The JSON reporter of C12 records only `test:summary` events and failed top-level tests, and each Test_File runs in its own process, so no Test_File sees the test names of the others. Names would need a new reporter event and a new after-run check in `run-tests.mjs`, which only `npm test` runs.
- A run reports only the tests that ran. A category script, `--test-name-pattern`, or a `skip` decided at run time hides a declaration, while the source shows every declaration with its options.

The cost is that a label must be readable without running the file (rule 3).

| # | Rule |
|---|---|
| 1 | Files: every Test_File that `discoverTestFiles` (C12) returns, except `src/test/harness/__tests__/names.test.ts`, which tests the label strings, and this file |
| 2 | Test calls: calls of `test`, `it`, `describe`, and `suite` bound by an import from `node:test` (named, renamed, default, or namespace), of their `.skip`, `.todo`, and `.only` members, and of a `.test` member of any value (subtests such as `t.test`) |
| 3 | Label form: a test name is labeled when it is a `knownWeak(<task>, <description>)` call. `<task>` is a numeric literal or `'unplanned'`; `<description>` is a string literal, or a template literal whose fixed start is `[KW-nn] `. The scan builds the label as `knownWeak` does and requires a match of `KNOWN_WEAK_LABEL` (C14). The text `KNOWN-WEAK` in any string or template literal, a `knownWeak()` call that is not the name of a test call, and a description without an ID fail |
| 4 | No skip or todo: neither the labeled call nor any test or suite call around it uses a `.skip` or `.todo` member (`describe.skip`, `it.todo`) or an options object with a `skip` or `todo` property (`{ skip }` included), and their options, when present, are object literals. Inside the labeled test's callback, no `.skip` or `.todo` member is called (`t.skip()`, `t.todo()`, `t.test.skip()`) and no object literal has a `skip` or `todo` property. The labeled call is not inside an `if`, a `switch`, a conditional expression, or a logical operator, so a condition cannot drop it |
| 5 | Rows: each row of `KNOWN_WEAK_ROWS` has exactly one labeled call site with its ID, in its file, with its task, and every labeled call site carries the ID of a row. The KW-05 call site sits in the per-handler loop of `staff-without-sign-in.test.ts`, which declares one test per Staff_Handler |
| 6 | Each failure names `file:line`, the rule number, and the ID |

#### Tests for Requirement 16: payroll calculation and money

The R16 tests are unit tests of two pure modules: no fixture, no store, no configuration, and the default clock, which neither module reads. Each row is one `test()` named after its criterion, such as `R16.1 net is gross minus deductions`, holding one `property()` of kind `pure` unless the row says example. Short file names: `engine-properties` is `src/lib/payroll/__tests__/engine-properties.test.ts`, `engine` the existing `engine.test.ts` beside it, and `money-properties` is `src/lib/__tests__/money-properties.test.ts`. "The model" is the reference model of the notes.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R16.1 | `engine-properties` | `net_piasters === gross_piasters - deductions_piasters`; shape-3 inputs have a net below 0 | property, `validWeekInput()`, 100 | — |
| R16.2 | `engine-properties` | Gross and deduction total equal the sums of the `earning` and of the `deduction` line amounts | property, `validWeekInput()`, 100 | — |
| R16.3 | `engine-properties` | `days` holds the model's 7 dates in order, each with the orders of its entry, or 0 and 0 | property, `validWeekInput()`, 100 | — |
| R16.4 | `engine-properties` | `worked` exactly when day plus night orders are at least 1; `worked_days` counts those days | property, `validWeekInput()`, 100 | — |
| R16.5 | `engine-properties` | `Number.isSafeInteger` for the gross, deduction total, net, every line amount, and the four amounts of every day | property, `validWeekInput()`, 100 | — |
| R16.6 | `engine-properties` | The input, a `structuredClone` of it, and a copy with shuffled day entries give `deepStrictEqual` results | property, `validWeekInput()` chained with `Random.shuffle` of the entries, 100 | — |
| R16.7 | `engine-properties` | `assert.throws(() => calculatePayslip(input), RangeError)` | property, `invalidWeekInput`, 102 (6 per kind) | — |
| R16.8 | `engine` | The existing `calculatePayslip › matches the reference case: net 4,648 EGP` | example | None; the file stays byte-identical (R15.9) |
| R16.9 | `money-properties` | `parseEgpToPiasters(piastersToInput(n)) === n` | property, `amountPiasters(1, 10 ** 12)`, 100 | — |
| R16.10 | `money-properties` | `parseEgpToPiasters(formatPiastersFigure(n)) === n` | property, `amountPiasters(0, 10 ** 12)`, 100 | — |
| R16.11 | `money-properties` | `piastersToInput(0) === ''` | example | — |
| R16.12 | `money-properties` | The result is `null`. Boundary pair: the text of n piasters with the maximum n gives n, with n - 1 gives `null` | property, `invalidMoneyText`, 120 (20 per kind) | — |
| R16.13 | `engine-properties` | Each day's `daily_piasters`, `day_orders_piasters`, `night_orders_piasters`, and `total_piasters` equal the model's | property, `validWeekInput()`, 100 | — |
| R16.14 | `engine-properties` | Gross equals the sum of the 7 day totals and the five extras; deduction total equals the sum of the service fees and manual deductions | property, `validWeekInput()`, 100 | — |
| R16.15 | `engine-properties` | `exceptions` deep-equals the model's list | property, `validWeekInput()`, 100 | — |

**How `validWeekInput()` (C14) covers Valid_Week_Input.** Every draw stays inside the glossary ranges, which `generators.test.ts` checks:

| Part | Draw |
|---|---|
| Week_Start | `weekStart()`: Sundays of 2000 to 2099, the first and the last often |
| Day entries | `integer(0, 7)` entries on distinct dates of the week, in random order; each order count `integer(0, 200)` |
| Pay_Terms | Absent with probability 1/8; else the three amounts `piasters()`, night pay `bool()`, and both window times `hhmm()` |
| Extras, fees, deductions | The five amounts `piasters()` each; `integer(0, 10)` service fees and as many manual deductions, each of `piasters()`; labels, notes, and reasons `text()` of 0 to 30 code units, blank included |
| Shape, by input index mod 8 | 0: no Pay_Terms. 1: Pay_Terms that pay nothing (daily amount and day-order rate 0; night pay off, or on at rate 0). 2: no worked day (no entry, or entries with 0 orders). 3: Pay_Terms amounts and extras from `piasters(1_000)`, order counts of at most 20, and one deduction of `integer(300_000, 10_000_000)`; the gross is at most 292,000, so the net is below 0. 4: every count and amount at its maximum, for a gross of 28,120,000,000 piasters. 5 to 7: unconstrained |

In 100 inputs each Payslip_Exception therefore appears at least 12 times, `piasters()` draws 0, 1, 99, 100, and 10,000,000 often, and shape 4 gives R16.5 the largest totals of the range.

**Reference model.** About 30 lines in `engine-properties` recompute the result from the input with integer `+` and `*` only: the 7 dates through `Date.UTC` (built in under the harness clock), each day's three pay amounts and total (night orders at the day-order rate when night pay is off; every rate 0 without Pay_Terms), the gross, the deduction total, and the exception list in the order of R16.15. It uses none of the date helpers of `engine.ts`, so R16.3 checks them instead of reusing them.

**What the properties pin.** Every amount that the engine returns is a safe integer of piasters (R16.5), and a fraction fails `Number.isSafeInteger`. The round trips of R16.9 and R16.10 cover the whole range up to 10^12 piasters; a parser that went through floating point and truncated, such as `Math.trunc(parseFloat(text) * 100)`, fails at `0.29` (28 piasters). Which lines appear with amount 0 is not pinned: the engine leaves most of them out but keeps a day-order line with a rate above 0 and no orders, and R16.2 and R16.14 hold either way.

**`amountPiasters(min, max)`.** Half `integer(min, max)`, whose ends come often; a quarter whole pounds; a quarter amounts ending in 01, 05, 10, 50, or 99 piasters, so the texts hold fractions such as `.05` and `.50`.

**`invalidWeekInput` (R16.7).** A Valid_Week_Input with one change, the kind by input index mod 17: a Week_Start not written YYYY-MM-DD (`2026-1-4`, `2026/01/04`, ` 2026-01-04`, empty), not in the calendar (29 February of a common year, 31 April, month 13), or not a Sunday; a day-entry date of the first two kinds, 1 to 400 days outside the week, or equal to another entry's date; one value set to a negative integer, a fraction, `NaN`, `Infinity`, `2 ** 53`, or the string `'5'`, among day orders, night orders, daily amount, day-order rate, night-order rate (night pay on or off), one of the five extras, a service fee, and a manual deduction; a day-window start or end of `24:00`, `8:00`, `08:60`, `08:00:00`, empty, or written in Arabic-Indic digits.

**`invalidMoneyText` (R16.12).** By input index mod 6: empty or only whitespace (spaces, tabs, line feeds, U+00A0, U+3000); a `-` inserted anywhere in a valid text; a Latin, Arabic, or full-width letter inserted anywhere, `e` included (`1e3`); 13 to 20 digits before the point, with leading zeros, commas, or Arabic-Indic digits; 3 to 6 digits after `.` or `٫`; a valid text of n ≥ 1 piasters with a maximum of `integer(0, n - 1)`. Valid texts come from `piastersToInput` and `formatPiastersFigure`, a third of them rewritten in Arabic-Indic digits.

**R16.8.** The existing reference case already asserts the gross of 469,800, the deduction total of 5,000, the net of 464,800, and no exception. R15.9 keeps `engine.test.ts` byte-identical, so every new engine test goes in `engine-properties`.

#### Tests for Requirement 17: payslip lifecycle and week saving

Short file names: `payroll` and `week-save` are `src/test/routes/payroll.test.ts` and `src/test/routes/payroll-week-save.test.ts`; `data` is `src/lib/portal/__tests__/data.test.ts`. Setup terms of the table:

- Scene: `fixtures.scene()`. W is `2026-11-08`, the Week_Start of the default instant. `slip(status)` is `fixtures.payslip(scene.courier, { weekStart: W, status, days })` with 10 day orders on W unless the row says otherwise.
- ZERO_TERMS: `FIXTURE_TERMS` with daily amount and day-order rate 0 and night pay off, as the `terms_override` of a `fixtures.branch`; a `slip` of a Courier on that branch lists `MISSING_TERMS`. Only a fixture can hold such terms, since `readPayTerms` refuses them.
- Stale: a published `slip` saved again with the same days and extras through `PUT /api/payroll/payslips` after `clock.advance(60_000)`, so that `updated_after_publish_at` is set.
- `t+`: `clock.advance(60_000)` just before the request. An expected time is `new Date(clock.now()).toISOString()`, so a handler that kept a fixture time fails.
- Route properties have kind `route` and `freshState: true` and build their scene inside the input. Their error answers are asserted with `expectError` too, with the message, code, and field of the C10 row of the handler.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R17.1 | `payroll` | `publish` answers 200 with `published`, `published_at` at the clock, and `updated_after_publish_at` null | example, 8: draft and Stale, each with the 4 subsets of `NO_WORKED_DAYS` and `NEGATIVE_NET` | Days and deductions per subset; `t+` |
| R17.2 | `payroll` | `publish` answers 409 for a paid `slip`, for a draft and a published one with ZERO_TERMS, and with the paid message for a paid one with ZERO_TERMS | example, 4 | ZERO_TERMS |
| R17.3 | `payroll` | `unpublish` answers 200 with `draft` and both times null | example | Stale |
| R17.4 | `payroll` | `unpublish` of a draft and of a paid `slip` answers 409 | example, 2 | — |
| R17.5 | `payroll` | `pay` against the payout model of the notes; a 200 has `paid`, the model's `payout`, and `paid_at` at the clock | property, `payCase`, 60 | Per input: a Courier with the stored details, a published `slip`, then `updateApplicantWork` to the Courier details; `t+` |
| R17.6 | `payroll` | `pay` of a draft or paid `slip` answers 409, with payout fields from `payCase` and `jsonValue()` | property, 20 | — |
| R17.7 | `payroll` | The 400 `method` answers of the R17.5 property. Examples: a stored `instapay` wins over the Courier's later `cash`; request `method: 'crypto'` gives 400 over a valid stored method; `method: null` falls through to the stored method | R17.5 property; example, 3 | As R17.5 |
| R17.8 | `payroll` | The 400 `account` answers of the R17.5 property. Examples: request `account: '  '` gives 400 over a stored account; `account: 5` falls back to the stored account; a stored `''` gives 400 although the Courier has an account | R17.5 property; example, 3 | As R17.5 |
| R17.9 | `payroll` | `reopen` against the reason model; a 200 has `published`, reference and `paid_at` null, method and account kept, and `updated_after_publish_at` at the clock | property, `reasonCase`, 40 | Paid `slip`; `t+` |
| R17.10 | `payroll` | `reopen` of a draft or published `slip` answers 409, with `reason` from `reasonCase` | property, 20 | — |
| R17.11 | `payroll` | The 400 `reason` answers of the R17.9 property | R17.9 property | — |
| R17.12 | `payroll` | A JSON object whose `action` is deleted or set to `Publish`, `pay `, `''`, a number, `null`, an array, or an object answers 400 `validation_failed` without field | property, `jsonValue({ types: ['object'] })`, 20 | `slip` of a random status |
| R17.13 | `payroll`, `week-save` | 404 for an unknown Payslip ID with `PATCH`, whatever the body (`jsonValue()`, `malformedJsonText()`, valid actions), or `DELETE`; and for an unknown `applicant_id` in a valid week body | property, 20 per file | IDs: `text()` of 0 to 80 code units over printable ASCII and Arabic letters, drawn again when a record has the ID |
| R17.14 | `payroll` | `DELETE` of a draft answers 200 `{ ok: true }`, and `getPayslipById` gives null | example | — |
| R17.15 | `payroll` | `DELETE` of a published and of a paid `slip` answers 409 | example, 2 | — |
| R17.16 | `payroll`, `week-save` | After each success, `getNotesByApplicant` has exactly one more note, with `is_public_to_applicant` false and `weekLabel(W)` in its message | example, 5 (publish, republish, unpublish, pay, reopen) and 2 (create, published recalculation) | — |
| R17.17 | `week-save` | A create answers 201 with a draft whose terms snapshot, project, and branch are those of the Branch_Assignment, and whose `result` equals `calculatePayslip` of the request | example, 3: branch terms, project default terms, inactive branch and project | — |
| R17.18 | `week-save` | A recalculation answers 200 with the same ID and status; terms snapshot, project, and branch stay unless `refresh_terms` is `true` | example, 10: draft and published × `refresh_terms` absent, `true`, `false`, `'true'`, `1` | After the create, `updateBranch` changes the first branch's terms and `updateApplicantWork` moves the Courier to a branch of a second project |
| R17.19 | `week-save` | Published at T0, recalculated after `clock.advance(3_600_000)`: `published_at` T0, `updated_after_publish_at` T0 + 1 h | example | — |
| R17.20 | `week-save` | A valid body with one broken rule answers 400 `validation_failed` with the rule's field, also when its `applicant_id` names no Applicant (half the inputs) | property, `brokenWeekBody`, 32 (2 per field) | — |
| R17.21 | `week-save` | Statuses `new`, `screening`, `documents_pending`, `onboarding`, and `rejected` answer 409 without field, as does a `rejected` Applicant without a branch | example, 6 | Valid Branch_Assignment except in the last case |
| R17.22 | `week-save` | No `branch_id`, an unknown branch, a branch of a missing project, a project of another Vendor: 409 `branch_id` | example, 4 | — |
| R17.23 | `week-save` | A paid `slip` for W answers 409 | example | — |
| R17.24 | `week-save` | The `SERVICE_FEE` lines equal, as a multiset, one line per covering subscription at the service's current fee | property, 20 | 1 to 4 services; subscriptions starting W - 14 to W + 7 days, ending never or after the start; some services made inactive and some fees changed with `updateService` after subscribing; odd inputs recalculate a draft saved before the change |
| R17.25 | `payroll` | The CSV has exactly the published rows for `status` absent, `published`, `paid`, `draft`, `ALL`, ` all`, empty, or `text()` (drawn again when it gives `all`) | property, 20 | Draft, two published, and paid Payslips of the Vendor for W; Payslips of another Vendor and of W - 7 days |
| R17.26 | `payroll` | `status=all` gives one row per Payslip of the Vendor and week | example | As R17.25 |
| R17.27 | `payroll`, `week-save` | `expectUnchanged` on every 4xx example of the two files, and a property of mixed requests | property, 40 per file | — |
| R17.28 | `data` | `portalPayslips(c)` equals the model | property, `pure`, 100, `freshState` | Per input 3 Couriers, each with Payslips on up to 6 distinct weeks of random statuses |
| R17.29 | `data` | `portalPayslip(c, id)` is null for each draft of c and each Payslip of another Courier, seeded ones included | property, `pure`, 100, `freshState` | As R17.28 |

**Check order and statuses.** Each handler answers with its first failing check:

| Request | Checks in order | Success |
|---|---|---|
| `PATCH …/status` | Payslip exists (404) · its Courier exists (404) · body readable (400 `invalid_request`) · `action` known (400) | Per action |
| `publish` | Not paid (409) · result without `MISSING_TERMS` (409) | Draft or published → `published`; `published_at` now; `updated_after_publish_at` null |
| `unpublish` | Published (409) | → `draft`; both times null |
| `pay` | Not paid (409) · not draft (409) · method (400 `method`) · account (400 `account`) | Published → `paid`; `payout` replaced; `paid_at` now |
| `reopen` | Paid (409) · reason (400 `reason`) | → `published`; reference and `paid_at` null; `updated_after_publish_at` now |
| `DELETE …/status` | Payslip exists (404) · draft (409) | Removed; `{ ok: true }` |
| `PUT /api/payroll/payslips` | `readPayslipWeekInput` (400, its first broken rule) · Applicant (404) · `activated` (409) · Branch_Assignment (409 `branch_id`) · no paid Payslip for the week (409) · current terms (409; unreachable through the API, as every project has `default_terms`) | 201 new draft; 200 recalculated, ID and status kept |

Cases that fail two checks pin the order: a paid `slip` with ZERO_TERMS (R17.2), `pay` of a draft with an invalid method (R17.6), `reopen` of a draft without a reason (R17.10), a `rejected` Applicant without a branch (R17.21), and a broken body that names no Applicant (R17.20). The C10 answers that no R17 criterion names, such as the second 404 and `vendorId مطلوب`, get one example each in the file of their handler; the unreachable 409 uses a project fixture whose `default_terms` is cast to null.

**Payout model (R17.5, R17.7, R17.8).** `payCase` draws the request `method` (absent, null, a payout method, or `''`, `CASH`, `paypal`, 5, `true`, `{}`); the stored and the Courier method (null or a payout method); the request `account` (absent, null, 5, or text, possibly blank or padded); the stored and the Courier account (null, `''`, or text); and `reference` (absent, 7, blank, or 1 to 120 code units with padding). The model follows the handler's `??` chain. The method is the first present, non-null value of request, stored, and Courier method; anything but `vodafone_cash`, `instapay`, `cash`, or `bank` gives the 400 `method`. The account is the trimmed request value when that is a string, else the stored account `??` the Courier account, untrimmed; it is null for `cash`, and a missing or empty account gives the 400 `account` for the other three. The reference is `trim().slice(0, 80)` of a non-blank string, else null. `slice` counts UTF-16 code units, and `payCase` draws BMP characters only, so no cut splits a surrogate pair (assumption: the characters of R17.5 are code units).

The stored step matters because `savePayslip` copies the Courier's payout details into the Payslip at every save: a Courier who changes them in the portal after the last save is paid with the copy. The tests pin that order as current behavior, without a label. Whether it should carry `KNOWN-WEAK(Task 8)` is an open question for the closing section; with the label, the R17.7 example "a stored `instapay` wins over the Courier's later `cash`" becomes the labeled test and gets a KW row.

**Reason model (R17.9, R17.11).** `reasonCase` draws `reason` absent, of another JSON type, or as text of 0 to 10 code units padded with spaces, tabs, line feeds, or U+00A0, with lengths 2 and 3 after trimming drawn often. The answer is 200 exactly when `reason` is a string of at least 3 code units after `trim()`.

**`brokenWeekBody` (R17.20).** A valid body with one rule broken, by input index mod 16, one kind per field that `readPayslipWeekInput` names: `applicant_id`, `week_start`, `days.<i>`, `days.<i>.day_orders`, `days.<i>.night_orders`, the five `extras.<amount>` fields, `extras.other_earning_note`, `extras.deductions`, `extras.deductions.<i>`, and its `label`, `amount_piasters`, and `reason`. The expected field comes from the generator, the expected message from `readPayslipWeekInput` on the same body.

**`expectUnchanged` (R17.27).** `expectUnchanged(call)` takes `structuredClone` copies of the store's `payslips` and `notes` arrays (`globalThis.__deliveryflowDbV3`, as the C14 state reset reads it), calls the route, and, when the status is 400 to 499, asserts that both arrays deep-equal the copies. It and the scene helpers (`slip`, ZERO_TERMS, Stale, a valid week body) live in `src/test/routes/payroll-support.ts`, a helper module like `inventory.ts`, not a Test_File. The R17.27 properties draw method, action, fields, and body from the pools of R17.5 to R17.13 and R17.20, on a `slip` of random status, so their answers spread over 200, 400, 404, and 409.

**Service fees (R17.24).** Fees come from `integer(1, 1_000_000)`: `readServiceInput` refuses a weekly fee of 0, and the engine leaves out a 0-fee line, so no service that the API can create or edit breaks "one line per subscription". A subscription covers W when its start week is on or before W and its end week is unset or after W (`subscriptionCoversWeek`).

**CSV (R17.25, R17.26).** The test reads the sheet with a CSV reader of about 15 lines (BOM removed, CRLF rows, quoted cells) and checks the data rows by count and by their status column, `PAYSLIP_STATUS_META[status].label`.

**Portal_Data_Module (R17.28, R17.29).** `portalPayslips` filters `getPayslipsByApplicant`, which sorts by Week_Start, newest first. The model is the input plan without drafts, sorted the same way; a Courier has at most one Payslip per week, as `savePayslip` keeps it, so the order has no ties. `portalPayslip` is checked for every pair of input Courier and stored Payslip ID: the Payslip when it is the Courier's and not a draft, else null. The seeded Payslips of `v-001` serve as Payslips of other Couriers. These tests call the Repository directly, so their kind is `pure` (no route call), with `freshState`.

#### Tests for Requirement 18: security modules

Short file names: `password-properties` and `rate-limit` are in `src/lib/security/__tests__/`, `request-guards` in `src/lib/http/__tests__/`. They use no fixture, no Repository data, and no configuration; only `rate-limit` moves the clock. `hashChecked(p)` is the file's wrapper of `hashPassword`, which applies the R18.5 checks to every hash it returns.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R18.1 | `password-properties` | `verifyPassword(p, hashChecked(p))` is true | property `password`, `passwordSample()`, 20 | — |
| R18.2 | `password-properties` | `verifyPassword(q, hashChecked(p))` is false | property `password`, `differentPair`, 20 | — |
| R18.3 | `password-properties` | `verifyPassword(v, hashChecked(p))` is true | property `password`, `nfkcVariant`, 20 | — |
| R18.4 | `password-properties` | `verifyPassword` returns false without throwing. Examples: each power of two from 65,536 to 1,048,576 as the cost, with a valid salt and hash; and, on the other side of the bound, a Stored_Hash that the test builds with `scryptSync` at cost 1,024 verifies true | property, `malformedStored`, 102 (17 per kind); example, 6 | No scrypt run in the property; fixed salt in the examples |
| R18.5 | `password-properties` | `hashPassword(p)` matches `^scrypt\$32768\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$`, its salt and hash decode to 16 and 32 bytes, and its salt is not in the file's Set of salts | property `password`, `passwordSample()`, 20 | — |
| R18.6 | `password-properties` | `portalPasswordError(s) === null` exactly when the model accepts `s` | property, `passwordRuleText`, 200 | — |
| R18.7 | `password-properties` | `usernameError(s) === null` exactly when the model accepts `s` | property, `usernameText`, 200 | — |
| R18.8 | `password-properties` | `normalizeUsername(normalizeUsername(s)) === normalizeUsername(s)` | property, `usernameText`, 100 | — |
| R18.9 | `password-properties` | `generateInitialPassword()` has 10 characters of the alphabet, a letter, and a digit, passes `portalPasswordError`, and is not in the Set of earlier results | property, `gen.constant(undefined)`, 1,000 | — |
| R18.10 | `request-guards` | `isSameOriginRequest(request)` equals the Origin model | property, `originCase`, 200 | `new Request` with the drawn headers |
| R18.11 | `request-guards` | `readLimitedBody(request, limit)` rejects with `BodyTooLarge` exactly when the model says too large, else returns the body bytes; examples without waiting for the end | property, `limitedBodyCase`, 100; example, 2 | Streams built in the test |
| R18.12 | `rate-limit` | `isBlocked` after every step equals the window model | property, `limiterSteps`, 100, `freshState`; example at 900,000 ms | `clock.advance`; default `now` arguments |
| R18.13 | `password-properties` | `verifyPassword(PRE_FEATURE_PASSWORD, PRE_FEATURE_HASH)` is true | example | Constants recorded before Behavior change 6 |
| R18.14 | `request-guards` | `isSameOriginRequest(request)` equals the Sec-Fetch-Site model | property, `noOriginCase`, 100 | As R18.10 |
| R18.15 | `rate-limit` | The reset steps of the R18.12 property; example with two limiter names and the keys `x` and `x:y` | R18.12 property; example | As R18.12 |

**Behavior change 6 (R18.4).** Today `verifyPassword` accepts a cost part whose value is a power of two from 1,024 to 1,048,576. From 65,536 on, `scryptSync` with `maxmem` 64 MiB throws `ERR_CRYPTO_INVALID_SCRYPT_PARAMS` (memory limit exceeded): scrypt needs 128 × r × (N + 2 + p) bytes, 67,111,936 at N = 65,536, r = 8, and p = 1, above the 67,108,864 of `maxmem`. The throw leaves `verifyPassword`, whose `try` covers only the base64url decoding. The change, in `verifyPassword` only: the bound `cost > 1_048_576` becomes `cost > COST`, where `COST` is the 32,768 that `hashPassword` writes. Every stored value that R18.4 rejects then returns false at a check that runs before `scryptSync`:

| Stored value | Check |
|---|---|
| Null, undefined, or empty | `!stored` |
| Not 4 parts separated by `$`, or a first part other than `scrypt` | Part count and prefix |
| A cost that is not a power of two from 1,024 to 32,768, including 65,536 to 1,048,576 | `cost = Number(part)` as today; false unless a safe integer from 1,024 to `COST` with `(cost & (cost - 1)) === 0` |
| A salt that decodes to 0 bytes; a hash that does not decode to exactly 32 bytes | Decoded lengths; Node.js base64url decoding skips invalid characters and does not throw |

At a cost of at most 32,768, scrypt needs about 32 MiB, so the one `scryptSync` call left stays within `maxmem` whatever the password. `hashPassword`, `KEY_LENGTH`, `COST`, the salt length, and the format stay as they are, so R18.5 and R18.13 hold for hashes from before and after the change. A cost written in a form that `Number` reads as a valid cost, such as `0x8000` or ` 32768`, stays accepted; `malformedStored` draws no such form, so the tests pin neither choice. The R18.4 examples fail before the change, by the throw, and pass after it.

**R18.13 constant.** Before it edits `password.ts`, the implementation runs the current `hashPassword` once, from a one-line Node.js script that imports `src/lib/security/password.ts`, on `PRE_FEATURE_PASSWORD = 'Courier2026مندوب'` (Latin letters, digits, and Arabic letters; a test value that no account uses). It writes the printed Stored_Hash into `password-properties` as the constant `PRE_FEATURE_HASH`, with a comment naming the commit it came from, and never regenerates it. The constant catches a change of scrypt parameters, NFKC handling, or encoding that R18.1 misses, since R18.1 hashes and verifies with the same code. It is a literal, so the randomness scan of C14 does not apply.

**Password generators.**

- `differentPair` (R18.2): p from `passwordSample()`; q by input index mod 4: one code unit of p replaced by another from `PASSWORD_SAMPLE_RANGES`; the case of one ASCII or full-width letter flipped (when p has no letter, one code unit becomes a letter first); one code unit inserted, or removed when p already has 64; an independent `passwordSample()`. q stays a Password_Sample. A pair with equal NFKC forms, such as a presentation form against its letter, is drawn again, up to 10 times, before the next kind is used.
- `nfkcVariant` (R18.3): p from `passwordSample()`, drawn again until it holds a character with another NFKC spelling. v replaces at least one such character: printable ASCII with its full-width form (U+FF01 to U+FF5E, U+3000 for the space) and back; an Arabic letter with one of its presentation forms, from a table that the file builds at load by grouping U+FE80 to U+FEFC by NFKC form, and back; U+0622 to U+0626 with their canonical decompositions, a base letter followed by U+0653, U+0654, or U+0655. The check first asserts `v !== p` and equal NFKC forms.
- `malformedStored` (R18.4), by input index mod 6: null, undefined, or empty; 1 to 3 or 5 to 8 parts; a first part of `Scrypt`, `scrypt `, `bcrypt`, or empty; a cost that is a power of two from 2^16 to 2^30 or from 1 to 512, an integer from 1,025 to 32,767 that is not a power of two, 0, negative, a fraction, `NaN`, `1e400`, or text; a salt part of `''`, `=`, or `!!`; a hash part that decodes to 0 to 31 or 33 to 64 bytes. The last three kinds keep the other parts valid, with bytes from the seeded `Random` rather than `randomBytes` (randomness scan, C14). The password is a `passwordSample()`.
- `passwordRuleText` (R18.6): 0 to 80 code units, with 7, 8, 64, and 65 drawn often, from ASCII digits and letters, the space, Arabic-Indic digits, Arabic letters, astral characters (2 code units each), and unpaired surrogates. The model counts code units: 8 to 64 of them, at least one from U+0030 to U+0039, and at least one outside that range.
- `usernameText` (R18.7, R18.8): a core of 3 to 25 characters that fits the pattern or breaks it (a first `.` or `_`, a `-`, `@`, an inner space, an Arabic or full-width letter), then random upper case, padding that `trim` removes (space, tab, line feed, U+00A0, U+FEFF), and characters with special lower-case mappings: `İ` (U+0130) lowercases to two code units and is refused; the Kelvin sign U+212A lowercases to ASCII `k`, so a name with it can pass. The R18.7 model applies Username_Normalization and checks length and characters with code-unit comparisons, not with `USERNAME_PATTERN`.
- R18.9: `generateInitialPassword` draws from `node:crypto`, so its outputs do not follow the run seed, and the input is a constant. The test builds the 54-character alphabet itself, from the 62 ASCII letters and digits without `0`, `1`, `i`, `I`, `l`, `L`, `o`, and `O`. A repeat among 1,000 draws from about 54^10 values has a chance below 10^-11.

**Timing of `password-properties`.** Scrypt at cost 32,768 runs 141 times: 40 each in R18.1 to R18.3 (one hash and one verification per input), 20 in R18.5, and 1 in R18.13. At 50 to 100 ms each, the file takes 7 to 14 seconds, and each `password` property 1 to 4 seconds, well within the 60-second `--test-timeout` of C12. The R18.4 property runs no scrypt, because every value fails a check before it, and the other properties take milliseconds. The four `password` properties therefore stay at the minimum of 20 inputs.

**Request_Guard (R18.10, R18.14).** The tests call `isSameOriginRequest(new Request('http://ecourier.test/', { headers }))`. Each model reads the headers back through `request.headers.get`, so it sees the values after the Fetch rules (names lowercase, leading and trailing spaces and tabs removed).

- `originCase` (R18.10): a non-empty Origin with scheme `http`, `https`, `ws`, or `file`; host `ecourier.test`, its upper-case form, another name, `127.0.0.1`, `[::1]`, or a punycode name; no port, the default port, or another one; or `null`, or an unparsable value (`http://`, `ecourier.test`, `http://a b`, port 99999). Host and X-Forwarded-Host are each absent, equal to the Origin_Host, equal except for case or port, or another value; Sec-Fetch-Site is absent, `same-origin`, `same-site`, `cross-site`, or `none`. Model: same-origin exactly when `new URL(origin).host` does not throw and equals one of the two header values.
- `noOriginCase` (R18.14): Origin absent or empty; Sec-Fetch-Site absent, `same-origin`, `Same-Origin`, `same-origin, same-origin` (two headers), `same-site`, `cross-site`, `none`, or a random token, with padding that the Fetch rules remove; Host and X-Forwarded-Host random. Model: same-origin exactly when the value read back is `same-origin`.

`requests.test.ts` (C14) checks the named header sets of `headers` against the same function.

**Body reader (R18.11).** `limitedBodyCase`: a limit of `integer(0, 262_144)`; a body of limit - 1 (at least 0), limit, or limit + 1 bytes, or of `integer(0, 2 * limit + 1)`, sent as a `ReadableStream` in chunks of `integer(1, 65_536)` bytes (`duplex: 'half'`); Content-Length absent, the body size, the limit, limit + 1, a value that `Number` reads (`1e3`, `0x10`, empty), or one that it does not (`abc`). Model: too large exactly when Content-Length is present with a finite `Number` value above the limit, or the body has more bytes than the limit. The two examples wait at most 2 seconds on a real timer, so a regression fails fast instead of at the 60-second limit: a stream that never ends, with limit 1,024, rejects with `BodyTooLarge` and has its `cancel` callback run; `content-length: 1025` over such a stream rejects before any read, with `request.bodyUsed` false. The tests build their `Request` objects as `body.endless()` does for `callRoute`; the `readMultipartForm` part of R18.11 is in `body-readers.test.ts` (C9).

**Failure_Limiter (R18.12, R18.15).** `limiterSteps`: a failure limit of `integer(1, 10)`, a window of `integer(1, 20)` ms, and 1 to 40 steps, each a failure, a check, a reset, or `clock.advance(integer(0, 25))`, on limiter `a` or `b` (created per input as `a<index>` and `b<index>` with the same limit and window) and a key among `10.0.0.1`, `::1`, and `amz1014`. The calls leave out `now`, so they read the harness clock. The model keeps a failure count and a window start per limiter and key: a failure opens a window at the current time when the key has no open window, and otherwise adds 1 without moving the start; a window is open while the time since its start is at most the window length; a check is blocked exactly when the window is open and holds at least the limit; a reset deletes that one entry. The short windows make steps land exactly on start + window, and one millisecond later, often. Examples: with the routes' window of 900,000 ms and limit 8, a key with 8 failures is blocked at start + 900,000 and not at start + 900,001, where a new failure opens a window with count 1; with `x` and `x:y` blocked under limiter `a` and `x` blocked under `b`, `a.reset('x')` unblocks only `x` under `a`, which then needs the full limit again, while the other two stay blocked until their own windows close.

**No route in R18.** No R18 criterion needs a route. The limits that routes build on the Failure_Limiter (R19.23, R20.6, R20.7, R20.14) are tested in `src/test/routes/rate-limits.test.ts` with Requirements 19 and 20.

#### Tests for Requirement 19: applications, tracking, and applicant management

Short file names: `applications`, `tracking`, `management`, and `rate-limits` are `applications.test.ts`, `tracking.test.ts`, `applicant-management.test.ts`, and `rate-limits.test.ts` in `src/test/routes/`. Their generators and models live in `src/test/routes/applicant-support.ts`, a helper module like `payroll-support.ts`, not a Test_File. Setup terms of the table:

- Scene, `t+`, and route properties as in R17. Error answers are asserted with `expectError` and the message, code, and field of the C10 row of the handler.
- Apply: `POST /api/applicants` with `body.multipart(parts)` for the scene Vendor, which gets a second `fixtures.zone`. Track: `POST /api/track` with `body.json({ code, phone, password })`. Upload: `POST /api/track/documents` with the parts `token`, `type`, `date`, and `file`; the token comes from `sessions.tracking`, the cookie from `sessions.portal`.
- `expectNoWrite(call)`: copies the store's `applicants` and `notes` arrays with `structuredClone`, and the file IDs and `totalBytes` of the document store (`globalThis.__deliveryflowFilesV1`), calls the route, and, for a status from 400 to 599, asserts that all four equal their copies.
- MAX_FILE and BIG_FILE: `sampleFile('pdf', { size })` of 8,388,608 and 8,388,609 bytes, built once per file. Store full: the document store's `totalBytes` set to 268,435,455, one byte under the 256 MiB cap of `storage.ts`; the C14 reset sets it back to 0.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R19.1 | `applications` | 201 with exactly `application_code` and `id`; one new Applicant with that ID, status `new`, null supervisor, project, branch, payout method, and payout account, no portal account, both times at the clock, a code of `#AMZ-` and 4 digits that no other Applicant has, and exactly the included files of its Applicable_Document_Types as documents. Example: the code has 6 digits when every 4-digit code is taken | property, `validApplication`, 40; example | Example: copies of a fixture Applicant of another Vendor hold every free code from `#AMZ-1000` to `#AMZ-9999` |
| R19.2 | `applications` | The stored `national_id`, `phone`, `birth_date`, `governorate_code`, and `gender` equal the identity model, while the request writes the ID and phone in other forms and sends contrary `birth_date`, `governorate_code`, and `gender` parts | R19.1 property | — |
| R19.3 | `applications`, `tracking` | Each `headers.crossSite` kind gets 403 `forbidden_origin` for an otherwise valid request, under `expectNoWrite`; `sameOriginByFetchMetadata()` and `forwardedHost()` get 201 | example, 10 per file | Upload: a valid token |
| R19.4 | `applications`, `tracking` | The four size examples of the notes | example, 4 per file | — |
| R19.5 | `applications` | 400 `validation_failed`, the input's field, and the message of its rule function on the drawn value | R19.17 property | — |
| R19.6 | `applications` | 400 `vehicle_type` with `اختر وسيلة النقل` | R19.17 property | — |
| R19.7 | `applications` | 400 `national_id` with the underage message before the 18th birthday; 201 on it and on the day after; the same for a 29 February birth date | example, 6; R19.17 property | `clock.setCairo`, see the notes |
| R19.8 | `applications` | 404 `not_found` without field for a missing, unknown, or upper-cased `vendor_id` | R19.17 property | — |
| R19.9 | `applications` | 400 `zone_id` for a missing or unknown zone and for a zone of another Vendor | R19.17 property | — |
| R19.10 | `applications` | 409 `duplicate`, field `national_id`, when an Applicant of the same Vendor, of any status, holds the stored form of an ID that the request writes in another form | R19.17 property | — |
| R19.11 | `applications` | 409 `duplicate`, field `phone`, in the same way; when both are held, the field is `national_id` | R19.17 property | — |
| R19.12 | `applications` | 201 when only an Applicant of another Vendor holds the stored ID and phone | R19.1 property, half of its inputs | A fixture Applicant of a second Vendor |
| R19.13 | `applications` | 400 `doc_national_id_front` or `doc_national_id_back` with `ارفع <label>` | R19.17 property | — |
| R19.14 | `applications` | 400 `date_<type>` with the `documentDateError` message; an expired licence passes | R19.17 property; R19.1 property | — |
| R19.15 | `applications` | 415 `unsupported_media_type`, field `doc_<type>`, message `<label>: ` and the text of the rejection code | R19.17 property | — |
| R19.16 | `applications` | BIG_FILE as `doc_national_id_front` gets 413 `payload_too_large` with that field; MAX_FILE gets 201, also four times in one application | example, 3; R19.17 property | — |
| R19.17 | `applications` | The answer of the broken rule kind of lowest rank, under `expectNoWrite`. Examples: 507 `storage_full` with the store full; the 500 envelope after an injected store failure, with no file left | property, `brokenApplication`, 100; example, 2 | See the notes |
| R19.18 | `applications` | `knownWeak(5, '[KW-01] POST /api/applicants stores the Tracking_Password as sent and POST /api/track compares it in plain text')`: the password ` Ab12 ` is stored as ` Ab12 `; tracking answers 200 for ` Ab12 ` and 401 for `Ab12`, ` AB12 `, and its full-width form | example | — |
| R19.19 | `tracking` | 200 with the response model of the notes, for each of the six statuses | property, `trackCase`, 30 | — |
| R19.20 | `tracking`, `rate-limits` | The scan of the notes passes on every `POST /api/track` response | R19.19 property; every track call | — |
| R19.21 | `tracking` | 400 `validation_failed` without field, with `كود التقديم ورقم الهاتف وكلمة المرور مطلوبة`. Example: a password of two spaces is not missing and gets 401 | property, `missingCase`, 20; example | — |
| R19.22 | `tracking` | 401 `invalid_credentials` with one body, apart from `request_id`, for every non-empty set of mismatched values | property, `mismatchCase`, 20 | — |
| R19.23 | `rate-limits` | Every status equals the window model of the notes | property, `trackSteps`, 20; example, 6 | Two fixture Applicants |
| R19.24 | `tracking` | 201 with the document view of the stored record; the replaced file gone from the document store; the other documents unchanged; exactly one new note, an Internal_Note that names the type | property, `validUpload`, 30 | Half the inputs replace a `fixtures.document` of the same type |
| R19.25 | `tracking` | 401 `session` for the nine cases of the notes, under `expectNoWrite` | example, 9 | — |
| R19.26 | `tracking` | 409 `conflict` with `لا يمكن رفع مستندات لطلب مغلق` for a valid token of an Applicant made `rejected` before and after sign-in, under `expectNoWrite` | example, 2 | — |
| R19.27 | `tracking` | The answer of the broken rule kind of lowest rank, without field, under `expectNoWrite`. Examples: MAX_FILE gets 201 and BIG_FILE 413; with the store full, 507 keeps the old document | property, `brokenUpload`, 60; example, 3 | — |
| R19.28 | `management` | 200 with `withoutCredentials` of the stored Applicant, whose status is the new one and whose `updated_at` is at the clock | example, 36: every current and new status | `t+` |
| R19.29 | `management` | 400 `validation_failed` with `مرحلة غير معروفة` and no field, for an existing and an unknown ID, under `expectNoWrite` | property, `badStatusBody`, 20 | `status` absent, `''`, `New`, ` new`, `activated `, or another `jsonValue()` |
| R19.30 | `management` | `knownWeak(5, '[KW-02] PATCH /api/applicants/[id]/status answers an unknown ID with the English 404 Not found')`: two unknown IDs with each of the six statuses get 404 `not_found` with `Not found` | example | — |
| R19.31 | `management` | 201 with exactly `applicant` (`withoutCredentials`), `password`, and `reset` false, and the account checks of the notes | example, 2; R19.33 property | A Courier without account; a username held only at another Vendor |
| R19.32 | `management` | 200 with `reset` true and the account checks; the previous password no longer verifies | example, 2 | The same username; a new one, after which another Applicant can take the old one |
| R19.33 | `management` | The answer of the username model of the notes; every 400 under `expectNoWrite` | property, `usernameCase`, 20 | — |
| R19.34 | `management` | 409 `conflict` for a `rejected` Applicant, with or without an account, whatever the body, under `expectNoWrite` | property, `rejectedAccountCase`, 20 | Body: none, `malformedJsonText()`, `jsonValue()`, or a valid username |

**Check order of `POST /api/applicants` (R19.17).** `brokenApplication` ranks 25 rule kinds as R19.17 orders them: origin; content type; body size; multipart format; full name; phone; national ID; vehicle type; password; Vendor; zone; national-ID duplicate; phone duplicate; then, for `national_id_front`, `national_id_back`, `driving_license`, and `criminal_record` in turn, presence (the two ID sides only), date (the other two only), size, and content. It starts from a `validApplication` and breaks kinds: inputs 0 to 24 one kind each, in rank order; inputs 25 to 48 the kinds of ranks k and k + 1, for k from 1 to 24; inputs 49 to 99 two to four kinds at random. The expected answer is that of the broken kind of lowest rank, so each input with two broken kinds pins their order, and the adjacent pairs pin the whole chain. Kinds that exclude each other are never drawn together, and an adjacent pair of them is replaced by a random compatible pair: the three body forms (ranks 2 to 4) each replace the whole body, so the R19.4 examples order them, and a presence break leaves no file to break by size or content. No `driving_license` kind is drawn for a `bicycle`.

Break values: origin, the 8 `headers.crossSite` kinds; content type, `malformedMultipart` of kind `no_content_type` or `wrong_media_type`; body size, `body.oversize(33_816_576, …)` by Content-Length or by stream; multipart format, the other five `malformedMultipart` kinds; full name, absent, blank, one word, or 81 code units after whitespace runs are collapsed; phone, absent, blank, 10 or 12 digits, or the prefix `013`; national ID, absent, blank, 13 or 15 digits, a letter, century digit 1 or 4, a date that does not exist (month 13, 31 April, 29 February of a common year), a birth date after the Cairo_Date, or an age of 0 to 17 from `gen.nationalId`; vehicle type, absent, `''`, `Bicycle`, ` bicycle`, `car`, or `دراجة`; password, 0 to 3 code units after `trim`, or 65 to 80 code units; Vendor, absent, unknown, or upper-cased; zone, absent, unknown, or a zone of another Vendor; duplicate, an Applicant of the scene Vendor, of a random status, that holds the stored form of the ID or phone; presence, the part absent, a text part, or a file of 0 bytes; date, `''`, `2026-1-4`, `2026-02-30`, `1979-12-31`, `2101-01-01`, the date in Arabic-Indic digits, or, for `criminal_record`, a day after the Cairo_Date; size, BIG_FILE; content, `textFile()`, `pdfWithoutEof()`, `truncatedPng()`, or `jpegHeaderOnly()`; size and content of one type together, 8,388,609 bytes of text. The expected message is the C10 text, or the rule function on the drawn value: `fullNameError`, `phoneError`, `checkNationalId` at the clock, `passwordError`, `documentDateError` at the Cairo_Date, and `<label>: ` followed by the `UPLOAD_ERROR_MESSAGES` text of the code that `processUploadedFile` gives for the part.

Examples: with the store full, a valid application gets 507 `storage_full` without field. With the store's `applicants` array replaced by a copy whose own `push` throws, `createApplicant` fails after the files are stored; the answer is the 500 envelope of C7 (`internal_error`), and the document store holds no file afterwards, the cleanup that C10 rule 6 keeps. The C14 reset gives the next unit a new array.

**`validApplication` and the identity model (R19.1, R19.2, R19.12).** A vehicle; a full name of 2 to 5 words of Arabic or Latin letters with extra whitespace, stored collapsed and trimmed; a national ID from `gen.nationalId({ age: [18, 70] })`, written with Western, Arabic-Indic, or Extended Arabic-Indic digits mixed per digit, with up to 3 spaces or dashes inside and padding outside; a phone from `gen.egyptianMobile()`; a password of 4 to 62 code units without outer spaces, padded with up to two spaces; one of the two zones; the two ID sides, and each other Applicable_Document_Type with probability 1/2, as a `sampleFile` of a random kind and file name; a licence expiry from 1980-01-01 to 2100-12-31, past dates included, an issue date from 1980-01-01 to the Cairo_Date, and random `date_` parts for the two ID sides, which have no date rule; for a `bicycle`, a `textFile()` licence part in half the inputs, which must not be stored; and `birth_date`, `governorate_code`, and `gender` parts that contradict the ID. In half the inputs, an Applicant of a second Vendor holds the stored ID and phone (R19.12). The identity model decodes the drawn ID itself: digit 1 gives the century (2 for 1900, 3 for 2000), digits 2 to 7 YYMMDD, digits 8 and 9 the governorate code, and digit 13 the gender (odd for `male`); the stored phone is `0` followed by the 10 digits that `gen.egyptianMobile` drew. Each stored document equals `documentRecord` of what `processUploadedFile` gives for its part, with uploader `applicant` and the dates of `datesFor`. The property leaves `password_hash` to the KW-01 test, so the Task 5 change fails one test only.

**Age boundary (R19.7).** Two IDs built from the 13 digits `3080615880001` (born 2008-06-15) and `3080229880001` (born 2008-02-29) with their `nationalIdCheckDigit`, applied with the two ID sides only. `clock.setCairo` at 23:59:59.999 on the day before the 18th birthday gives 400 with the underage message; at 00:00 on the birthday (2026-06-15, and 2026-03-01 for 29 February) and at 12:00 on the day after, 201.

**Size limits (R19.4, R19.16).** L is 33,816,576 for `POST /api/applicants` and 8,454,144 for `POST /api/track/documents`, multiples of 64 KiB (516 and 129 chunks). Each file has four examples: `body.oversize(L, 'content_length')` gets 413 `payload_too_large`; `body.oversize(L, 'stream')`, L + 1 zero bytes without Content-Length, gets 413, so the size check runs before the multipart parse; `body.stream` of exactly L zero bytes with a multipart content type gets 400 `invalid_request`, so L itself passes and the parse runs; `body.stream` of L + 1 bytes with `text/plain` gets 400 `invalid_request`, so the content type is checked first. The 413 messages are those of the C10 rows. For one file, MAX_FILE passes and BIG_FILE gets 413: with the field `doc_<type>` in `applications`, without field in `tracking`, where the body with BIG_FILE stays under L. Four MAX_FILEs and the text parts make about 33,557,000 bytes, under the application limit.

**Tracking sign-in (R19.19 to R19.22).** `trackCase`: a fixture Applicant of a random status, with 0 to 3 public notes and 0 to 3 Internal_Notes added in random order, 0 to 4 documents, a supervisor of its Vendor, of another Vendor, or none, and, in half the inputs, payout details and a portal account. `codeForm` writes the application code with random letter case, 0 to 3 each of `#`, `-`, and whitespace (space, tab, line feed, U+00A0, U+3000) at random places, and each digit as a Western, Arabic-Indic, or Extended Arabic-Indic digit. The phone comes from `gen.egyptianMobile()`, the password is the Tracking_Password. The response model, with the clock 999 ms past a whole second so that rounding up fails: exactly the keys `applicant`, `supervisor`, `notes`, `documents`, and `token`; `applicant` with exactly the keys of `TRACKED_KEYS`, the stored values, and `has_portal_account`; `supervisor` the stored supervisor, or null without one and for a supervisor of another Vendor; `notes` the public notes in store order; `documents` equal to `documentViewsOf(applicant, 7_200)`; `exp` of every file link and of the token ⌊clock / 1000⌋ + 7,200; and `verifyApplicantToken(token)` the Applicant ID. `TRACKED_KEYS` lists the 15 keys of `TrackedApplicant`; two type-level checks in the file fail the type-check stage when the list and `keyof TrackedApplicant` differ.

`missingCase` (R19.21) makes at least one value missing: `code` or `phone` absent, `''`, or whitespace only (the `codeForm` characters and U+FEFF), or `password` absent or `''`; the other values are valid or not. `mismatchCase` (R19.22) changes a non-empty set of the three values: the code to another Applicant's or an unknown one; the phone to another valid number or to text that does not normalize (`123`, `abc`), which also gets 401 and not 400; the password with one character changed, its case changed, or a trailing space added.

**R19.20 scan.** `scanTrackResponse(result, ids)` fails on a key `password_hash`, `portal_password_hash`, `national_id`, `birth_date`, `gender`, `governorate_code`, `payout_method`, or `payout_account` at any depth of `result.json`, and on any key, string value, or number in decimal whose text, read with Western digits and without whitespace and `-`, contains one of the 14-digit IDs of the fixture Applicants. It runs on every `POST /api/track` response of `tracking` and `rate-limits`, error answers included. Assumption: R19.20 covers the values that eCourier stores or derives; text that a person typed, a note message or an uploaded file name, is returned as typed. The generators draw such text without a run of 14 digits, so the tests do not decide whether a national ID inside it must be masked.

**Uploads (R19.24 to R19.27).** `validUpload`: a fixture Applicant that is not `rejected`, a Portal_User in half the inputs; a type that applies to its vehicle; a date that passes the Document_Date_Rule, an expired licence included; a `sampleFile` of a random kind and name. Authorization by input index mod 4: a token; a cookie; a token with the cookie of another Portal_User, where the token wins; a tampered or expired token with this Applicant's cookie, where the cookie applies. The expected view is `toDocumentView` of the stored record with 7,200 seconds; the new file holds what `processUploadedFile` gives for the part; the new note has author type `applicant`, `is_public_to_applicant` false, and `documentMeta(type).label` in its message.

The nine cases of R19.25: no token and no cookie; a tampered token; an expired token at its Expiry_Time; `createApplicantToken('fx-missing-1')`; a cookie that is tampered, expired, of an Applicant made `rejected`, or from before a password change; and `createApplicantToken('fx-missing-1')` with a Valid_Portal_Session. The last case is one that neither R19.24 nor R19.25 decides: the route takes the token path, finds no Applicant, and answers 401 without trying the cookie. The example pins it without a label.

`brokenUpload` ranks 11 kinds as R19.27 orders them: origin; content type; body size; multipart format; session (the first eight cases of R19.25); rejected (a valid token of a `rejected` Applicant); type (absent, unknown, upper-cased, or `driving_license` for a `bicycle`); date (`driving_license` and `criminal_record` only, values as in `brokenApplication`); file (absent, a text part, or 0 bytes, 415 with the `invalid` or `empty` text); size (BIG_FILE, 413); content (a rejected sample, 415). Inputs 0 to 10 break one kind each, inputs 11 to 20 the adjacent pairs, and inputs 21 to 59 two or three kinds at random. Kinds that exclude each other, such as a session break and a rejected one, or a missing file and a size break, are never drawn together; a date break paired with a type break uses `driving_license` for a `bicycle`.

**Failure_Limiter through `POST /api/track` (R19.23).** `trackSteps`: fixture Applicants A and B and 1 to 60 steps, each an attempt or a clock move. An attempt picks a code (A's or B's written by `codeForm`, or an unknown code), credentials (correct, wrong phone, wrong password, or one value missing), and a client IP: `x-forwarded-for` of `198.51.100.7`, `198.51.100.8`, `2001:db8::1`, or `198.51.100.7, 10.0.0.1`, or no header, which `clientIp` reads as `local`. A clock move is `clock.advance(integer(0, 300_000))`, or, often, a move to the start of an open window plus 900,000 or 900,001 ms. `rate-limits` keeps its own copy of the window model of the R18.12 notes, with the limiters `track-code` (limit 8, keyed by the logical code) and `track-ip` (limit 30, keyed by the first `x-forwarded-for` entry). The model: a missing value gets 400 and counts nothing; otherwise a blocked code or IP gets 429; otherwise the answer is 200, which resets the code only, or 401, which counts one failure for the code and one for the IP.

Examples: 8 wrong passwords for A, then A's correct credentials get 429 at the window start plus 900,000 ms and 200 at plus 900,001 ms; 30 failures from one IP over 30 unknown codes block A's correct credentials from that IP and not from another; from one IP, 7 failures for A, a 200 for A, 7 more failures for A, and 16 for unknown codes leave A open and block the IP, so the 200 cleared the code only; 8 failures in 8 forms of A's code block every form; while A is blocked, a request without a phone gets 400 and counts nothing; with an IP blocked, the same attempt with another `x-forwarded-for` value gets 200 (open question 2 at the end of the R20 notes).

**Portal accounts (R19.31 to R19.34).** Account checks after a 201 or 200: `verifyPassword(password, stored hash)` is true; `password` has the form of R18.9; neither the stored Applicant nor the new note holds the password text; the stored username is the input after Username_Normalization; `portal_must_change_password` is true; exactly one new note, with author type `vendor`, author name `فريق التوظيف`, `is_public_to_applicant` false, and the username in its message. `usernameCase` draws the username as the `usernameText` generator of the R18 notes does; in a third of the inputs it is the username of another Applicant of the same Vendor, with other case and padding, and in another third a username held only at another Vendor. The model: 400 `username` with `usernameError(normalizeUsername(s))` when that is not null; else 400 `username` with `اسم المستخدم مستخدم لمندوب آخر` when another Applicant of the same Vendor holds the normalized name; else 201, or 200 for an Applicant with an account. The other C10 answers of this handler get one example each: 404 `المتقدم غير موجود` for an unknown ID, and 400 `اسم المستخدم مطلوب` without field for `{ "username": 5 }`. In `rejectedAccountCase`, the 409 comes before the body is read, so no body gets the 400 of R11.

#### Tests for Requirement 20: courier portal

Short file names: `portal` is `src/test/routes/portal.test.ts`, and `rate-limits` is as in R19. Setup terms of the table:

- Scene, `t+`, route properties, error answers, and `expectNoWrite` as in R19. `account` is `scene.account`. Login, logout, password, and payout are `POST /api/portal/login`, `POST /api/portal/logout`, `POST /api/portal/password`, and `PATCH /api/portal/payout-method`; "both routes" are password and payout.
- `portalCookie(result)`: the one `ecourier_portal` entry of `cookiesOf(result)`; it fails when there are several. Attribute names and values are compared in lower case.
- Cheap hash: in `rate-limits`, `setPortalAccount` replaces each account's hash with a Stored_Hash of cost 1,024 that the file builds with `scryptSync`, as the R18.4 example does. A verification then takes about 2 ms instead of 70, and the routes behave the same, as `verifyPassword` accepts every power-of-two cost from 1,024 to 32,768 (Behavior change 6). `rate-limits` takes its cookies from `sessions.login`, so they carry the current hash.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R20.1 | `portal` | 200 `{ ok: true, must_change_password: false }`; `portal_last_login_at` at the clock; `portalCookie` with the attributes of the notes; `applicantFromCookie` of its value gives the Portal_User, and `GET /api/portal/subscriptions` with it answers 200. Example: `must_change_password` through the account lifecycle of the notes | property, `loginCase`, 20; example | Any status but `rejected`; the username with random case and padding; `t+` |
| R20.2 | `portal` | Login, password change, and logout inside `withTestConfig({ APP_SECRET: TEST_APP_SECRET }, …, { mode: 'Production_Server' })` set `Secure`, while `process.env.NODE_ENV` is `test`; the same three calls outside the scope do not | example, 2 | Each session is built inside the scope that uses it |
| R20.3 | `portal` | 401 `invalid_credentials` with the C10 message for the three kinds of the notes, through one `expectError` value, so the bodies are equal apart from `request_id`; no `ecourier_portal` cookie | property, `wrongLoginCase`, 21 | — |
| R20.4 | `portal` | 400 `validation_failed` with `اكتب اسم المستخدم وكلمة المرور` and no field, also with an unknown slug or a blocked username. Example: a password of two spaces is not empty and gets 401 | property, `loginFieldsCase`, 20; example | — |
| R20.5 | `portal` | 404 `not_found` with `الصفحة غير موجودة` for an unknown slug, the slug upper-cased, and the slug with a trailing space | example, 3 | — |
| R20.6 | `rate-limits` | Every status equals the window model of the notes | property, `loginSteps`, 20; example, 5 | Cheap hashes |
| R20.7 | `rate-limits` | As R20.6, for the IP limiter | R20.6 property; example, 4 | Cheap hashes |
| R20.8 | `portal` | 200 `{ ok: true }` and a `portalCookie` with the R20.1 attributes that `GET /api/portal/subscriptions` accepts; a later login succeeds with `new_password` and gets 401 with the old one | example | — |
| R20.9 | `portal` | 401 `session` on both routes for a cookie from before a password change and from before a staff reset, under `expectNoWrite`; the cookie that the change sets gets 200 | example, 4 | — |
| R20.10 | `portal` | 401 `session` on both routes for no cookie, a cookie with `tamper: 'signature'`, an expired one, and the cookie of an Applicant made `rejected`, under `expectNoWrite` | example, 8 | Expired: `issuedAt` 2,592,000,000 ms before the clock, so the Expiry_Time is the clock |
| R20.11 | `portal` | Each answer equals the check-order model of the notes; every 400 under `expectNoWrite` | property, `passwordChangeCase`, 20 | — |
| R20.12 | `portal` | The `new_password` answers of the R20.11 property, drawn with a correct and with a wrong current password | R20.11 property | — |
| R20.13 | `portal` | The wrong-current answers of the R20.11 property; their count is tested in R20.14 | R20.11 property | — |
| R20.14 | `rate-limits` | The four examples of the notes | example, 4 | A cheap hash at the start |
| R20.15 | `portal` | When `readPayoutInput(body)` accepts: 200 with `applicant` equal to `toPortalApplicant` of the stored Applicant, the payout details of its value, and the note of the notes | property, `payoutCase`, 30 | — |
| R20.16 | `portal` | When it refuses: 400 `validation_failed` with its field and message, under `expectNoWrite` | R20.15 property | — |
| R20.17 | `portal` | 200 `{ ok: true }` and a `portalCookie` with an empty value, HttpOnly, SameSite=Lax, Path=/, and Max-Age 0, without a cookie, with a valid one, and with a tampered one | example, 3 | — |
| R20.18 | `portal` | 403 `forbidden_origin` for each `headers.crossSite` kind on the four routes, no `ecourier_portal` cookie, under `expectNoWrite`; then the two counting checks of the notes | example, 32; example, 2 | — |

**Cookies (R20.1, R20.2, R20.8, R20.17).** The R20.1 attributes: `httponly` present, `samesite` `lax`, `path` `/`, and `max-age` `2592000`. R20.2 pins the change of C2: today `secure` follows `NODE_ENV === 'production'`, so the Production_Server example fails before the change and passes after it, and the Test-mode example shows that the flag does not come on everywhere. Assumption: the three cookie-setting routes read no Config_Schema value other than `APP_SECRET`, so the scope sets no other value.

**Account lifecycle (R20.1).** For a Courier without an account: `POST /api/applicants/[id]/portal-account` answers 201 with P1; a login with P1 gives `must_change_password` true; `POST /api/portal/password` changes P1 to Q; a login with Q gives false; a staff reset answers 200 with P2; a login with Q then gets 401, and one with P2 gives true.

**Failed sign-ins (R20.3, R20.4).** `wrongLoginCase` by input index mod 3: an unknown username (a random valid name, or a Portal_User's name at another Vendor); the username of an Applicant who is not a Portal_User, a `rejected` one with an account, sent with its correct password; the right username with a wrong password (one code unit or the case of one letter changed, or a trailing space). The counting of R20.3 is checked by the R20.6 property, whose model counts each 401 once per key. `loginFieldsCase` draws a JSON object in which `slug` or `password` is absent, of another JSON type, or `''`, or `username` is absent, of another type, or blank after `trim`; the other values are valid or not. A third of the inputs use an unknown slug, and another third a username that 8 earlier failures have blocked, so the 400 comes before the 404 and the 429.

**Rate limits (R20.6, R20.7, R20.14).** `loginSteps`: two Vendors, each with Portal_Users `fx.courier1` and `fx.courier2` (the same names at both), and steps of attempts and clock moves as in `trackSteps`. An attempt picks a Vendor; a username, which is one of the two written with other case and padding, an unknown name, or a `rejected` Applicant's; a correct or wrong password; an IP as in `trackSteps`; and, in one attempt of eight, a body that R20.4 refuses or an unknown slug. The model: a 400 or 404 counts nothing and is never 429; otherwise a blocked `portal-account` key (Vendor ID and normalized username, limit 8) or `portal-ip` key (limit 30) gets 429; otherwise 200 resets the account key only, and 401 counts one failure for each key.

Examples of R20.6: 8 wrong passwords, then the correct one gets 429, also at the window start plus 900,000 ms, and 200 at plus 900,001 ms; 7 wrong, a 200, and 7 wrong leave the account open, and an 8th blocks it; failures sent as ` FX.Courier1 ` count for `fx.courier1`; the same username at the other Vendor stays open; 8 failures for an unknown name block that name only. Examples of R20.7: 30 failures over 30 usernames from one IP block the correct credentials of another Portal_User from that IP and not from another IP; 29 failures, a 200, and 1 failure from one IP block it, so a success does not clear an IP; with the IP blocked, an unknown slug gets 404 and a missing password 400; with the IP blocked, a new `x-forwarded-for` value gets 200 (open question 2).

Examples of R20.14, on one Portal_User with cookies from `sessions.login`: 8 wrong current passwords, then the correct one gets 429, also at the window start plus 900,000 ms, and 200 at plus 900,001 ms; 7 wrong, a success, and 7 wrong against the new password with the new cookie leave the user open, and an 8th blocks it; 8 failures spread over two cookies of the user block both cookies, while a second Portal_User stays open; while the user is blocked, a body that R20.11 or R20.12 refuses gets its 400 and a request without a cookie gets 401, and neither counts. A success writes a hash of cost 32,768, so the four examples run about 10 slow verifications, under 1 second.

**Sessions (R20.9, R20.10).** A cookie from before a change: the login cookie after `POST /api/portal/password` succeeded with it, whose response cookie gets 200; and the login cookie after a staff reset, which sets no new cookie. The `rejected` case calls `updateApplicantStatus` after the cookie is built. `expectNoWrite` covers the stored hash, the payout details, and the notes.

**Password change (R20.11 to R20.13).** `passwordChangeCase` draws `current_password` absent, of another JSON type, `''`, wrong, or correct, and `new_password` absent, of another type, a string that `portalPasswordError` refuses (drawn as `passwordRuleText` of the R18 notes), the same string as `current_password`, or a valid new password. The model follows the handler: no non-empty string as current gives 400 `current_password` with `اكتب كلمة المرور الحالية`; then a `new_password` that is not a string, read as `''`, or that `portalPasswordError` refuses gives 400 `new_password` with that message; then the same string as current gives 400 `new_password` with `اختر كلمة مرور مختلفة عن الحالية`; then a wrong current gives 400 `current_password` with `كلمة المرور الحالية غير صحيحة`; else 200, and the new password verifies against the stored hash. The `new_password` answers come whether or not the current password is correct (R20.12). Each input runs at most two scrypt calls, about 3 seconds for the property.

**Payout (R20.15, R20.16).** `payoutCase` draws `payout_method` absent, `null`, `''`, one of the four methods, `CASH`, ` cash`, `5`, `true`, or `{}`, and `payout_account` absent, `null`, `''`, blank, padded text of 1 to 70 code units, `5`, or `{}`, so about half the bodies pass. `readPayoutInput` is the oracle, because the criteria define the result through it. On `ok`, the stored method and account equal its value, and the one new note has author type `applicant`, the Portal_User's ID and full name, `is_public_to_applicant` false, and the `PAYOUT_METHOD_META` label of the method, or `بدون` without one. On an error, the answer carries its field and message. The test also checks that the `applicant` of the answer has none of the keys `password_hash`, `portal_password_hash`, `national_id`, and `documents`.

**Cross-origin (R20.18).** For each of the 8 kinds: a login with a wrong password, a password change with a valid cookie and a wrong current password, a payout change with a valid cookie and a valid body, and a logout with a valid cookie. The logins run four times per kind from one IP, 32 attempts in all, and the password changes once per kind, 8 in all. Then a same-origin login with the correct password from that IP gets 200, and a same-origin password change with the correct current password gets 200: no failed login and no wrong current password was counted, although 32 and 8 counted failures would block.

**Open questions for the closing section.** The tests pin both behaviors without a label.

1. Sign-in by a Portal_User who is not `activated`. R20.1 allows it, and `loginCase` draws the status among the five that are not `rejected`. If the user labels it, the four statuses before `activated` move out of `loginCase` into one example in `portal.test.ts`, "a Portal_User of status `new`, `screening`, `documents_pending`, or `onboarding` signs in", named `knownWeak(6, '[KW-nn] …')`, with a new KW row for Task 6 (governed activation).
2. The client IP of the Failure_Limiter. `clientIp` trusts the first `X-Forwarded-For` entry of any request, so a client chooses its own IP key: a new value starts a new budget of 30 failures, and a client can block another person's address on purpose. If the user labels it, the two `rate-limits` examples "with the IP blocked, a new `x-forwarded-for` value gets 200", for `POST /api/track` (R19.23) and for login (R20.7), become one labeled test, `knownWeak(9, '[KW-nn] …')`, with a new KW row for Task 9 (durable rate limits), as for KW-08.

#### Tests for Requirement 21: subscriptions

Short file names: `rule` is `src/lib/portal/__tests__/subscriptions.test.ts`, `subs` is `src/test/routes/portal-subscriptions.test.ts`, and `vendor-settings` is `src/test/routes/vendor-settings.test.ts`. Setup terms of the table:

- Scene, W, `slip(status)`, `t+`, route properties, and error answers as in R17 and R19, with C10 rows 18 and 28. C is `scene.courier`, the Portal_User of `scene.account`, with the cookie `sessions.portal(scene.account)`. E is C's effective week: W + 7 (`2026-11-15`) when C has a published or paid Payslip for W, else W.
- Get is `GET /api/portal/subscriptions` with C's cookie; Change is `POST /api/portal/subscriptions` with `headers.sameOrigin()`, C's cookie, and `body.json({ service_id, action })`, after `t+`. `sub(service, start, end?)` is `fixtures.subscription(C, service, { startedWeek: start, endedWeek: end })`.
- `expectUnchanged(call, arrays)`: the R17 helper with a new optional list of store arrays, whose default is R17's `payslips` and `notes`. FOUR is `subscriptions`, `notes`, `payslips`, and `services`; `subs` wraps every Change in `expectUnchanged(call, FOUR)`, and `vendor-settings` passes `vendors`.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R21.1 | `rule` | `current_week` of `effectiveWeekFor(id)` is the Sunday on or before the Cairo local date of the clock; the boundary examples of the notes, under three `TZ` values | property, `pure`, `cairoLocal`, 100; example, 4 | `clock.setCairo`; a Courier without Payslips |
| R21.2 | `rule` | `current_week` W; `effective_week` W without a Payslip for W or with a draft (lock model of the notes) | property, `pure`, `payslipPlan`, 100, `freshState`; example, 2 | — |
| R21.3 | `rule` | `effective_week` W + 7 with a published or paid Payslip for W | R21.2 property; example, 2 | — |
| R21.4 | `subs` | Get: 200 with exactly `services`, `current_week` W, and `effective_week` E, and `cache-control: no-store`; `services`, keyed by service ID, equals the catalog model | property, `route`, `catalogCase`, 30 | — |
| R21.5 | `subs` | The `subscribe` 200s of the change model: the new record, one note, `payslips` unchanged | property, `route`, `changeCase`, 60; example, 1 | Example: no Payslip for W and an ended `sub(service, W - 14, W - 7)`: start week W |
| R21.6 | `subs` | The `cancel` 200s with a start week S before E: end week E | R21.5 property; example, 1 | Example: `sub(service, W - 7)`: end week W |
| R21.7 | `subs` | The `cancel` 200s with S on or after E: record removed, returned with end week S | R21.5 property; example, 2 | `slip('draft')` with `sub(service, W)`; `slip('published')` with `sub(service, W + 7)` |
| R21.8 | `subs` | 403 `forbidden_origin` with `طلب غير مسموح` for each `headers.crossSite` kind; `sameOriginByFetchMetadata()` and `forwardedHost()` get 200 | example, 10; R21.15 property | C's cookie, a valid `subscribe` body |
| R21.9 | `subs` | 401 `session` with `انتهت جلستك. سجّل الدخول مرة أخرى.` for the seven session cases of the notes, on Get and on Change | example, 14; R21.15 property | Change: a valid `subscribe` body |
| R21.10 | `subs` | 400 `validation_failed`, field `service_id`, `الخدمة مطلوبة`, whatever the `action` | R21.15 property | — |
| R21.11 | `subs` | 400 `validation_failed` without field, `إجراء غير معروف` | R21.15 property | — |
| R21.12 | `subs` | 404 `not_found`, `الخدمة غير موجودة`, for `subscribe` and `cancel` | R21.15 property | A service of a second Vendor |
| R21.13 | `subs` | 409 `conflict` for an inactive service, also with an open subscription, and for an open subscription, with the messages of the change model | R21.5 and R21.15 properties | — |
| R21.14 | `subs` | 409 `conflict` for nothing open, also with ended subscriptions of C or an open one of another Applicant | R21.5 and R21.15 properties | — |
| R21.15 | `subs` | The answer of the broken check of lowest rank; FOUR unchanged after it and after every other 4xx of the file | property, `route`, `brokenChange`, 60; example, 5 | — |
| R21.16 | `vendor-settings` | 200 with the stored Vendor, equal to the old record with the new status; the other Vendors unchanged | example, 4 | See the notes |
| R21.17 | `vendor-settings` | `knownWeak(10, '[KW-03] PATCH /api/vendors/[id] answers an unknown ID with the English 404 Vendor not found')`: 404 `not_found`, `Vendor not found`, no field, under `expectUnchanged(call, ['vendors'])` | example, 3 | IDs of the notes |
| R21.18 | `vendor-settings` | `knownWeak(10, '[KW-04] PATCH /api/vendors/[id] sets every top-level property of a JSON object as sent')`, one subtest per body of the notes | example, 6 subtests | A new fixture Vendor per subtest |

**Week boundary (R21.1).** Since 2023, Egypt keeps summer time (UTC+03:00) from 00:00 on the last Friday of April to 24:00 on the last Thursday of October: in 2026, 00:00 to 00:59 on 24 April does not exist, and 23:00 to 23:59 on 29 October occurs twice. No Saturday-to-Sunday midnight falls in either. The examples use `clock.setCairo` and also assert the instant, which shows the offset:

| Cairo local time | Instant | `current_week` |
|---|---|---|
| `2026-11-14T23:59:59` (Saturday) | `2026-11-14T21:59:59Z` | `2026-11-08` |
| `2026-11-15T00:00:00` (Sunday) | `2026-11-14T22:00:00Z` | `2026-11-15` |
| `2026-07-11T23:59:59` (Saturday) | `2026-07-11T20:59:59Z` | `2026-07-05` |
| `2026-07-12T00:00:00` (Sunday) | `2026-07-11T21:00:00Z` | `2026-07-12` |

`timezone.test.ts` covers `cairoToday` and `weekStartOf` but not `effectiveWeekFor`, so `rule` repeats each example with `process.env.TZ` set in turn to `UTC`, `Africa/Cairo`, and `America/New_York`, as that file does, restores `UTC`, and expects the same Week_Start each time. `cairoLocal` draws a date from 2024 to 2030, often a Saturday, a Sunday, or a clock-change day, and a time, often 00:00:00.000, 23:59:59.999, or next to a gap or an overlap; a time that `setCairo` refuses is drawn again. The model, the Sunday on or before the drawn date, uses `Date.UTC` day numbers, not `weekStartOf`.

**Lock model (R21.2, R21.3).** `payslipPlan` sets the clock from `cairoLocal` and gives C at most one Payslip on each of the six weeks from W - 21 to W + 14, each `draft`, `published`, or `paid`, with W covered in three inputs of four. Another Courier of the Vendor has a published Payslip for W when C's is absent or a draft, and a draft otherwise. Model: `effective_week` is W + 7 exactly when C's Payslip for W is published or paid. Examples: no Payslip for W, with a paid W - 7 and a published W + 7, gives W, and so does a draft W with the same other weeks; a published W with draft neighbors, and a paid W alone, give W + 7.

**Catalog (R21.4).** `catalogCase`: the scene service and 0 to 6 `fixtures.service` services, each inactive with probability 1/2; per service, C has no subscription, an open one, an ended one, or an ended and then an open one; another Applicant of the Vendor has open subscriptions, also to inactive services; a second Vendor has an active service; `slip(status)` is random or absent. Model: the Vendor's services that are active or have an open subscription of C, each with its stored record and C's open subscription or null. The test keys `services` by service ID, failing on a repeated ID or on keys other than `service` and `subscription`, and deep-equals the model.

**Changes (R21.5 to R21.7, R21.13, R21.14).** `changeCase` aims input i, by i mod 6, at one outcome: subscribe, cancel with an end week, cancel with removal, or the 409 for an inactive service, an open subscription, or nothing open. The rest is random: `slip(status)` or none, so E is W or W + 7; Payslips of C for W - 7 and W + 7; ended subscriptions of C and open ones of another Applicant to the target; other services. For a cancel, the start week S of C's open subscription comes from W - 14 to W + 14, so S < E, S = E, and S > E all occur, and the target is inactive in half the inputs. The model, on copies of FOUR:

- `subscribe`: inactive gets `هذه الخدمة غير متاحة حاليًا`, also with an open subscription; else open gets `أنت مشترك بالفعل في هذه الخدمة`; else 200 with exactly `subscription`, the one new stored record (C, the service, start week E, end week null, `created_at` at the clock), and `effective_week` E.
- `cancel`: nothing open gets `لا يوجد اشتراك نشط في هذه الخدمة`; S < E gives 200 with the stored record, end week now E, other fields unchanged; S ≥ E gives 200 with the old record and end week S, and no stored record keeps its ID.
- After each 200, `subscriptions` equals the model, `payslips` and `services` equal their copies, and `notes` gains exactly one Internal_Note: author type `applicant`, C's ID and full name, `created_at` at the clock, and a message with the service name (names are distinct, none inside another) and E.

**Check order (R21.8 to R21.15).** `brokenChange` ranks the checks as the handler runs them: 1 origin, the 8 `headers.crossSite` kinds; 2 session, the seven cases below; 3 `service_id`: absent, `''`, `5`, `null`, `true`, `[]`, or `{}`; 4 `action`: absent, `''`, `Subscribe`, `CANCEL`, ` subscribe`, `unsubscribe`, `1`, or `null`; 5 lookup: an unknown ID, the target ID upper-cased or with a trailing space, or a second Vendor's service, with an open `sub` of C in half these inputs; 6 conflict, the 409s of `changeCase`. From a valid request, inputs 0 to 5 break one kind each, 6 to 10 the adjacent pairs, and 11 to 59 two to four kinds; the expected answer is that of the broken kind of lowest rank. With an origin or session break, the body is valid, `body.none()`, `malformedJsonText()`, a non-object `jsonValue()`, or an object with other breaks ("whatever its body", R21.8, R21.9); Unreadable_Bodies with a valid session are R11's (`malformed-bodies.test.ts`). The five examples pin each adjacent pair directly:

| Pair | Request | Answer |
|---|---|---|
| Origin, session | `crossSite('foreign_origin')`, no cookie | 403 |
| Session, `service_id` | `tamper: 'signature'`, `{ "action": "subscribe" }` | 401 |
| `service_id`, `action` | `{ "service_id": 5, "action": "Subscribe" }` | 400, field `service_id` |
| `action`, lookup | `{ "service_id": "fx-missing-1", "action": "unsubscribe" }` | 400, no field |
| Lookup, conflict | `subscribe` to an inactive service of a second Vendor | 404 |

Lookup and conflict meet only on a second Vendor's service in a conflict state. A `cancel` of a second Vendor's service with an open `sub` of C is a lookup break alone: 404, and the subscription stays open. R21.15: the handler writes only through `startSubscription`, `endSubscription`, and `addNote`, after its last check; `payslips` and `services` have no writer here and are in FOUR to catch a later fee recalculation. The 404 `الاشتراك غير موجود` needs two concurrent cancels, outside R21.

**Sessions (R21.9).** No cookie; `tamper: 'signature'`; `issuedAt` 2,592,000,000 ms before the clock, so the Expiry_Time is the clock; C's cookie from before a staff reset (`POST /api/applicants/[id]/portal-account`); `createPortalToken('fx-missing-1', <C's hash>)`; C's cookie after `updateApplicantStatus(C.id, 'rejected')`; `createPortalToken(scene.applicant.id, '')`, for an Applicant without an account. The last three are signed correctly, so they reach the lookup and `canUsePortal`.

**Vendor plan status (R21.16 to R21.18).** V is a `fixtures.vendor()`; a second fixture Vendor and `v-001` must equal their copies after every call. R21.16 sends `{ "subscription_status": s }` for `trial`, `expired`, and `suspended` to an `active` V, and `active` to a `suspended` one. KW-03 sends `{ "subscription_status": "suspended" }` to `fx-missing-1`, V's ID upper-cased, and V's ID with a trailing space. Each KW-04 subtest builds its own V and expects 200 with a body equal to the stored V, which equals `{ ...before, ...body }`, for one body: `{ "subscription_status": "cancelled" }`, `{ "subscription_status": 5 }`, `{ "max_couriers": 50 }`, `{ "slug": "fx-renamed-1" }`, `{ "id": "fx-renamed-2" }`, or `{ "calculator_settings": { "per_order_bonus": 750 } }`. The slug and ID subtests also check that `getVendorBySlug` and `getVendorById` find V under the new value only; the last, that the stored `calculator_settings` is exactly `{ per_order_bonus: 750 }`.

**Open question for the closing section.** R21.16 to R21.18 and C10 row 28 describe `PATCH /api/vendors/[id]` as committed (`772226c`). The working tree holds an uncommitted rewrite from the vendor CMS and RBAC work, with `requireStaff(req, 'vendor.settings')`, a 404 for an ID other than the session's Vendor, and a whitelist of `company_name`, `theme_color`, and complete `calculator_settings` that refuses `subscription_status` with a 400. R21.16, KW-03, KW-04, and KW-05 fail against it; the subscription files have no uncommitted change. Assumption: Task 1 characterizes the committed handler; if the rewrite lands first, R21.16 to R21.18 need new wording before Task 1.
