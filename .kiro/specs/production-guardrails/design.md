# Design Document: Production Guardrails

## Overview

This design implements Task 1 of the approved production-readiness plan for eCourier (`deliveryflow-saas`: Next.js 14.2.5, React 18.3.1, TypeScript 5.5.4), ahead of the remaining Supabase work of Task 5 (relational schema and row-level security). It adds a pinned toolchain, validated configuration with a Startup_Guard and fail-closed signing, a flat Error_Envelope with Request_IDs, a CI pipeline with matching local scripts, and Characterization_Tests of the stable areas. "R3.7" means Requirement 3, criterion 7. "BC6" means item 6 of "Behavior changes" in `requirements.md`; BC1 to BC18 are the only intended differences from the Baseline_Response (R10.1, R10.5).

Facts at `888d1e5`: 77 Route_Files with 98 Route_Handlers (24 Pinned_Route_Handlers, 74 Generic_Route_Handlers, 79 Session_Guarded_Handlers) and 21 Existing_Tests. Production runs on Vercel with the Data_Source `supabase` (`3eb5d7f`), and the Deploy_Workflow verifies and deploys every push. Entitlement and suspension enforcement (`59d62a1`) runs in Pinned_Route_Handlers too, and the codes `support_read_only`, `tenant_inactive`, `plan_limit`, and `stale_revision` exist. No component depends on these counts.

### Scope (D12)

| Tier | Applies to | What this feature provides | Requirements |
|---|---|---|---|
| Generic guardrails | Every Route_Handler in the Route_Inventory, including handlers added after the Baseline_Commit | `withApiRoute` (Request_ID, Error_Envelope, Unexpected_Error, Error_Log_Entry), body readers that answer an Unreadable_Body, coded Session_Guard refusals, and the generic checks below | R6 to R10, R11.8, R22.2, R22.3 |
| Exact characterization | The Pinned_Route_Handlers (applications, tracking, files, `/api/applicants/[id]/`, `/api/portal/`, `/api/payroll/`) and the stable modules (Payroll_Engine, Money_Module, Password_Module, Signing_Module, Failure_Limiter, Request_Guard, Effective_Week_Rule) | Characterization_Tests that pin status, `error`, `code`, `field`, and data effects for Unrestricted_Vendors, and the tenant state and plan answers for other Vendors (R24), with Known_Weak_Behaviors labeled | R11.1 to R11.7, R16 to R24 |
| Generic-only | The Generic_Route_Handlers (`/api/admin/`, `/api/branches/`, `/api/health`, `/api/projects`, `/api/services`, `/api/site/`, `/api/staff/`, `/api/supervisors`, `/api/vendors/`, `/api/zones`, and every later route) | Wrapped and migrated to coded envelopes (D4), without exact pins, because `platform-admin-panel`, `platform-website-cms`, and `vendor-cms-and-rbac` own their behavior | R7, R10, R22.2, R22.3 |

Toolchain, configuration, signing, CI, and scripts (R1 to R5, R12 to R14) apply to the whole repository.

### Generic checks over the Route_Inventory

| Check | The Test_Suite fails when | Requirements |
|---|---|---|
| Bare_Request smoke test | A Route_Handler answers a Bare_Request with a status outside 200 to 499 (for `GET /api/health`, anything but 503 `unavailable`, since no test reaches Supabase), without exactly one `x-request-id`, or, on a JSON_API_Route, with a 4xx body that is not an Error_Envelope with a catalog code | R22.2, R6.5 |
| Session_Guarded_Handler refusal check | A Session_Guarded_Handler answers a Bare_Request with 2xx, or the Repository data or stored files change | R22.3 |
| Unknown-code check | Any Route_Test receives a `code` outside the Error_Code_Catalog, or the README code list differs from the catalog | R7.14, R7.18 |
| Static scans (file and line in each message) | A Route_Handler export is not wrapped by `withApiRoute`; a Route_File reads a body outside `src/lib/http/`; a file under `src/` uses `process.env` in a way that R4.1 forbids; a cookie's Secure flag depends on `NODE_ENV` | R6.5, R8.1, R9.2, R11.8, R4.8, R23.10 |

### Decisions

| # | Decision | Assumed in this design | Status | Where |
|---|---|---|---|---|
| D1 | CI provider and workflow | GitHub Actions: `.github/workflows/ci.yml` beside the Deploy_Workflow, which stays unchanged | to confirm | C11 |
| D2 | Supabase credentials in a Production_Server | Required unless `ECOURIER_DEMO_MODE=true`, which runs only on the Data_Source `mock`; `APP_SECRET` always required. The Vercel Production and Preview environments must hold them before the first deployment with this feature | to confirm | C2, C3, C13 |
| D3 | Error envelope shape | Flat: `error` stays the message string; `code`, `request_id`, and optional `field` sit beside it | to confirm | C6 |
| D4 | Route migration scope | Every Route_Handler returns the envelope in this feature | to confirm | C7, C10 |
| D5 | Toolchain | Node.js 24.x LTS and npm 11.x | to confirm | C1 |
| D6 | Malformed bodies that crash routes today | HTTP 400 | to confirm | C9 |
| D7 | Inbound `x-request-id` | Reused when well formed, generated otherwise | to confirm | C5 |
| D8 | Browser_Exposed_Variable values in a Production_Server | The runtime values that the Startup_Guard validated | to confirm | C2 |
| D9 | Scripts versus a developer's Env_Files and shell variables | Same result whatever Env_Files or variables exist | to confirm | C12, C13, C14 |
| D10 | 120 ms Repository delay during tests | 0 ms in a Test process | to confirm | C2, C14 |
| D11 | Codes of the two non-origin 403 refusals of the Session_Guards | `password_change_required` and `forbidden`: 15 codes of this feature, 20 in the catalog with `support_read_only`, `tenant_inactive`, `plan_limit`, and `stale_revision` of `888d1e5` and `unavailable` (BC16) | to confirm | C6, C10 |
| D12 | Scope of exact characterization | Generic guardrails for every Route_Handler; exact pins only for the Pinned_Route_Handlers and the stable modules | decided by the user | C10, C14, C15 |
| D13 | Properties beside the envelope | Declared per code in the catalog: `key` for `plan_limit`, `errors` for `validation_failed`, `status` and `database` for `unavailable` | to confirm | C6 |
| D14 | Startup on Vercel | Each Vercel Function instance is a Production_Server whose `register()` runs the Startup_Guard; a stop fails that request, so the Deploy_Workflow does not promote a misconfigured deployment | to confirm | C3 |
| D15 | Code that changes after `888d1e5` | Tests pin the Baseline_Commit, and the implementation report lists each fact of the requirements that differs | to confirm | C10, C15 |
| D16 | Failure_Limiter restarts | No Known_Weak_Behavior, since the Data_Source `supabase` keeps the counters in Supabase | to confirm | C15 |

### Main design choices

| # | Choice | Rationale |
|---|---|---|
| 1 | The Startup_Guard runs in `register()` of `src/instrumentation.ts`, enabled by `experimental.instrumentationHook: true`. On a Production_Server problem it writes one report and calls `process.exit(1)` | Verified in `next/dist/server/next-server.js` (`prepareImpl`): `next start` awaits `register()` after loading the Env_Files and before serving; `next dev` awaits it too; no middleware is involved ([CVE-2025-29927](https://github.com/advisories/GHSA-f82v-jwr5-mffw)). A thrown error would get a Next.js prefix and a stack trace (R3.7, R3.16). On Vercel, each Function instance awaits `register()` before its first request (D14). `next.config.js` no longer throws on a short `APP_SECRET` (BC15): that check stopped `next start` before the guard could name every problem (R3.7, R14.1). |
| 2 | Runtime_Mode comes from the build-time inlined `NODE_ENV` and `NEXT_RUNTIME`, from `NEXT_PHASE`, and from a test-harness marker. An unbundled process without the marker counts as Production_Server | A runtime `NODE_ENV` cannot weaken `next start` (R3.17), and unknown contexts fail closed |
| 3 | Code reads configuration only through `src/lib/config/accessor.ts`, which reads `process.env[name]` with computed names into one snapshot per process on `globalThis` | The define plugin replaces only literal `process.env.NEXT_PUBLIC_*` reads (D8, R4.9); every bundle of the process gets the same values (R4.3) |
| 4 | The accessor starts with `import 'server-only'`; tests supply values through a scope that only a Test process accepts | Next.js 14.2.5 maps `server-only` to an empty module on server layers and to a build error on client layers (R4.6); overrides stay inside one test (R4.7, R4.11) |
| 5 | One wrapper, `withApiRoute` in `src/lib/http/route.ts`, wraps every Route_Handler; a static scan of the Route_Files enforces it | One place for Request_IDs, envelopes, Unexpected_Errors, and Error_Log_Entries; a route added by another spec is covered or fails CI |
| 6 | The wrapper opens an AsyncLocalStorage request context | Request_IDs work for direct handler calls without middleware (R6.7) and stay apart across concurrent requests (R6.9) |
| 7 | Session_Guard refusals and other errors come from coded helpers. The Error_Code_Catalog is one registry that other specs extend. The wrapper gives a JSON error body without `code` the catch-all code of its status | Every 401 and 403 maps to a catalog code (R7.9, R7.12, R7.16, R7.17, D11); the catch-all codes follow R7.8, R7.9, R7.15, and R7.17 |
| 8 | Body readers in `src/lib/http/` return an Unreadable_Body result instead of throwing; a static scan forbids other body reads in Route_Files | Malformed bodies get a 4xx in every route, later ones included (R11.8, D6) |
| 9 | Tests run on `node --test` with an `--import` preload that resolves `@/`, extensionless paths, `next/*` subpaths, `server-only`, and `react`, which it maps to `next/dist/compiled/react` | `src/lib/staff/session.ts` and `src/lib/platform/session.ts` import `cache`, which React 18.3.1 exports only in Next.js's own build (verified); no package can be installed (R15.1) |
| 10 | The harness discovers the Route_Inventory and the global stores (`globalThis.__deliveryflow*` and `globalThis.__ecourier*`) at run time | The Repository store key changes with its shape (`__deliveryflowDbV3` at the old baseline, `__deliveryflowDbV6` today), and other specs keep adding Route_Files |
| 11 | The harness has its own seeded generator and property runner | No property-based testing package can be installed (R15.7, R15.8, R15.12) |
| 12 | CI calls only Npm_Scripts; `npm run verify` runs the same scripts in the same order | A local `verify` reproduces CI (R12.4, R13.7) |
| 13 | Scripts start child processes with an empty value for every Config_Schema variable and without `NODE_ENV`, except where a Start_Case sets them | `@next/env` keeps a variable that already exists, even an empty one, and the Config_Validator treats empty as unset (R2.14), so Env_Files cannot change a result (D9, R13.14, R14.9) |
| 14 | `.npmrc` sets `engine-strict=true` | npm's own Engine_Check then stops `npm ci` and `npm install` with `EBADENGINE` before it changes anything (verified; R1.3, R1.6) |
| 15 | Tests keep the Data_Source `mock`: the preload deletes the Config_Schema variables and every `NEXT_PUBLIC_*` name, and the network guard refuses every connection and lookup outside loopback | Since `3eb5d7f`, the Repository, the files, the website content, and the Failure_Limiter write to Supabase when the Data_Source is `supabase`; a developer shell or Env_File that holds production keys must never reach production data (R15.3, R15.13, R15.14, security rule 1) |
| 16 | `secureSessionCookies()` of `src/lib/security/runtime.ts` stays the only Secure decision of the cookie writers, now `runtimeMode() === 'Production_Server'`; `isProductionRuntime()` goes, and the Signing_Module asks the Config_Accessor | Since `4cacbb4`, the four session files call it, so the change touches one function and two `cookieBase` constants (BC12, R20.2, R23.9, R23.10) |
| 17 | The CI_Pipeline is its own workflow, `.github/workflows/ci.yml`, beside the unchanged Deploy_Workflow | It needs no secret (R12.12), so it also checks pull requests from forks, and deployment keeps its Vercel steps (D1) |

## Architecture

### Module map

```mermaid
flowchart TB
  subgraph cfg["src/lib/config"]
    schema["schema.ts<br/>Config_Schema"]
    validator["validator.ts<br/>Config_Validator"]
    redact["redact.ts<br/>secret scrubber"]
    errors["errors.ts<br/>ConfigurationError"]
    report["startup-report.ts<br/>startup decision, texts"]
    accessor["accessor.ts<br/>Config_Accessor, Runtime_Mode<br/>server-only, sole process.env reader"]
    guard["startup-guard.ts<br/>runStartupGuard"]
  end
  rules["platform/rules.ts<br/>bootstrap rules"]
  instr["src/instrumentation.ts<br/>register()"]
  subgraph users["Configuration consumers"]
    signing["security/signing.ts"]
    sessions["portal, staff, platform session.ts<br/>platform/support.ts"]
    boot["platform/bootstrap.ts"]
    repo["repository.ts"]
    supa["supabaseClient.ts"]
    pages["login page, admin layout"]
  end
  subgraph http["src/lib/http"]
    ctx["request-context.ts<br/>Request_ID_Service"]
    codes["error-codes.ts<br/>Error_Code_Catalog"]
    envl["envelope.ts<br/>coded builders"]
    wrap["route.ts<br/>withApiRoute"]
    logger["log.ts<br/>Error_Log_Entry"]
    body["json.ts, request-guards.ts<br/>body readers"]
  end
  routes["src/app/api/**/route.ts"]
  harness["src/test/harness<br/>--import preload"]
  tests["Test_Files"]
  scripts["scripts/*.mjs"]
  ci[".github/workflows/ci.yml"]

  validator --> schema
  validator --> redact
  validator --> rules
  errors --> redact
  report --> validator
  accessor --> validator
  accessor --> errors
  guard --> accessor
  guard --> report
  instr -.->|"dynamic import, Node.js runtime"| guard
  signing --> accessor
  sessions --> accessor
  sessions --> signing
  sessions -->|"coded refusals"| envl
  boot --> accessor
  repo --> accessor
  supa --> accessor
  pages --> accessor
  wrap --> ctx
  wrap --> envl
  wrap --> logger
  wrap --> accessor
  envl --> codes
  envl --> ctx
  logger --> ctx
  logger --> redact
  logger --> accessor
  body --> envl
  routes --> wrap
  routes --> body
  routes --> sessions
  tests --> harness
  harness -.->|"Test marker, resolution, store reset"| accessor
  harness -.->|"parses Route_Files"| routes
  scripts --> schema
  scripts -.->|"expected startup texts"| report
  ci -.->|"npm run"| scripts
```

The map shows only edges that this feature adds or changes; routes keep their other imports. The configuration core (`schema`, `validator`, `redact`, `errors`, `startup-report`) imports no Next.js module and only pure modules by relative path (`src/lib/platform/rules.ts` and the three import-free modules it imports), so the Startup_Guard, the Test_Runner, and the scripts load the same code without a bundler.

### Request flow through `withApiRoute`

```mermaid
sequenceDiagram
  participant N as Next.js or a Route_Test
  participant W as withApiRoute
  participant Q as request-context.ts
  participant H as Route handler
  participant G as Session_Guard and body readers
  participant E as envelope.ts
  participant L as log.ts
  N->>W: request and route params
  W->>Q: requestIdFrom(request headers)
  Q-->>W: inbound ID if well formed, else a new UUID v4
  W->>H: call inside the request context
  H->>G: requireStaff or requireAdmin, JSON or multipart reader
  G-->>H: ok, or a coded refusal such as 401 session or 400 invalid_request
  alt handler returns a Response
    H-->>W: Response
    opt JSON_API_Route and status 400 to 599
      W->>E: normalize to an Error_Envelope, catch-all code if none, add request_id
    end
  else handler throws or rejects (Unexpected_Error)
    H--xW: thrown value
    alt Runtime_Mode is Production_Build
      W--xN: rethrow the same value, no log (R8.6)
    else Development, Test, or Production_Server
      W->>E: 500 internal_error envelope, plain text for GET /api/files/[fileId]
    end
  end
  W->>W: set exactly one x-request-id header
  opt status 400 to 599
    W->>L: one Error_Log_Entry, a logging failure changes nothing (R9.6)
  end
  W-->>N: Response
```

C5 to C9 define each step; C10 covers the guards and readers inside the handlers.

### Production server start

```mermaid
flowchart TD
  A["npm start, or next start with any NODE_ENV"] --> B["startServer binds the port<br/>connections wait"]
  B --> C["router-server: loadConfig(PHASE_PRODUCTION_SERVER)<br/>Env_File values copied into process.env<br/>a value already set, even empty, wins"]
  C --> D["render-server: await app.prepare()"]
  D --> E["NextNodeServer.prepareImpl:<br/>require .next/server/instrumentation.js, await register()"]
  E --> F{"NEXT_RUNTIME is nodejs?"}
  F -->|no| G["return"]
  F -->|yes| H["import startup-guard.ts, runStartupGuard()"]
  H --> I["Config_Accessor: snapshot process.env once<br/>Runtime_Mode Production_Server"]
  I --> J["startup-report.ts: run the Config_Validator"]
  J --> K{"Configuration_Problem,<br/>or the validator threw?"}
  K -->|yes| L["stderr: one report, every problem with its fix<br/>wait for the flush, at most 2 s<br/>process.exit(1)"]
  K -->|no| M["stdout: one status line<br/>stderr: in-memory data warning"]
  M --> O["register() resolves, waiting requests are served"]
```

`next dev` reaches the same guard through `runInstrumentationHookIfAvailable()` with Runtime_Mode Development: problems become warnings and the start continues (R3.13, R3.19). `next build` compiles `src/instrumentation.ts`, never calls `register()`, and sets `NEXT_PHASE=phase-production-build` for itself and its workers.

On Vercel (D14), a Function instance builds the same `NextNodeServer` and awaits `register()` before it answers its first request; `vercel build` runs `next build`, which never calls `register()`. A guard stop makes that first request fail with a Vercel error page, so the HTTP checks of the Deploy_Workflow fail and the deployment is not promoted. The task list checks this path on the first preview deployment, because it depends on Vercel's runtime rather than on code in this repository.

### CI and local verification

```mermaid
flowchart LR
  subgraph cirun["CI_Pipeline: pull request or push to main, ubuntu-24.04, contents read, 20 min"]
    direction LR
    c1["checkout<br/>full commit SHA"] --> c2["setup-node, full commit SHA<br/>node-version-file .nvmrc"]
    c2 --> s1["install<br/>npm ci"] --> s2["lint<br/>npm run lint"] --> s3["type-check<br/>npm run typecheck"]
    s3 --> s4["test<br/>npm test"] --> s5["build<br/>npm run build"] --> s6["production start check<br/>npm run check:production-start"]
  end
  s6 --> st["one CI_Status_Check<br/>passes only when every stage exits 0"]
  subgraph local["Developer machine: npm run verify"]
    direction LR
    v1["lint"] --> v2["typecheck"] --> v3["test"] --> v4["build"] --> v5["check:production-start"]
  end
  subgraph runner["npm test and the category scripts"]
    direction LR
    r1["scripts/run-tests.mjs<br/>Test_Files, sanitized environment"] --> r2["node --import harness/setup.ts --test"] --> r3["reporter: per-file counts<br/>fail on 0 tests"]
  end
  s4 -.-> r1
  v3 -.-> r1
```

A failed stage stops the run (R12.5, R13.7). `verify` does not run `npm ci`. Because `next build` rewrites `.next`, `verify` should not run while `next dev` serves from the same folder.

The Deploy_Workflow keeps running on every push with its own type-check, lint, and test steps. The CI_Pipeline adds the build and the Production_Start_Check, runs for pull requests, and is the status check that branch protection requires (D1, R12.17). Both workflows call `npm test`, which after this feature runs every Test_File.

### New and changed files

| Path | Change | Responsibility | Requirements | C |
|---|---|---|---|---|
| `.nvmrc` | new | `24.22.2` (newest 24.x, bundles npm 11.19.1) and one LF | R1.2, R1.4, R1.8 | C1 |
| `.npmrc` | new | `engine-strict=true` | R1.3, R1.6, R1.7, BC7 | C1 |
| `package.json` | changed | `engines` (`node` 24.x, `npm` 11.x); Npm_Scripts | R1.1, R13, BC10, BC11 | C1, C12 |
| `package-lock.json` | changed | Same `engines` in `packages[""]`; no package changes | R1.1 | C1 |
| `next.config.js` | changed | `experimental.instrumentationHook: true`; the `APP_SECRET` throw of `4cacbb4` goes, since the Startup_Guard reports that problem with every other one | R3.1, R3.2, R3.7, BC15 | C3 |
| `tsconfig.typecheck.json` | new | `typecheck` scope: `tsconfig.json` without `.next` | R13.2 | C12 |
| `.env.example` | changed | Rendered from the Config_Schema, then a closing section for `NEXT_PUBLIC_SITE_URL` and `CONTEXT7_API_KEY`, marked as not checked by the Config_Validator | R2.18, R2.19, R2.22, R3.8 | C2 |
| `README.md` | changed | Toolchain, configuration, error codes, CI and branch protection, scripts, test seed | R1.5, R2.20, R7.14, R12.17, R13, R15.7 | C1, C2, C6, C11 to C14 |
| `.github/workflows/ci.yml` | new | CI_Pipeline | R1.4, R12 | C11 |
| `src/instrumentation.ts` | new | `register()` runs the Startup_Guard in the Node.js runtime | R3.1, R3.2, R3.17 | C3 |
| `src/lib/config/schema.ts` | new | Config_Schema, format rules, `APP_SECRET` command, Env_Example text; no imports | R2.1, R2.18, R2.22, R2.25, R3.8 | C2 |
| `src/lib/config/validator.ts` | new | Config_Validator; bootstrap rules from `src/lib/platform/rules.ts` | R2.2 to R2.17, R2.21, R2.23, R2.24, R2.26, R3.3 to R3.5, R3.12, R3.16 | C2 |
| `src/lib/config/redact.ts` | new | Secret-substring scrubbing, shared with `log.ts` | R3.16, R4.10, R5.9, R8.5, R9.5 | C2, C8 |
| `src/lib/config/errors.ts` | new | `ConfigurationError` | R4.4, R4.10, R4.11, R5.2 | C2 |
| `src/lib/config/accessor.ts` | new | Config_Accessor: snapshot, Runtime_Mode, getters, test-only overrides | R4, R5.1 | C2 |
| `src/lib/config/startup-report.ts` | new | Pure startup decision and message texts | R3.3 to R3.19 | C3 |
| `src/lib/config/startup-guard.ts` | new | `runStartupGuard()`: write, flush, exit | R3.1, R3.2, R3.6, R3.13, R3.18, R3.19 | C3 |
| `src/lib/security/signing.ts` | changed | Key from the Config_Accessor; fails closed in Production_Server and Production_Build instead of through `isProductionRuntime()`; `verifySupportToken` signs the `exp` text it received (C4) | R5, BC2, BC8 | C4 |
| `src/lib/security/password.ts` | changed | `verifyPassword` returns false for stored costs 65,536 to 1,048,576 | R18.4, BC6 | C15 |
| `src/lib/staff/session.ts` | changed | Coded Staff_Guard refusals, `support_read_only` included; its cookie writes already call `secureSessionCookies()` at each write | R7.9, R7.12, R7.16, R7.17, R7.19, R10.9, R23 | C10 |
| `src/lib/platform/session.ts` | changed | `cookieBase` becomes a function, so that `secureSessionCookies()` runs at each cookie write; coded Operator_Guard refusals | R7.9, R7.12, R7.16, R7.17, R10.9, R23.9, BC12 | C10 |
| `src/lib/platform/support.ts` | changed | `cookieBase` becomes a function, as in `platform/session.ts` | R23.9, R23.10, BC12 | C10 |
| `src/lib/security/runtime.ts` | changed | `secureSessionCookies()` returns `runtimeMode() === 'Production_Server'`; `isProductionRuntime()` is removed | R20.2, R23.9, R23.10, BC2, BC12 | C10 |
| `src/lib/security/__tests__/runtime.test.ts` | rewritten | The one Existing_Test that changes: it pins the protections of BC2, BC12, and BC15 through Runtime_Mode, the Config_Accessor, and the Startup_Guard | R15.9 | C4, C10 |
| `src/lib/supabaseServer.ts` | changed | `usesSupabaseDataSource()` and `getSupabaseServerClient()` read the Data_Source, the URL, and the service-role key through the Config_Accessor | R2.9, R4.1 | C2 |
| `src/lib/security/rate-limit.ts` | changed | The `APP_SECRET` of the shared counters through the Config_Accessor | R4.1 | C2 |
| `src/lib/platform/entitlements-server.ts`, `src/lib/site/http.ts` | changed | `planLimitResponse` and `siteRefused` return coded envelopes that keep `key` and `errors` | R7.2, R7.20, R10.4, D13 | C6, C10 |
| `src/lib/platform/bootstrap.ts` | changed | Bootstrap pair through the Config_Accessor, same creation rules | R4.1, R4.13, BC14 | C2 |
| `src/app/dashboard/(auth)/login/page.tsx`, `src/app/admin/(console)/layout.tsx` | changed | Demo content exactly when the Config_Accessor returns Data_Source `mock` | R4.12, BC13 | C2 |
| `src/lib/supabaseClient.ts` | changed | Config_Accessor values, lazy client (imported nowhere today) | R4.1 | C2 |
| `src/lib/repository.ts` | changed | 0 ms simulated delay in a Test process | D10, R13.12 | C2, C14 |
| `src/lib/http/request-context.ts` | new | Request_ID_Service | R6 | C5 |
| `src/lib/http/error-codes.ts` | new | Error_Code_Catalog registry: 20 codes with their declared extra properties, one catch-all per status; no imports | R7.2, R7.4, R7.5, R7.14, D13 | C6 |
| `src/lib/http/envelope.ts` | new | Coded builders, Generic_Error_Message, normalization | R7, R10 | C6 |
| `src/lib/http/route.ts` | new | `withApiRoute` | R6.5 to R6.9, R8, R9.2, R9.6 | C7 |
| `src/lib/http/log.ts` | new | Error_Log_Entry writer and redaction | R8.4, R8.5, R9 | C8 |
| `src/lib/http/json.ts` | changed | JSON object reader; existing helpers return coded envelopes | R7.7, R7.8, R11.1 to R11.3, R11.5, R11.6 | C9 |
| `src/lib/http/request-guards.ts` | changed | Multipart Unreadable_Body gets 400 `invalid_request` | R11.4 | C9 |
| `src/lib/uploads/process.ts` | changed | `UploadRejected` without a parameter property, which [type stripping](https://nodejs.org/learn/typescript/run-natively) rejects | R15.1 | C9 |
| `src/app/api/**/route.ts` (every Route_File) | changed | Wrapped handlers, coded errors, body readers of `src/lib/http/` | R6 to R11, D4 | C10 |
| `scripts/run-tests.mjs` | new | Test_Scripts: discovery, preload, sanitized environment | R13.4 to R13.6, R13.8, R13.9, R13.12, R13.14 | C12 |
| `scripts/verify.mjs` | new | `verify` | R13.7 | C12 |
| `scripts/check-production-start.mjs` | new | Production_Start_Check | R14 | C13 |
| `scripts/lib/*.mjs` | new | `child-env`, `test-files`, `test-reporter`, `processes`, `start-cases` | R13.10, R13.11, R13.14, R14 | C12, C13 |
| `src/test/harness/*.ts` | new | `setup.ts` preload, `resolve.ts`, fixed clock, seeded generator and property runner, store discovery and reset, Route_Inventory parser, request and session builders | R15, R4.7 | C14 |
| `src/test/routes/*.test.ts` | new | Generic checks over the Route_Inventory; characterization of the Pinned_Route_Handlers by area | R7.18, R11, R17, R19 to R24 | C10, C15 |
| `src/test/static/*.test.ts` | new | Static scans (wrapper, body reads, `process.env`, Secure flags) and file checks (toolchain, Env_Example, README codes) | R1.8, R2.19, R4.8, R7.18, R11.8, R23.10 | C1, C2, C6, C10 |
| `src/lib/{payroll,security}/__tests__/`, `src/lib/__tests__/` | new files | Module characterization: payroll, money, passwords, signing, rate limits | R5, R16, R18 | C4, C15 |
| `src/lib/{config,http}/__tests__/`, `src/test/scripts/` | new | Component tests of C2, C3, C5 to C9, C12, and C13 | R2 to R4, R6 to R9, R13, R14 | C2 to C13 |

The Existing_Tests other than `runtime.test.ts`, and the Existing_UI_Consumers, stay unchanged (R15.9, R10.8).

## Components and Interfaces

Each component gives its responsibility, files, public interface, behavior, the mechanism behind each criterion, and its tests.

### C1. Toolchain pinning (Requirement 1)

**Responsibility.** Declare one Supported_Toolchain (Node.js 24.x, npm 11.x), pin CI to one exact Node.js release, and make npm refuse to install on any other version.

**Files.**

| File | Content |
|---|---|
| `package.json` | `"engines": { "node": "^24.0.0", "npm": "^11.0.0" }` |
| `package-lock.json` | The same `engines` object in `packages[""]`, so that the next `npm install` does not rewrite the root entry |
| `.npmrc` | One line: `engine-strict=true` |
| `.nvmrc` | `24.22.2` and one LF, ASCII, no byte order mark. Written by the editor or by `node -e "require('fs').writeFileSync('.nvmrc','24.22.2\n')"`, because `>` in PowerShell 5.1 writes UTF-16 with a byte order mark. `.gitattributes` (`* text=auto eol=lf`) keeps the LF on checkout |
| `.github/workflows/ci.yml` | `actions/setup-node` with `node-version-file: .nvmrc`; no step installs another npm (C11) |
| `README.md` | "Toolchain" section: Node.js 24.x and npm 11.x, `.nvmrc` with 24.22.2, the `EBADENGINE` stop, and switching versions with nvm, nvm-windows, fnm, or Volta |

**Interface.** Configuration only. The canonical ranges (semver `validRange`) are `>=24.0.0 <25.0.0-0` for Node.js and `>=11.0.0 <12.0.0-0` for npm.

**Behavior.**

| Situation | Result |
|---|---|
| `npm ci` or `npm install` on Node.js 24.x with npm 11.x | Installs. Each of the 296 Lockfile packages that declare `engines` accepts the toolchain (verified) |
| Node.js outside 24.x or npm outside 11.x, with npm 10.0.0 or later, from PowerShell 5.1 or a Linux shell | npm stops with exit code 1 and `EBADENGINE` before it changes anything, and writes `Required: {"node":"^24.0.0","npm":"^11.0.0"}` and an `Actual:` line with both versions in use to standard error |
| CI run | setup-node installs Node.js 24.22.2 with its bundled npm 11.19.1 |
| Developer machine today (Node.js 24.19.0, npm 11.17.0) | Inside the ranges, so installs keep working. The README recommends 24.22.2, because 24.22.1 was a security release that the range cannot require (R1.1 admits all of 24.x) |

Prerelease builds such as npm `11.0.0-pre.1` sort below `11.0.0`, fall outside the ranges, and count as unsupported.

**Criterion → mechanism.**

| Criterion | Mechanism |
|---|---|
| R1.1 | `^24.0.0` and `^11.0.0` admit exactly the 24.x and 11.x releases |
| R1.2 | `.nvmrc` holds `24.22.2`, a published 24.x release that bundles npm 11.19.1, in the byte form above |
| R1.3, R1.6 | `engine-strict=true` makes npm's Engine_Check raise `EBADENGINE` before npm writes `node_modules`, the Package_Manifest, or the Lockfile (verified for `npm ci` and `npm install`); the error lists the required ranges (`Required:`) and the versions in use (`Actual:`) |
| R1.4 | setup-node reads `.nvmrc` on every run and keeps the bundled npm (C11) |
| R1.5 | README "Toolchain" section |
| R1.7 | Every `engines` range in the Lockfile contains the Supported_Toolchain; `toolchain.test.ts` keeps checking it |
| R1.8 | `toolchain.test.ts` |

**Tests.**

| Test_File | Category | Checks |
|---|---|---|
| `src/test/static/toolchain.test.ts` | unit | R1.1, R1.8: `validRange` of `engines.node` and `engines.npm` equals the canonical ranges, through `next/dist/compiled/semver` (installed with `next`; `validRange` and `subset` verified). R1.2, R1.8: `.nvmrc` exists, is ASCII without a byte order mark, and matches `^24\.(0\|[1-9]\d*)\.(0\|[1-9]\d*)(\r\n\|\n\|\r)?$`; `.npmrc` contains `engine-strict=true`. R1.7: `subset(<canonical range>, range)` holds for each `node` and `npm` string in `packages[*].engines` |
| `src/test/static/engine-check.test.ts` | unit | R1.3, R1.6 in a temporary folder with the repository's `.npmrc` and deliberately unsatisfiable ranges, because npm cannot be told to check another version: `npm install --offline` with a bad `node` range; `npm install --offline ./dep` (a local folder dependency) with a bad `npm` range, after which `package.json` is byte-identical and no Lockfile or `node_modules` exists; `npm ci --offline` with a minimal Lockfile, after which a sentinel file in `node_modules` remains. Each case exits non-zero, and standard error contains `EBADENGINE`, `Required:`, and `Actual:`. npm runs as `process.execPath` with the `npm-cli.js` of `npm_execpath` or of the Node.js installation, without a shell, without `npm_config_*` variables, and with empty user and global config files, so that developer settings cannot change the result |
| `src/test/static/readme.test.ts` | unit | R1.5: the README names Node.js 24.x, npm 11.x, `.nvmrc`, and `EBADENGINE`. Later components add their README checks to this file |

### C2. Configuration schema, validator, and accessor (Requirements 2 and 4)

**Responsibility.** One definition of the eight Config_Schema variables, a pure Config_Validator, and one server-only Config_Accessor through which all code reads configuration values and the Runtime_Mode.

**Files.** In `src/lib/config/`: `schema.ts` (no imports), `validator.ts` (imports `./schema.ts`, `./redact.ts`, `../platform/rules.ts`), `redact.ts` (no imports), `errors.ts` (`./redact.ts`), and `accessor.ts` (`server-only`, `node:async_hooks`, the others). `.env.example` is the output of `renderEnvExample()`. The pure files use `.ts` import extensions (`allowImportingTsExtensions` is on), so `node`, the Test_Runner, and webpack load them without the harness. `src/lib/platform/rules.ts` qualifies: it imports only `./permissions.ts`, `./entitlements.ts`, and `./coupons.ts`, which import nothing, and the Existing_Test `rules.test.ts` loads it under `node --test` (verified). No module reads configuration at module top level.

**Config_Schema (R2.1, R2.25).** Browser_Exposed means the name starts with `NEXT_PUBLIC_`. `checkFormat(name, value, mode)` gives `ok` for the accepted values and `format` for any other set value.

| Variable | Required | Accepted values | Default | Placeholder | Secret |
|---|---|---|---|---|---|
| `APP_SECRET` | Production_Server, either Demo_Mode | 32 to 4,096 characters, U+0020 to U+007E, no space first or last (R2.2) | none | none | yes |
| `NEXT_PUBLIC_SUPABASE_URL` | Production_Server, Demo_Mode off | `^https://H(:P)?/?$`, H being `[A-Za-z0-9-]{1,63}` labels joined by `.` (253 characters at most) and P `[1-9][0-9]{0,4}` up to 65535; Development and Test also accept `http://` with H `localhost` or `127.0.0.1` (R2.3, R2.4) | none | `https://your-project.supabase.co` | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production_Server, Demo_Mode off | At most 4,096 characters: `^sb_publishable_[\x21-\x7E]+$`, or a Legacy_JWT_Key with `role` `anon` (R2.5) | none | `your-anon-key` | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Production_Server, Demo_Mode off | The same with `sb_secret_` and `service_role` (R2.6) | none | `your-service-role-key` | yes |
| `NEXT_PUBLIC_DATA_SOURCE` | never | `mock` or `supabase` after trimming and lowercasing (R2.9); another set value gives `format` (R2.10) | `mock` | none | no |
| `ECOURIER_DEMO_MODE` | never | Exactly `true` or `false` (R2.13) | `false` | none | no |
| `PLATFORM_BOOTSTRAP_EMAIL` | never | `operatorEmailProblem(value) === null`: after `normalizeOperatorEmail` (trim, lowercase), at most 160 characters matching `^[^\s@]+@[^\s@]+\.[^\s@]+$` (R2.23) | none | none | no |
| `PLATFORM_BOOTSTRAP_PASSWORD` | never | `adminPasswordProblem(value) === null`: 12 to 128 UTF-16 code units, untrimmed, with an ASCII digit and another code unit (R2.24) | none | none | yes |

`readLegacyJwt` decodes the middle of three `[A-Za-z0-9_-]+` segments with `Buffer.from(s, 'base64url')`, a fatal UTF-8 `TextDecoder`, and `JSON.parse` inside `try`, and never throws; a payload that is not a plain JSON object gives `undecodable` (R2.21).

**Problems and order (R2.17).** Each problem reads `<variable> <message>. <fix>`: names and fixed words, never a value.

| `rule` | Raised when | Message; fix |
|---|---|---|
| `required` | `APP_SECRET` unset in Production_Server (R3.3), or a Supabase_Variable there with Demo_Mode off (R3.4) | Required to start the production server; set it (`APP_SECRET` with `APP_SECRET_COMMAND`, R3.8) |
| `placeholder` | A Production_Variable holds its placeholder (R2.15) | Is the `.env.example` placeholder; set the real value or remove it |
| `format` | A set value breaks its rule | Does not match `<formatRule>`, which lists the allowed values (R2.10, R2.13); set a matching value (`APP_SECRET` with `APP_SECRET_COMMAND`) |
| `undecodable` | An undecodable JWT payload, or a check that threw (R2.21) | Could not be decoded or checked; copy the value again |
| `demo_mode_data_source` | `ECOURIER_DEMO_MODE` is `true` and the Data_Source is `supabase` (R2.11) | Demo_Mode runs only on the Data_Source `mock`: set `NEXT_PUBLIC_DATA_SOURCE=mock` or `ECOURIER_DEMO_MODE=false` |
| `data_source_needs` | Development, the Data_Source `supabase`, and `APP_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, or `SUPABASE_SERVICE_ROLE_KEY` unset (R2.27) | The Data_Source `supabase` needs this variable: set it, or use `NEXT_PUBLIC_DATA_SOURCE=mock` |
| `secret_in_browser_variable` | A set `NEXT_PUBLIC_*` value starts with `sb_secret_`, is a `service_role` Legacy_JWT_Key, or equals a set `APP_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` (R2.7) | A secret is set in a Browser_Exposed_Variable; remove it, and rotate the secret if a Production_Build ran with it |
| `secret_named_browser_variable` | A set `NEXT_PUBLIC_*` name matches `/SECRET\|SERVICE_ROLE/i` (R2.8) | Browser_Exposed_Variables cannot hold secrets; remove it |
| `bootstrap_incomplete` | Exactly one bootstrap variable is set; names the other (R2.26) | Not set, so no first Platform_Operator is created until both are set; set it or remove the other |

Order: (1) Demo_Mode is on exactly when the raw `ECOURIER_DEMO_MODE` is `true` (R2.12). (2) Per variable in table order, an unset value (R2.14) gets `required` or nothing, a placeholder only `placeholder` and counts as unset (R2.15), and any other value at most one of `format` and `undecodable`, in every mode (R2.16). (3) `bootstrap_incomplete`, an invalid value counting as set; then `demo_mode_data_source` (R2.11); then, in Development only, `data_source_needs` per variable in table order (R2.27). (4) The two browser rules per set `NEXT_PUBLIC_*` name, in UTF-16 order. (5) `error` in Production_Server, else `warning` (R3.5, R2.26). (6) `keepSecretsOut` on every text with the set Secret_Variable values (R3.16). Checks run in `try` per variable, an exception giving `undecodable`; nothing reads files or the network. Step 3 names an unset variable outside Production_Server only while its partner is set, as R2.26 requires; no variable alone is required there apart from `data_source_needs` (R3.12).

**Public interface.**

```ts
// schema.ts
export type RuntimeMode = 'Development' | 'Test' | 'Production_Build' | 'Production_Server';
export const CONFIG_VARIABLES = [/* the eight names, in table order */] as const;
export type ConfigVariable = (typeof CONFIG_VARIABLES)[number];
export const CONFIG_SCHEMA: { readonly [K in ConfigVariable]: VariableSpec }; // table row, purpose, formatRule
export const SECRET_VARIABLES: readonly ConfigVariable[];  // also SUPABASE_VARIABLES, PRODUCTION_VARIABLES
export type ConfigValues = { readonly [K in ConfigVariable]: K extends 'NEXT_PUBLIC_DATA_SOURCE' ? string
  : K extends 'ECOURIER_DEMO_MODE' ? boolean : string | undefined };
export const APP_SECRET_COMMAND: string; // node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))", the command of the Env_Example since 4cacbb4
export function isUnsetValue(value: string | undefined): boolean;      // undefined or /^[ \t\r\n]*$/
export function readLegacyJwt(value: string): 'not_jwt' | 'undecodable' | { readonly role: unknown };
export function renderEnvExample(): string;
// validator.ts (EnvSnapshot = Readonly<Record<string, string | undefined>>)
export type VariableStatus = 'unset' | 'valid' | 'invalid'; // unset: R2.14 or R2.15; invalid: set and named by a problem
export interface ConfigurationProblem { variable: string; rule: ProblemRule; message: string; fix: string; severity: 'error' | 'warning' }
export function checkFormat(name: ConfigVariable, value: string, mode: RuntimeMode): 'ok' | 'format' | 'undecodable';
export function validateConfig(env: EnvSnapshot, mode: RuntimeMode): ConfigurationProblem[];
export function resolveConfig(env: EnvSnapshot, mode: RuntimeMode): ResolvedConfig; // problems, demoMode, values, status, secrets
// redact.ts, errors.ts
export function secretSubstringMask(text: string, secrets: readonly string[]): Uint8Array;  // shared with C8
export function keepSecretsOut(text: string, secrets: readonly string[]): string;
export class ConfigurationError extends Error { readonly variable: string; readonly rule: ProblemRule | 'test_only' | 'signing_unavailable' }
export function isConfigurationError(value: unknown): value is ConfigurationError;  // by name, across bundles
// accessor.ts, first statement: import 'server-only'
export function runtimeMode(): RuntimeMode;
export function isTestProcess(): boolean;                              // the harness marker only (D10)
export function getConfig<K extends ConfigVariable>(name: K): ConfigValues[K];
export function variableStatus(name: ConfigVariable): VariableStatus;  // never throws, never a value
export function showsDemoData(): boolean;                              // R4.12
export function dataSource(): 'mock' | 'supabase';                    // R2.9; usesSupabaseDataSource() returns dataSource() === 'supabase'
export function secretValues(): readonly string[];                     // for C8
export function configurationError(variable: string, rule: ConfigurationError['rule'], message: string): ConfigurationError;
export function beginServerStart(): { mode: RuntimeMode; env: EnvSnapshot };  // the Startup_Guard (C3) only
export function withTestConfig<T>(values: Record<string, string | undefined>, fn: () => T, options?: { mode?: RuntimeMode }): T;
```

**Runtime_Mode.** `runtimeMode()` returns the first match: the simulated mode of an open test scope; Test when the harness has set `globalThis[Symbol.for('ecourier.test-harness.v1')]`; Production_Server when the inlined `process.env.NEXT_RUNTIME` is neither `nodejs` nor `edge` (unbundled code without the harness fails closed); Development when the inlined `process.env.NODE_ENV` is `development` (only `next dev`); Production_Server after `beginServerStart()`; Production_Build when `process.env[PHASE_KEY]`, a computed key never inlined, is `phase-production-build`; else Production_Server. Shell values of `NEXT_RUNTIME` and `NODE_ENV` cannot move a Test process, and since `next build` never calls `register()`, a stray `NEXT_PHASE` cannot make a started server Production_Build (R3.17). Contract with C14: before any application module loads, `setup.ts` sets the marker, deletes every Config_Schema and `NEXT_PUBLIC_*` variable, `NEXT_RUNTIME`, and `NEXT_PHASE`, and sets `NODE_ENV=test` (R15.10).

**Snapshot, reads, and test scopes.** State lives on `globalThis[Symbol.for('ecourier.config.v1')]`, shared by every bundle of the process even when `accessor.ts` is evaluated twice (R4.3). The first read freezes `process.env[name]` for each Config_Schema name, read with computed keys that the define plugin never inlines (D8, R4.9), plus every `NEXT_PUBLIC_*` key; the snapshot is never refreshed, so changes apply after a restart. In a Production_Server the Startup_Guard is the first reader, through `beginServerStart()`. `getConfig(name)` throws `configurationError(name, rule, '<name> <message>. <fix>')` in Production_Server when a problem names `name`, and otherwise returns the raw value when valid, else the default or `undefined` (R4.2, R4.4, R4.5). `withTestConfig` throws `test_only` and opens nothing unless the detected mode is Test (R4.11); otherwise it runs `fn` in an AsyncLocalStorage scope holding a frozen copy of `values` (other variables unset) and `options.mode ?? 'Test'`. Awaited work stays inside, subtests declared inside inherit the scope (node:test runs each test in an `AsyncResource` created where it is declared), and concurrent tests see only their own (R4.7). `dataSource()` applies R2.9 to the raw value, and `showsDemoData()` is `dataSource() === 'mock' && variableStatus('NEXT_PUBLIC_DATA_SOURCE') !== 'invalid'`: true for `mock` in any letter case and padding, unset, empty, or whitespace only (BC13), false for `supabase` and for a value that the `format` rule refuses.

| Runtime_Mode | Values from | A problem names the requested variable | `withTestConfig` |
|---|---|---|---|
| Development | Snapshot taken after Next.js loads the Env_Files | Default or `undefined` (R4.5) | `test_only` (R4.11) |
| Production_Build | Snapshot of the build process or worker | Default or `undefined` (R4.5) | `test_only` |
| Production_Server | Snapshot validated by the Startup_Guard (R4.9) | ConfigurationError naming the variable and rule (R4.4) | `test_only` |
| Test | The scope's values, else the normalized environment | Default or `undefined`, unless the scope simulates Production_Server | Allowed (R4.7) |

**Consumers (R4.1).**

| File | Today | After this feature |
|---|---|---|
| `src/lib/security/signing.ts` | `process.env.APP_SECRET`, used at 32+ characters | `getConfig('APP_SECRET')` on every call; C4 owns the fail-closed and random-key rules |
| `src/lib/platform/bootstrap.ts` | Computed `process.env[BOOTSTRAP_EMAIL_VAR]` (trimmed) and `process.env[BOOTSTRAP_PASSWORD_VAR]` | Either variable `unset`: `missing`. An `invalid` email, then an `invalid` password: `invalid` naming it. Otherwise the first `super_admin` gets `normalizeOperatorEmail(email)` and the untrimmed password from `getConfig`, as today (R4.13). Exports and `BootstrapState` stay |
| `src/app/dashboard/(auth)/login/page.tsx`, `src/app/admin/(console)/layout.tsx` | Module-level `(process.env.NEXT_PUBLIC_DATA_SOURCE ?? 'mock') === 'mock'`, inlined at build | `showsDemoData()` inside the render function (R4.12) |
| `src/lib/supabaseClient.ts` | Literal reads at module load | Lazy `getSupabaseClient()` and `isSupabaseConfigured()` through `getConfig`, same condition (URL and anon key set); still imported nowhere |
| `src/lib/repository.ts` | `delay(value, ms = 120)` | `ms = isTestProcess() ? 0 : 120` (D10); `recordPortalLogin` keeps its `0` |
| `src/lib/security/runtime.ts` | `secureSessionCookies()` and `isProductionRuntime()` decide from `NODE_ENV`, `VERCEL_ENV`, and `VERCEL` | `secureSessionCookies()` returns `runtimeMode() === 'Production_Server'`; `isProductionRuntime()` is removed; C10 owns the cookie writers |
| `src/lib/supabaseServer.ts` | `process.env['NEXT_PUBLIC_DATA_SOURCE']`, `process.env['NEXT_PUBLIC_SUPABASE_URL']`, and `process.env['SUPABASE_SERVICE_ROLE_KEY']` at each call | `usesSupabaseDataSource()` returns `dataSource() === 'supabase'`; the client takes `getConfig` values and keeps its error for a missing URL or key |
| `src/lib/security/rate-limit.ts` | `process.env['APP_SECRET']`, at least 32 characters, for the key hashes of the shared counters | `getConfig('APP_SECRET')`, with the same error when no valid value exists |

R2.14 is narrower than JavaScript `trim()`: `/admin/login` now shows the `missing` alert instead of `invalid` for a bootstrap password of only spaces, and `invalid` instead of `missing` for an email of only no-break spaces with a password set. Neither creates an operator, before or after.

**Scrubbing and Env_Example.** `keepSecretsOut` replaces every run of code units that `secretSubstringMask` marks (each substring of 8 or more code units shared with a secret) with `*`, collapses `**`, and repeats until nothing is marked; each round shortens the text. `ConfigurationError` scrubs its message, `stack`, and string properties in its constructor, and outside the pure core only `configurationError()` creates one, with `secretValues()`. A variable name inside a secret is scrubbed too: R4.10 and R5.9 win over R4.4. `renderEnvExample()` writes one comment block per variable (purpose, format rule, default, when required, Secret_Variable or not; `APP_SECRET` adds `APP_SECRET_COMMAND`; the bootstrap blocks keep today's notes on `#`, `$`, and removing both once real operators exist), with `APP_SECRET` and the bootstrap pair empty, the Supabase_Variables at their placeholders, `NEXT_PUBLIC_DATA_SOURCE=mock`, and `ECOURIER_DEMO_MODE=false` (R2.18, R2.22). A `.env` copied unchanged thus gives three placeholder warnings in `next dev` and stops a demo Production_Server, so the README tells demo operators to delete the Supabase lines. Variables outside the Config_Schema, `NEXT_PUBLIC_SITE_URL` (the website address) and `CONTEXT7_API_KEY` (Kiro MCP), follow in a closing section whose comment says that the Config_Validator does not check them (R2.19). Literal reads outside the Config_Schema stay where they are: `VERCEL` in `src/lib/site/store.ts` and `NEXT_PUBLIC_SITE_URL` in `src/lib/site/public.ts` (R4.1).

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R2.1, R2.25 | `CONFIG_SCHEMA`; the bootstrap pair is required nowhere |
| R2.2 to R2.6, R2.23, R2.24 | `checkFormat` per the schema table |
| R2.7 to R2.17, R2.21, R2.26, R2.27 | Problem table and order, `isUnsetValue`, `readLegacyJwt`; `dataSource()` returns `'mock' \| 'supabase'` (R2.9) |
| R2.18, R2.19, R2.22 | `renderEnvExample()`; `env-example.test.ts` |
| R2.20 | README "Configuration": required variables per Runtime_Mode, Demo_Mode, and browsers keeping the `NEXT_PUBLIC_` values of the last Production_Build |
| R4.1, R4.8 | Consumer table; `env-access.test.ts` |
| R4.2 to R4.5, R4.7, R4.9 to R4.11 | Snapshot, reads, and test scopes; scrubbing |
| R4.6 | `import 'server-only'` first: in client layers Next.js 14.2.5 resolves it to `next-invalid-import-error-loader`, so `next build` fails with an import trace naming the `'use client'` module; type-only imports are erased first. Read in the Next.js source, not run; one implementation task confirms it in a scratch copy, and the CI build stage enforces it |
| R4.12, R4.13 | `showsDemoData()`; the `bootstrap.ts` row |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/config/__tests__/schema.test.ts` | security | R2.1 to R2.6, R2.12, R2.14, R2.15, R2.23 to R2.25: the schema table and both sides of each limit (31/32 and 4,096/4,097 characters, U+001F and U+007F, labels 63/64, hosts 253/254, ports 0/1/65535/65536/`01`, `http://` per mode, wrong JWT roles, emails of 160/161 normalized characters, passwords of 11/12 and 128/129 code units, digits only, no digit) |
| `src/lib/config/__tests__/validator.test.ts` | security | Examples for R2.7 to R2.11, R2.13, R2.16, R2.21, R2.26, R2.27 (each single-set case, severity per mode; `supabase`, ` Supabase `, `Mock`, and `postgres` for R2.9 and R2.10), R3.3 to R3.5, R3.12. Property_Tests: R2.17 (any key order), R2.23 and R2.24 (agreement with `rules.ts`), R2.21 (no exception up to 4,096 characters), R3.16 (no 8-character secret substring, secrets built from message text included) |
| `src/lib/config/__tests__/accessor.test.ts` | security | R4.2, R4.4, R4.5, R4.7 (scope ends with `fn`, subtests inherit, concurrent tests apart, unsupplied variables unset), R4.10 (adversarial secrets), `variableStatus` |
| `src/lib/config/__tests__/accessor-process.test.ts` | security | R4.3, R4.9, R4.11 in child `node` processes that load `src/test/harness/resolve.ts` without the marker: a changed `process.env` and a second module copy keep the first value; an unbundled child is Production_Server; `withTestConfig` throws in Development, Production_Build, and Production_Server environments |
| `src/lib/config/__tests__/consumers.test.ts` | security | R4.12: `showsDemoData()` for unset, empty, whitespace, `mock`, `Mock`, `supabase`. R4.13: `bootstrapState()` and `ensureBootstrapAdmin()` for both, one, or neither variable, invalid values, and a mixed-case email with spaces (normalized email, untrimmed password). D10: a Repository call resolves before a 60 ms timer |
| `src/test/static/env-example.test.ts` | security | R2.18, R2.19, R2.22, R3.8: `.env.example`, CRLF read as LF, equals `renderEnvExample()`, lists exactly the Config_Schema variables, gives no Secret_Variable a value that passes its rule, and holds `APP_SECRET_COMMAND`, which prints a valid `APP_SECRET` |
| `src/test/static/env-access.test.ts` | security | R4.1, R4.8: every `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs` file under `src/` except `accessor.ts` and Test_Suite files, with comments and string text blanked (`${}` and line numbers kept). Reports `file:line` for `process.env` not followed by `.` or `?.` and an identifier, `process.env.<Config_Schema name>`, `process` followed by `[` or by neither `.` nor `?.`, and imports of `process` or `node:process`; in `accessor.ts`, literal `process.env.<Config_Schema name>` (D8). Self-checks flag today's `process.env[BOOTSTRAP_EMAIL_VAR]?.trim()` of `bootstrap.ts` and accept `process.env.NODE_ENV`. Also R4.12: both files call `showsDemoData()` in their default export |
| `src/test/static/client-boundary.test.ts` | security | R4.6: the value-import graph of every `'use client'` module (`@/`, relative, extensionless; type-only imports skipped) reaches neither `accessor.ts` nor a `server-only` importer; a failure names the module and the chain |

C2 adds an R2.20 check to `src/test/static/readme.test.ts`: the "Configuration" section names every Config_Schema variable and Runtime_Mode.

### C3. Startup_Guard (Requirement 3)

**Responsibility.** Validate the configuration once when a Development server or a Production_Server starts, before any response. Stop a misconfigured Production_Server with exit code 1 and one report of what to fix; warn and continue in Development.

**Files.** `src/instrumentation.ts`; `src/lib/config/startup-report.ts` (pure decision and texts, which C13's script imports); `src/lib/config/startup-guard.ts` (writes, flushes, exits); `next.config.js` (`experimental: { instrumentationHook: true }`, and without the `APP_SECRET` throw that `4cacbb4` added for `PHASE_PRODUCTION_SERVER`, because that throw ended `next start` with one variable named, before the guard could report every problem; BC15).

**Interface.**

```ts
// src/instrumentation.ts
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') { // inlined, so the edge compilation drops the branch
    try {
      await (await import('./lib/config/startup-guard')).runStartupGuard();
    } catch {
      if (process.env.NODE_ENV === 'development') { // inlined: only next dev
        process.stderr.write('[eCourier] Warning: the startup configuration check could not run.\n');
        return;
      }
      throw new Error('[eCourier] The startup configuration check could not run.');
    }
  }
}
// startup-report.ts: imports only ./schema.ts, ./validator.ts, ./redact.ts
export type GuardMode = 'Development' | 'Production_Server';
export interface StartupOutcome { action: 'continue' | 'stop'; stdout: readonly string[]; stderr: readonly string[] }
export const REPORT_HEADER: string; // also DEMO_HINT, IN_MEMORY_WARNING, RANDOM_KEY_WARNING
export function statusLine(dataSource: 'mock' | 'supabase', demoMode: boolean): string;
export function evaluateStartup(env: EnvSnapshot, mode: GuardMode, resolve?: typeof resolveConfig): StartupOutcome; // resolve: test seam
// startup-guard.ts: writeStderr resolves on flush; defaults are the process streams, process.exit, and 2,000 ms
export interface GuardIO { writeStdout(text: string): void; writeStderr(text: string): Promise<void>; exit(code: 1): void }
export async function runStartupGuard(io?: GuardIO, options?: { flushLimitMs?: number }): Promise<void>;
```

**Steps of `runStartupGuard`.** `beginServerStart()` gives `mode` and the snapshot `env` (guard mode Development when `mode` is, else Production_Server). A `WeakSet` on `globalThis[Symbol.for('ecourier.startup-guard.v1')]` lets each snapshot, that is each server process or test scope, report once (R3.13). `evaluateStartup` runs, its own exception counting as a validator exception; `stdout` is written, then `stderr`. On `stop`, the guard awaits the flush or `flushLimitMs`, then calls `io.exit(1)`, while `register()` and `app.prepare()` stay pending, so no request is answered (R3.6).

**Exit instead of throw** (main design choice 1). A thrown error other than `MODULE_NOT_FOUND` also ends `next start` with exit code 1, but Next.js prints it with its prefix and a stack trace, outside the scrubber (R3.7, R3.16), so the guard writes its own report, waits for the flush up to 2 s, and exits. Load failures are rethrown as a plain `Error` without `code`, since Next.js ignores `MODULE_NOT_FOUND` (a missing chunk, say) and would serve unguarded; under `next dev`, `register()` warns and returns.

**Behavior per Runtime_Mode.**

| Runtime_Mode | Validator result | Outcome |
|---|---|---|
| Production_Server (`npm start`, `next start`, any `NODE_ENV`, or a Vercel Function instance) | Problems, all errors (R3.5); a half-set bootstrap pair (`bootstrap_incomplete`) counts | `stop`; one `stderr` report: `REPORT_HEADER`, each problem's variable, `rule`, `message`, and `Fix:` line, then `DEMO_HINT` once if Demo_Mode is off and a Supabase_Variable is `required` or `placeholder` (R3.9) |
| Production_Server | None | `continue`; `statusLine(dataSource, demoMode)` on `stdout`, and `IN_MEMORY_WARNING` on `stderr` only while the Data_Source is `mock` (R3.10, R3.11) |
| Production_Server | Threw | `stop`; one message that the configuration could not be validated, with only the error's `name` (R3.18) |
| Development (`next dev`) | Any; nothing is required (R3.12) | `continue`; a warning per problem, then `RANDOM_KEY_WARNING` while `APP_SECRET` is not `valid` (R3.13, R3.14) |
| Development | Threw | `continue`; one warning that the configuration could not be validated (R3.19) |
| Production_Build, Test | Never in a build (`next build` does not call `register()`); in Test only when a test calls it | None; in Test, as the simulated mode |

A Vercel Function instance follows the Production_Server rows. Its report goes to the function log, and `process.exit(1)` ends the instance, so Vercel answers the request that started it with an error page and the next request starts a new instance, which reports again (D14).

Texts (C13 matches the status line and the warnings):

```text
[eCourier] Configuration check failed. The production server will not start.
  - APP_SECRET (required): is required to start the production server.
    Fix: set APP_SECRET to 32 to 4,096 printable ASCII characters with no space at either end. Generate one with: <APP_SECRET_COMMAND>
  - (the Supabase_Variable entries)
  - PLATFORM_BOOTSTRAP_PASSWORD (bootstrap_incomplete): is not set, so no first Platform_Operator is created until both are set.
    Fix: set PLATFORM_BOOTSTRAP_PASSWORD, or remove PLATFORM_BOOTSTRAP_EMAIL.
  A demo deployment without Supabase can set ECOURIER_DEMO_MODE=true.
stdout: [eCourier] Configuration OK. Runtime mode: Production_Server. Data source: mock. Demo mode: off.
stdout on Vercel: [eCourier] Configuration OK. Runtime mode: Production_Server. Data source: supabase. Demo mode: off.
stderr: [eCourier] Warning: all data is held in memory and is lost when the process stops (data source: mock).
next dev: [eCourier] Warning: APP_SECRET is not set or not valid, so a random signing key is in use. File links and tracking, portal, staff, operator, and support session tokens stop working when the server process restarts.
```

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R3.1, R3.2 | `next start` awaits `register()` of `.next/server/instrumentation.js` inside `app.prepare()` after `loadEnvConfig` (verified in 14.2.5), for `npm start` too; `next dev` awaits it through `runInstrumentationHookIfAvailable()`; a restart is a new process and snapshot; a Vercel Function instance awaits `register()` before its first request (D14), which the first preview deployment confirms (task list) |
| R3.3 to R3.5, R3.9 to R3.13, R3.18, R3.19 | The validator's rules and severities (C2), the table above, the `WeakSet` |
| R3.6, R3.7 | One `stderr` write with each problem's variable, `rule`, and fix; `process.exit(1)` after the flush, with `app.prepare()` pending |
| R3.8 | `APP_SECRET`'s `required` and `format` fixes hold `APP_SECRET_COMMAND`, which `renderEnvExample()` also writes |
| R3.14 | `RANDOM_KEY_WARNING` names all six Signed_Value_Kinds (R3.14 lists four), exactly when C4 uses its random key |
| R3.15 | `register()` never runs in a build, and the Config_Accessor never throws there (R4.5); signing runs only in route handlers and per-request pages; the CI build sets no Config_Schema variable (R12.19), so build-time signing would fail CI (R5.2) |
| R3.16 | Problems hold names and fixed words (C2); every output passes `keepSecretsOut` with the set Secret_Variable values read from `env` without the validator, so the scrub holds when it throws; the fallback `Error` has a fixed message |
| R3.17 | The guard mode comes from the inlined build-time `NODE_ENV` and `beginServerStart()`, not the runtime `NODE_ENV` |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/config/__tests__/startup-report.test.ts` | security | Examples per table row, a half-set bootstrap pair, the six kinds of the random-key text, and the Data_Source `supabase` (status line without `IN_MEMORY_WARNING`) included (R3.3 to R3.14, R3.18, R3.19). Property_Tests: in Production_Server, `stop` exactly when `validateConfig` reports a problem, with every problem's variable, rule, and fix (R3.6, R3.7); `DEMO_HINT` at most once (R3.9); no output holds an 8-character substring of a set Secret_Variable, even when an injected `resolve` throws one (R3.16) |
| `src/lib/config/__tests__/startup-guard.test.ts` | security | A fake `GuardIO` under `withTestConfig(values, fn, { mode })`: one report per snapshot (R3.13), one `exit(1)` after the flush or `flushLimitMs` (R3.6). Child `node` processes with `src/test/harness/resolve.ts`, no Test marker, and only the case's variables (unbundled, `NEXT_RUNTIME` and `NODE_ENV` act as inlined) call `register()` twice: `edge` writes nothing; `nodejs` with `production` exits 1 after one report, or prints the status line and warning when valid; `development` warns once and exits 0 (R3.2, R3.13, R3.14); a failing guard import rejects without `code`, or warns in `development` |
| `scripts/check-production-start.mjs` (C13) | none (script) | R3.1, R3.6 to R3.11, R3.17 on a real `next start` |
| CI build stage (C11) | none | R3.15 |

A real `next dev` start is checked by hand (README): `ECOURIER_DEMO_MODE=yes` gives one `format` warning, and the server serves.

### C4. Signing_Module (Requirement 5)

**Responsibility.** Create and verify every Signed_Value_Kind with HMAC-SHA256 keyed by `APP_SECRET`; fail closed in Production_Server and Production_Build without a valid `APP_SECRET` (BC2, BC8); keep every created value byte for byte as at the Baseline_Commit.

**Files.** `src/lib/security/signing.ts` (changed); its callers keep their code.

**Interface.** Every export stays.

| Signed_Value_Kind | Create; verify | Lifetime constant (s) | Value; signed message |
|---|---|---|---|
| File link | `signedFileUrl`; `verifyFileSignature` | `FILE_LINK_TTL_SECONDS` 900; callers also sign 7,200 and 2,592,000 | `/api/files/<encodeURIComponent(fileId)>?exp=<exp>&sig=<sig>`; `file\0<fileId>\0<exp>` |
| Tracking_Session | `createApplicantToken`; `verifyApplicantToken` | `APPLICANT_SESSION_TTL_SECONDS` 7,200 | `<id>.<exp>.<sig>`; `applicant\0<id>.<exp>` |
| Portal_Session | `createPortalToken`; `verifyPortalToken` | `PORTAL_SESSION_TTL_SECONDS` 2,592,000 | `<id>.<exp>.<sig>`; `portal\0<id>.<exp>\0<hash>` |
| Staff_Session | `createStaffToken`; `verifyStaffToken` | `STAFF_SESSION_TTL_SECONDS` 604,800 | The same, scope word `staff` |
| Operator_Session | `createAdminToken`; `verifyAdminToken` | `ADMIN_SESSION_TTL_SECONDS` 43,200 | The same, scope word `admin` |
| Support_Session | `createSupportToken`; `verifySupportToken` | `SUPPORT_SESSION_TTL_SECONDS` 1,800 | `<adminId>.<vendorId>.<exp>.<sig>`; `support\0<adminId>.<vendorId>.<exp>\0<hash>` |

`\0` is U+0000, `<exp>` the creation time in whole seconds plus the lifetime, `<sig>` a 43-character base64url HMAC. Verify functions return a boolean (`verifyApplicantToken`: the applicant ID or `null`). Four exports only parse and need no key: `portalTokenSubject`, `staffTokenSubject`, `adminTokenSubject`, `supportTokenClaims`.

**Key selection.**

```ts
function signingKey(): Buffer {
  const secret = getConfig('APP_SECRET'); // throws in Production_Server when unset or invalid (R4.4)
  if (secret !== undefined) return Buffer.from(secret, 'utf8');
  const mode = runtimeMode();
  if (mode === 'Production_Build' || mode === 'Production_Server') throw configurationError('APP_SECRET', 'signing_unavailable',
    'APP_SECRET is missing or invalid, so values cannot be signed or verified in a production build or server.');
  return (globalKey.__deliveryflowSigningKeyV1 ??= randomBytes(32)); // Development and Test: today's global key
}
```

`const key = signingKey();` becomes the first statement of the twelve create and verify functions, before any input check (R5.2), and `mac(key, message)` takes it. Messages, encodings, shapes, input patterns, the expiry check, and the length-checked `timingSafeEqual` stay, with two exceptions. `verifySupportToken` signs the token's `exp` text, like the other token verifiers, instead of `Number(exp)`, which today accepts an `exp` with added leading zeros (against R5.6; at `96f1fa1` no Session_Guard reads the support cookie, so no Baseline_Response changes). `signedFileUrl` rethrows the `URIError` of `encodeURIComponent` (a lone surrogate in the file ID) with `message` and `stack` passed through `keepSecretsOut` and `secretValues()` (R5.9).

**Behavior per Runtime_Mode.**

| Runtime_Mode | `APP_SECRET` valid (R2.2) | Unset or invalid |
|---|---|---|
| Development, Test | Its value (in Test, the scope's) | One random key per process on `globalThis`, shared by every module instance (R5.3) |
| Production_Build | Its value | Each create and verify call raises `signing_unavailable` for `APP_SECRET` |
| Production_Server, Demo_Mode on or off | Its value | Each call raises the accessor's ConfigurationError for `APP_SECRET` (R4.4); the Startup_Guard already stops such a server |

A ConfigurationError that escapes a Route_Handler is an Unexpected_Error (C7).

Since `4cacbb4`, `signingKey()` throws only while `isProductionRuntime()` is true (`NODE_ENV` or `VERCEL_ENV` is `production`) and the value has fewer than 32 characters. The Runtime_Mode rule above replaces that check (BC2), so a `next start` with another `NODE_ENV` fails closed too, a value that breaks the R2.2 format rule counts as invalid (BC8), and `isProductionRuntime()` is removed from `src/lib/security/runtime.ts` (C10).

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R5.1 | `getConfig('APP_SECRET')` on every call, nothing cached |
| R5.2, R5.10 | Key lookup first; `getConfig` raises in Production_Server, the explicit throw in Production_Build |
| R5.3 | The `globalThis` key |
| R5.4, R5.5, R5.7 | Unchanged creation and verification: accepted before the Expiry_Time, rejected from it on |
| R5.6 | Patterns, length check, scope words; tokens sign their `exp` text, file links `Number(exp)`, so only file-link expiry times may differ in leading zeros |
| R5.8 | Subject checks (both IDs for Support_Session), the `!passwordHash` guard (a missing or empty hash fails, also for a value signed with an empty one), the hash in the message |
| R5.9 | Deliberate errors come from `configurationError()`, which scrubs every string property (C2); the `URIError` is scrubbed |

**Tests.** The Existing_Tests `signing.test.ts` and `platform-signing.test.ts` stay unchanged and pass on the random Test key (R15.9).

`src/lib/security/__tests__/runtime.test.ts` is the one Existing_Test that this feature rewrites (R15.9), because it sets `NODE_ENV`, `VERCEL_ENV`, `VERCEL`, and `APP_SECRET` in `process.env`, which the Config_Accessor no longer reads after its snapshot. Its four tests keep their intent through the new mechanism: `createAdminToken('operator', 'hash')` throws a ConfigurationError naming `APP_SECRET` under `withTestConfig({}, fn, { mode })` and with `APP_SECRET: 'short'`, for the modes Production_Server and Production_Build (BC2); with `TEST_APP_SECRET` in simulated Production_Server it returns a token that starts with `operator.`; `secureSessionCookies()` is true in simulated Production_Server whatever `NODE_ENV`, `VERCEL`, and `VERCEL_ENV` hold, and false in Test and Development (BC12); and `next.config.js`, called with `PHASE_PRODUCTION_SERVER` and no `APP_SECRET`, returns its configuration with `experimental.instrumentationHook` set, because the Startup_Guard now stops such a server (BC15, C3).

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/security/__tests__/signing-reference.test.ts` | security | R5.4: every kind (file links at 900, 7,200, and 2,592,000 s), for a fixed valid `APP_SECRET`, subject IDs, hash, and creation times, equals literals recorded from the Baseline_Commit module before C4 changes it. The test sets `process.env.APP_SECRET` (restored afterwards) for the old module and the same value through `withTestConfig` for the new one, so one file spans the change |
| `src/lib/security/__tests__/signing-properties.test.ts` | security | Property_Tests over the R5.5 ranges, all six kinds: round trip (R5.5); one-character edits, a leading zero in a token `exp`, swapped kinds, another key, truncation, and random strings up to 4,096 characters rejected without an exception, while a file-link `exp` with leading zeros still verifies (R5.6); rejection from the Expiry_Time on, acceptance 1 ms before (R5.7); subject and hash binding (R5.8). Examples: R5.1 (scopes with two `APP_SECRET` values never cross-verify); R5.2 in simulated Production_Server and Production_Build for `APP_SECRET` unset, 31 or 4,097 characters, non-ASCII, or padded; R5.3 (in Development and Test, a second instance loaded with a query string verifies the first one's token); R5.9 (no 8 characters of `APP_SECRET` in any error, secrets built from error text included) |
| `src/lib/security/__tests__/signing-exports.test.ts` | security | R5.10: calls every function of the module namespace (the six lifetime constants are not functions) except the allow-list `portalTokenSubject`, `staffTokenSubject`, `adminTokenSubject`, `supportTokenClaims`, with six `undefined` and six `'p-1'` arguments, awaited, in `withTestConfig({}, fn, { mode: 'Production_Server' })` and `'Production_Build'`; a call that does not throw a ConfigurationError for `APP_SECRET` fails, naming the function. Later exports are called automatically; allow-listed names must exist and not raise; all twelve of today's create and verify functions must be called |

### C5. Request_ID_Service (Requirement 6)

**Responsibility.** Give every API request one Request_ID, the inbound `x-request-id` when well formed and a new UUID v4 otherwise, kept with the per-request facts of C6, C8, and C9 in a context that `withApiRoute` (C7) opens.

**Files.** `src/lib/http/request-context.ts` (new), importing only `node:async_hooks` and `node:crypto`, so the Test_Runner and webpack load it without the harness.

**Interface.**

```ts
export const REQUEST_ID_HEADER = 'x-request-id';
export const REQUEST_ID_FORMAT = /^[A-Za-z0-9._:-]{1,128}$/; // R6.1
export type ErrorFormat = 'json' | 'plain_text'; // plain_text only for GET /api/files/[fileId]
export type UnauthorizedCode = 'session' | 'invalid_credentials'; // the code of every 401 of the route (C6)
export type BodyState = 'unread' | 'read' | 'unreadable'; // set by the body readers (C9)
export interface RequestContext {
  readonly requestId: string; readonly method: string; readonly path: string; // URL pathname: percent-encoded, no query
  readonly errors: ErrorFormat; readonly unauthorizedCode: UnauthorizedCode; bodyState: BodyState;
}
export function requestIdFrom(headers: Headers): string; // never throws
export function newRequestId(): string; // crypto.randomUUID()
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T;
export function currentRequestContext(): RequestContext | undefined;
export function markBody(state: 'read' | 'unreadable'): void; // no-op outside a context
```

The AsyncLocalStorage instance lives on `globalThis[Symbol.for('ecourier.request-context.v1')]`, shared by every bundle and reloaded copy of the module, like the Config_Accessor state (C2).

**Inbound header.** `requestIdFrom` returns `headers.get('x-request-id')` unchanged, letter case kept, when it matches the format (R6.1), else `newRequestId()`: for a missing header (R6.2), and for a value that is empty, longer than 128 characters, or holds a space, `,`, `/`, `"`, or U+0080 to U+00FF (R6.3). `Headers.get()` joins repeated headers with `, ` (verified on Node.js 24.19.0), as Node.js does for repeated request headers of this kind before Next.js builds the `NextRequest`, and the format allows neither a space nor a comma, so two or more headers also get a new ID (R6.3). A rejected value is stored nowhere: the context holds only the generated ID, and neither the envelope nor the log reads request headers (R9.4).

**Uniqueness (R6.4).** `crypto.randomUUID()` draws 122 random bits per ID from the operating system, with no counter, clock, or seed, so concurrent requests and separate processes draw independently. Assumption: R6.4 holds in the probabilistic sense (among 10^12 IDs, a repeat has a chance below 10^-13) and covers generated IDs only, since a client may resend a well-formed one (D7). The harness never replaces `node:crypto` functions (C14).

**Behavior per Runtime_Mode.** The same in every mode. During `next build`, static generation gives GET handlers a proxied request whose `headers`, `url`, `nextUrl.searchParams`, and body getters raise Next.js's dynamic-usage error (`proxyNextRequest`, `trackDynamicDataAccessed`). The wrapper's first read of the request is `requestIdFrom(request.headers)`, so the error arises there and the wrapper rethrows it unchanged (C7, R8.6); Next.js marks the route dynamic, and no build-time Request_ID is served. The ten GET handlers on paths without dynamic segments in the working tree already read cookies or the query, so none turns from static to dynamic.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R6.1 to R6.3 | `requestIdFrom`, as above |
| R6.4 | Random UUIDs from `node:crypto`, never seeded by the harness |
| R6.5, R6.6 | The wrapper sets the header on every outcome; header and `request_id` both come from `context.requestId` (C6, C7) |
| R6.7 | The wrapper opens the context on every call, a direct call with a constructed `NextRequest` included; no middleware is involved |
| R6.8 | The wrapper passes `context.requestId` to `writeErrorLogEntry`; `log.ts` alone writes Server_Log entries during requests (C8) |
| R6.9 | AsyncLocalStorage keeps each request's context on its own promise chain across Repository calls and other waits |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/http/__tests__/request-context.test.ts` | unit | Property_Tests: 1 to 128 allowed characters in mixed case return unchanged (R6.1); empty values, 129 to 4,096 characters, one disallowed character at a random position, and 2 to 5 appended headers give a new ID (R6.3). IDs match `^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$` (R6.2); 100,000 IDs here and 10,000 from each of two child processes are distinct (R6.4); interleaved contexts that await each other keep their own IDs (R6.9); `markBody` outside a context changes nothing |
| `src/lib/http/__tests__/route-wrapper.test.ts` (C7) | security | R6.3 end to end (a rejected value in no response header, body, or captured log line); R6.5 to R6.9 through wrapped test handlers |

### C6. Error envelope and Error_Code_Catalog (Requirements 7 and 10)

**Responsibility.** Keep one registry of error codes, and give every 400 to 599 response of a JSON_API_Route handler a flat Error_Envelope (D3) that keeps its status, `error`, and `field`.

**Files.** `src/lib/http/error-codes.ts` and `src/lib/http/envelope.ts` (new), the coded helpers of `src/lib/http/json.ts`, and the README section "API error codes" (`renderErrorCodeTable()`).

**Error_Code_Catalog (R7.4, R7.5).** The 20 codes of R7.4 come first: the 15 of this feature, then the five that `888d1e5` needs (four that its code already sends and `unavailable` for its 503 answers). Later specs add entries with an `owner` in a marked section of the same file, never at run time.

| Code | Status | Meaning (README) |
|---|---|---|
| `invalid_request` | 400 | The body is empty, not JSON, not a JSON object, or not multipart form data |
| `validation_failed` | 400 | An input is missing or breaks a rule; `field` names it |
| `invalid_credentials` | 401 | Sign-in failed |
| `session` | 401 | No valid session; sign in again |
| `forbidden_origin` | 403 | The request did not come from a page of this site |
| `password_change_required` | 403 | Change the one-time password first |
| `forbidden` | 403 | The session lacks the right for this action |
| `not_found` | 404 | The record does not exist |
| `conflict` | 409 | The request conflicts with the record's current state |
| `duplicate` | 409 | An application with this national ID or phone number exists at this company |
| `payload_too_large` | 413 | The body or a file is larger than the limit |
| `unsupported_media_type` | 415 | A file is empty, unreadable, or not JPEG, PNG, WebP, or PDF |
| `rate_limited` | 429 | Too many failed attempts; wait and try again |
| `internal_error` | 500 | Unexpected server error; the log has the details under the request ID |
| `storage_full` | 507 | Document storage is full; try again later |
| `support_read_only` | 403 | A platform support session can read but not change data |
| `tenant_inactive` | 403 | The company's account is suspended or its subscription ended |
| `plan_limit` | 403 | The company's plan lacks this feature or reached this limit; `key` names it |
| `stale_revision` | 409 | The website draft changed in another screen; reload it before saving |
| `unavailable` | 503 | A service that eCourier needs, such as the database or file storage, cannot serve the request now |

Declared extras (D13): `plan_limit` declares `key` (from `planLimitResponse`), `validation_failed` declares `errors` (the website editor's map of input paths to messages, from `siteRefused`), and `unavailable` declares `status` and `database` (the body of `GET /api/health`). Added codes may not use 400 or 401, whose codes R7.7 to R7.10 fix, and a new 409 code needs an exception in R7.15, as `stale_revision` has.

**Interface.**

```ts
// error-codes.ts
export interface ErrorCodeEntry { readonly status: number; readonly meaning: string; readonly extras?: readonly string[]; readonly owner?: string }
export const ERROR_CODES: { readonly invalid_request: ErrorCodeEntry; /* … one key per code */ };
export type ErrorCode = keyof typeof ERROR_CODES;
export const CATCH_ALL_CODES = { 403: 'forbidden', 404: 'not_found', 409: 'conflict', 413: 'payload_too_large',
  415: 'unsupported_media_type', 429: 'rate_limited', 500: 'internal_error', 503: 'unavailable', 507: 'storage_full' } as const;
export function isErrorCode(value: unknown): value is ErrorCode; // Object.hasOwn, so 'toString' is no code
export function renderErrorCodeTable(): string;
// envelope.ts (imports next/server, ./error-codes, ./request-context)
export const GENERIC_ERROR_MESSAGE = 'تعذّر على الخادم إكمال الطلب. حاول مرة أخرى.'; // wording for the product owner to confirm
export function errorResponse(status: number, error: string,
  options?: { code?: ErrorCode; field?: string; extras?: Readonly<Record<string, unknown>> }): NextResponse; // no request_id yet
export class InvalidErrorResponse extends Error { readonly reason: 'not_json_object' | 'empty_error' | 'unknown_code'
  | 'code_status_mismatch' | 'no_code_for_status' | 'undeclared_property' } // its message holds no body value
export function codeFor(status: number, bodyCode: unknown, context: Pick<RequestContext, 'bodyState' | 'unauthorizedCode'>): ErrorCode;
export function finalizeErrorResponse(response: Response, context: RequestContext): Promise<{ response: Response; code: ErrorCode; field?: string }>;
export function internalErrorResponse(context: RequestContext): Response; // JSON (R8.1) or plain text (R8.2), by context.errors
// json.ts (D11): forbiddenOrigin(), passwordChangeRequired(), forbidden(message?), and tenantInactive() (the Tenant_Inactive_Message, R7.19) set their codes through errorResponse;
// badRequest(message, extra?: { field?: string }) is narrowed from Record<string, unknown>; the other helpers set no code
```

**Code selection.** `codeFor` takes the first match: (1) a body `code` outside the catalog, or whose catalog status is not the response status, is an InvalidErrorResponse (R7.6); (2) a 400 is `invalid_request` when `bodyState` is `unreadable`, else `validation_failed` (R7.7, R7.8); (3) a 401 is the route's `unauthorizedCode` (R7.9, R7.10); (4) a body `code` is kept, such as `forbidden_origin`, `password_change_required`, `duplicate`, `support_read_only`, `tenant_inactive`, `plan_limit`, `stale_revision`, or a later spec's code (R7.11, R7.12, R7.16, R7.19, R7.20, R10.4); (5) otherwise `CATCH_ALL_CODES[status]` applies (R7.15, R7.17, R7.21), and a status without one, such as 502, is an InvalidErrorResponse. Rules 2 and 3 come first because R7.7 to R7.10 cover every 400 and 401. The Session_Guards and every same-origin refusal use `forbiddenOrigin()` (`طلب غير مسموح`), `passwordChangeRequired()` (`غيّر كلمة المرور المؤقتة أولًا`), and `forbidden()`, the only holders of those two messages; C10 moves both `session.ts` modules and the routes to them.

**Finalization.** `finalizeErrorResponse` handles every 400 to 599 response of a JSON_API_Route handler, however it was built (a helper, by hand, or `refused()` of `src/lib/platform/http.ts`). It parses the body inside `try` (a non-object is `not_json_object`), requires a non-empty string `error`, keeps `field` only as a non-empty string (R7.3, R10.2), sets `code` by `codeFor`, keeps each declared extra as sent when it is a JSON value (a string, number, or boolean, or, for `errors`, an object whose values are strings), treats any other value of a declared extra as `undeclared_property`, and adds `request_id`. Status, status text, and headers stay, minus `content-type` and `content-length`; every `Set-Cookie` value survives the copy (verified).

**InvalidErrorResponse.** At run time the wrapper answers it like an Unexpected_Error (C7). A Test process also records `{ requestId, method, path, status, reason }` on `globalThis[Symbol.for('ecourier.invalid-error-responses.v1')]`, and the request helper of C14 fails the Route_Test that sent the request, so an unknown code fails the Test_Suite although the response is a valid 500 (R7.18).

**Extra properties (D13).** R7.2 allows `error`, `code`, `request_id`, `field`, and the extras that the catalog declares for the code, and R10.4 keeps the other top-level properties of a Baseline_Response. Rule: a further property stays only when the catalog entry of the envelope's code declares it in `extras`; an undeclared one is an InvalidErrorResponse. At `888d1e5`, three codes declare extras, as listed under the catalog. Dropping them would shrink the envelope but break the website editor, which reads `errors`.

**Non-JSON error answers at `888d1e5`.** Finalization reports them as `not_json_object`, so C10 converts each: `GET /api/vendors/[id]/logo` and `GET /api/site/media/[id]` answer a plain-text 404 (`Not found.` and `Not found`), which become `notFound()` envelopes with the same text; `POST` and `DELETE /api/vendors/[id]/logo` answer an empty 404 for another Vendor's ID, which becomes `notFound('الشركة غير موجودة')`, the message of an unknown company elsewhere. `GET /api/health` answers 503 without `error`, which becomes the `unavailable` envelope of BC16. The 503 of a full logo storage (`src/lib/branding/logo.ts`) keeps its text and gets `unavailable` through the catch-all.

**Behavior per Runtime_Mode.** The same in every mode, with no exception detail in any envelope (R8.3); only Test processes record InvalidErrorResponses.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R7.1 to R7.3, R10.2, R10.3 | Every handler is wrapped (C7) and every 400 to 599 JSON_API_Route response finalized; `NextResponse.json` sets `application/json`; the 400s of C9 and the 500 have no `field` |
| R7.4 to R7.10, R10.6 | The catalog and rules 1 to 3; `bodyState` from C9; only the Sign_In_Handlers set `invalid_credentials`; C10 pins every other 401 as a missing-session refusal |
| R7.11 to R7.13, R7.15 to R7.17, R10.7 | Rules 4 and 5 and the coded 403 helpers; only `POST /api/applicants` sets `duplicate`; `plain_text` responses are not finalized |
| R7.14, R7.18 | The README check; the InvalidErrorResponse record |
| R10.1, R10.4, R10.5, R10.8, R10.9 | Status, `error`, `session`, and `duplicate` kept; success bodies not read. No Existing_UI_Consumer changes: they compare `code` only with `session`, `duplicate`, and `stale_revision`, the website editor reads `errors`, which `validation_failed` keeps, and `staffErrorMessage` and `adminErrorMessage` act on the 401 alone |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/http/__tests__/error-codes.test.ts` | unit | R7.4, R7.5: the 20 codes first; added entries have an owner, a meaning, and a status from 400 to 599 other than 400 and 401, and 409 only for a code that R7.15 names; the extras of D13 and no others; each catch-all has its status; `isErrorCode('toString')` is false |
| `src/lib/http/__tests__/envelope.test.ts` | security | `codeFor` over every status, body state, route option, and body code. Property_Tests over Baseline-shaped bodies (random `error`, `field`, `code`, extras, `Set-Cookie` headers): status, `error`, `field` or its absence, and headers kept, only envelope keys and declared extras, or the expected reason (R7.1 to R7.3, R7.6 to R7.10, R7.15, R7.17, R10.1 to R10.4). `GENERIC_ERROR_MESSAGE` has Arabic and no Latin letters |
| `src/test/static/error-code-usage.test.ts` | unit | The two 403 messages occur only in `json.ts`, the string `duplicate` only in `error-codes.ts` and `src/app/api/applicants/route.ts`; failures name file and line (R7.11, R7.12, R7.16, R10.7) |
| `src/test/static/readme.test.ts` | unit | R7.14: the README section equals `renderErrorCodeTable()` |
| `src/test/static/ui-consumers.test.ts` | unit | R10.8: each Existing_UI_Consumer file, CRLF read as LF, keeps the SHA-256 recorded at the Baseline_Commit; a feature that edits one updates it |
| Route_Tests (C15) | integration | Pinned_Route_Handlers: R7.7 to R7.12, R7.15 to R7.17, R10.1, R10.2, R10.4 to R10.6, R10.9. Route_Inventory: 403s to cross-site variants of non-GET Bare_Requests carry `forbidden_origin`, Bare_Requests never do, and a pending one-time password gets `password_change_required` from every Session_Guarded_Handler except `POST /api/staff/password` and `POST /api/admin/password` |

### C7. Route wrapper and Unexpected_Error handling (Requirement 8)

**Responsibility.** Wrap every Route_Handler: open the request context, call the handler, finalize its error responses (C6), answer Unexpected_Errors and InvalidErrorResponses with a safe 500, set one `x-request-id`, and write one Error_Log_Entry per 400 to 599 response.

**Files.** `src/lib/http/route.ts` (new; imports `./request-context`, `./envelope`, `./log`, and `runtimeMode` and `isTestProcess` from the Config_Accessor), every Route_File (C10), `src/test/harness/route-inventory.ts` (C14), and `src/test/static/route-files.test.ts`.

**Interface.**

```ts
export interface RouteContext<P> { readonly params: P }
export type ApiHandler<P> = (request: NextRequest, context: RouteContext<P>) => Response | Promise<Response>;
export interface ApiRouteOptions { readonly errors?: ErrorFormat; readonly unauthorizedCode?: UnauthorizedCode } // defaults 'json', 'session'
export function withApiRoute<P = Record<string, string>>(handler: ApiHandler<P>, options?: ApiRouteOptions):
  (request: NextRequest, context?: RouteContext<P>) => Promise<Response>;
```

The four Sign_In_Handlers (`POST /api/portal/login`, `POST /api/track`, `POST /api/staff/login`, `POST /api/admin/login`) pass `{ unauthorizedCode: 'invalid_credentials' }`, and `GET /api/files/[fileId]` passes `{ errors: 'plain_text' }`. The route type check of Next.js 14.2.5 (`.next/types`) accepts `export const PATCH = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => { … })`: first parameter `NextRequest`, second unchecked (`PageParams = any`), result `Promise<Response>`. A direct call without a context gets `{ params: {} }`, and loading a Route_File reads no configuration, because `withApiRoute` only builds a closure.

**Implementation sketch.**

```ts
type Outcome = { readonly response: Response } | { readonly thrown: unknown };
export function withApiRoute<P = Record<string, string>>(handler: ApiHandler<P>, options: ApiRouteOptions = {}) {
  const errors = options.errors ?? 'json', unauthorizedCode = options.unauthorizedCode ?? 'session';
  return async (request: NextRequest, context?: RouteContext<P>): Promise<Response> => {
    let ctx: RequestContext;
    try { // requestIdFrom is the first read of the request (C5)
      ctx = { requestId: requestIdFrom(request.headers), method: request.method,
        path: new URL(request.url).pathname, errors, unauthorizedCode, bodyState: 'unread' };
    } catch (value) {
      if (runtimeMode() === 'Production_Build') throw value; // the dynamic-usage error of next build
      return settle(fallbackContext(request, errors, unauthorizedCode), { thrown: value });
    }
    return runWithRequestContext(ctx, async () => {
      let outcome: Outcome;
      try {
        const result: unknown = await handler(request, context ?? ({ params: {} } as RouteContext<P>));
        if (!(result instanceof Response) || result.type === 'error') throw new TypeError('The route handler did not return a Response.');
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
  let code: ErrorCode | undefined = thrown ? 'internal_error' : undefined, field: string | undefined;
  if (!thrown && ctx.errors === 'json' && response.status >= 400) {
    try {
      ({ response, code, field } = await finalizeErrorResponse(response, ctx));
    } catch (value) {
      if (runtimeMode() === 'Production_Build') throw value;
      if (value instanceof InvalidErrorResponse && isTestProcess()) recordInvalidErrorResponse(ctx, response.status, value);
      thrown = { value }; response = internalErrorResponse(ctx); code = 'internal_error';
    }
  }
  response = withRequestIdHeader(response, ctx.requestId);
  if (response.status >= 400) {
    try { writeErrorLogEntry({ requestId: ctx.requestId, method: ctx.method, path: ctx.path, status: response.status, code, field, thrown }); }
    catch { /* R9.6: the response never depends on logging */ }
  }
  return response;
}
```

`await handler(…)` inside `try` catches synchronous throws and rejections alike. `fallbackContext` gives a new Request_ID and whatever method and path can still be read. `withRequestIdHeader` sets the header with `headers.set`, replacing a handler's own, and copies a response with immutable headers, such as `Response.redirect` (verified).

**Outcomes.** A response from 200 to 399 only gains the header; its body is not read (R10.5). A 400 to 599 response becomes the envelope of C6, or stays as it is on `GET /api/files/[fileId]` (R7.13). A thrown value, a rejection, a non-`Response` result, or an InvalidErrorResponse gets a 500 with the Generic_Error_Message: the envelope with `internal_error` and `request_id` (R8.1), or on the files route the whole `text/plain; charset=utf-8` body (R8.2). Both carry only `content-type`, `cache-control: no-store`, `x-content-type-options: nosniff`, and `x-request-id` (R8.3).

**Behavior per Runtime_Mode.** Development, Test, and Production_Server behave as above; since nothing escapes a handler, the Error_Log_Entry replaces Next.js's own error log. Production_Build rethrows without logging (R8.6).

**Next.js 14.2.5 facts** (read in the source, not run): the app-route module requires `res instanceof Response` (`app-route/module.js`, lines 195 to 199); `hasNonStaticMethods` (lines 276 to 278) omits PUT, so `next build` calls `GET /api/payroll/payslips`, which turns dynamic on reading `nextUrl.searchParams`; an escaped error gets an empty 500 (`base-server.js`, lines 1286 to 1414), the baseline of BC4.

**Route_File scan and Route_Inventory.** `route-inventory.ts` parses each Route_File with `ts.createSourceFile` from the installed `typescript` 5.5.4 and records the file, line, method, URL path, and options of each export named GET, HEAD, POST, PUT, PATCH, DELETE, or OPTIONS. `route-files.test.ts` fails, naming file and line, when such an export is not `export const <METHOD> = withApiRoute(<handler>[, <options>])` with `withApiRoute` imported from `@/lib/http/route` (function declarations, `export { handler as POST }`, `export *`, and destructurings fail); when `<options>` is not an object literal of string literals; when `unauthorizedCode: 'invalid_credentials'` is not on exactly the four Sign_In_Handlers, or `errors: 'plain_text'` not on exactly `GET /api/files/[fileId]`; and when no Route_File is found. C14 and C15 iterate the same records, so a Route_File that another spec adds is wrapped and tested, or CI fails.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R6.5 to R6.7, R6.9 | The header on every outcome comes from `ctx.requestId`, which `request_id` shares; the context comes from the received request, without middleware; the handler runs inside `runWithRequestContext`; the scan keeps every Route_Handler wrapped |
| R8.1 to R8.3 | `internalErrorResponse` by `ctx.errors`: constants plus the Request_ID in every Runtime_Mode |
| R8.4, R8.5, R9.2 | One `writeErrorLogEntry` call per 400 to 599 response, with `thrown`, `code`, and `field` (C8) |
| R8.6, R9.6 | The Production_Build rethrows come before any log call; logging runs last, inside `try` |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/http/__tests__/route-wrapper.test.ts` | security | Direct calls with constructed `NextRequest`s (R6.7): one `x-request-id` on JSON, CSV, binary, redirect, envelope, and 500 responses (R6.5, R6.6); constant 500 body and headers for every kind of thrown value (an `Error` whose message holds a file path and a Secret_Variable value, a ConfigurationError, primitives, `null`, objects, synchronous and asynchronous throws, non-`Response` results) in simulated Development, Test, and Production_Server (R8.1 to R8.3); in simulated Production_Build the same value rethrown and nothing logged, a throwing `headers` getter included (R8.6); an InvalidErrorResponse recorded; one log line per 400 to 599 response (R9.2); throwing sinks and getters change nothing (R9.6); 20 concurrent requests released in random order log their own Request_IDs (R6.8, R6.9) |
| `src/test/static/route-files.test.ts` | unit | The scan, with a fixture for each rejected form (R6.5, R7.10, R7.13, R8.1) |
| Route_Tests (C15) | integration | The header on every real response; R7.13 and R8.2 on `GET /api/files/[fileId]` |

### C8. Server logging and redaction (Requirement 9)

**Responsibility.** Build and write the one-line JSON Error_Log_Entry with the Request_ID and no request data, with secrets, signatures, and national-ID-like digit runs redacted.

**Files.** `src/lib/http/log.ts` (new). It imports `node:async_hooks`, `node:util` (`types.isNativeError`), the `ErrorCode` type, `secretSubstringMask` from `@/lib/config/redact`, and `secretValues` and `isTestProcess` from `@/lib/config/accessor`.

**Interface.**

```ts
export const REDACTION_MARKER = '[REDACTED]';
export const LOGGED_TEXT_LIMIT = 4000; // UTF-16 code units per error name, message, and stack (R8.4)
export interface ErrorLogInput {
  readonly requestId: string; readonly method: string; readonly path: string; readonly status: number; // 400 to 599
  readonly code?: ErrorCode; readonly field?: string;
  readonly thrown?: { readonly value: unknown }; // the box tells a thrown undefined from none
}
export interface ErrorLogEntry { readonly time: string; readonly severity: 'warning' | 'error'; readonly request_id: string;
  readonly method: string; readonly path: string; readonly status: number; readonly code?: ErrorCode; readonly field?: string;
  readonly error_name?: string; readonly error_message?: string; readonly error_stack?: string; readonly thrown_type?: string }
export function buildErrorLogEntry(input: ErrorLogInput, now: Date, secrets: readonly string[]): ErrorLogEntry; // pure, never throws
export function formatLogLine(entry: ErrorLogEntry): string;    // JSON.stringify(entry) and one LF
export function writeErrorLogEntry(input: ErrorLogInput): void; // new Date(), secretValues(), one sink call
export function redactForLog(text: string, secrets: readonly string[], limit?: number): string;
export function withServerLogSink<T>(sink: (line: string) => void, fn: () => T): T; // Test processes only, else throws
```

**Entry format.** Keys appear in this order; absent keys are left out.

| Key | Value | Present |
|---|---|---|
| `time` | `now.toISOString()`, such as `2026-05-03T09:15:02.417Z` (R9.3) | Always |
| `severity` | `warning` for 400 to 499, `error` for 500 to 599 (R8.4, R9.3) | Always |
| `request_id`, `method`, `path`, `status` | The response's `x-request-id`; the method; `new URL(request.url).pathname`, percent-encoded, without the query, redacted; the status as a number (R6.8, R9.2, R9.5) | Always |
| `code`, `field` | The envelope's, or `internal_error` after a thrown value (R8.4, R9.2) | Envelope responses and thrown values; `field` when the envelope has one |
| `error_name`, `error_message`, `error_stack` | `String()` of each property, redacted, first 4,000 code units; `''` when it is missing or its getter throws (R8.4, R8.5) | The thrown value is an `Error` (`instanceof Error` or `util.types.isNativeError`) |
| `thrown_type` | `typeof` the thrown value, `object` for `null` (R8.4) | Any other thrown value |

**Redaction (R8.5, R9.5).** `redactForLog` marks, over the whole text, every code unit inside a substring of 8 or more code units shared with a value of `secretValues()` (`secretSubstringMask` of C2), every match of `/[A-Za-z0-9_-]{43,}/g` (the form of a Signing_Module signature), and every match of `/[0-9\u0660-\u0669\u06F0-\u06F9]{14,}/g` (a national ID's length in ASCII, Arabic-Indic, or Extended Arabic-Indic digits). It then keeps the first `limit` code units (no limit for `path`) and replaces each maximal masked run with one `[REDACTED]`, keeping every other code unit. Because the mask comes before the cut, a run that crosses code unit 4,000 leaves no unmasked prefix. One pass suffices, since the marker's brackets end letter runs and it has no digits. `secretValues()` returns the set Secret_Variable values, whatever their format, or those of the `withTestConfig` scope, and never throws.

**Writing.** One sink call per entry keeps concurrent entries from interleaving within a line (R9.1). The default sink writes both severities to standard error, which R8.4 names, so one stream keeps the order. `withServerLogSink` keeps its sink in an AsyncLocalStorage on `globalThis[Symbol.for('ecourier.log-sink.v1')]`, so concurrent tests capture only their own lines. Apart from `log.ts` and `startup-guard.ts`, which writes before the server serves, no module under `src/lib` or `src/app/api` writes to the console or the process streams (R6.8); today only the client component `src/app/error.tsx` calls `console.error` (verified).

**Behavior per Runtime_Mode.** Development and Production_Server use the wall clock and the secrets of the process snapshot; Production_Build writes no entry in practice (C7). Test uses the fixed clock of C14, the secrets of the `withTestConfig` scope, and standard error or the test sink.

**Open question (closing section).** R9.5 matches the text as logged. The path is percent-encoded, so 14 Arabic-Indic digits arrive as `%D9%A1…` and a space in a secret as `%20`, and neither is matched; matching encoded forms would also replace characters that R9.5 keeps, so this design follows R9.5 as written. A client's well-formed `x-request-id` is logged as sent (R6.1), because R9.5 does not cover `request_id`.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R6.8 | `request_id` from the context that set the header; `log.ts` is the only writer |
| R8.4, R8.5, R9.5 | The entry format above and the three mask rules on `path` and the error texts |
| R9.1 | `JSON.stringify` escapes LF, CR, and other control characters, so the only line feed is the last; one sink call per entry |
| R9.2 to R9.4 | One call per 400 to 599 response (C7); `time` at write time; `ErrorLogInput` holds nothing from the request body, query string, cookies, headers, client IP, or response body |
| R9.6 | The builder never throws; C7 writes inside `try` after the response is final |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/http/__tests__/log.test.ts` | security | R9.1: Property_Test with LF, CR, U+2028, and lone surrogates in messages and stacks: one line ending in LF that parses back to the redacted values. R9.3, R9.4: fixed-clock `time`, severity at 400, 499, 500, and 599, exact key sets. R8.4: 3,999 to 4,001 code units; `thrown_type` per type. R8.5, R9.5: Property_Tests against a slow reference implementation, with planted secrets of 7 to 64 characters (overlapping, or built from marker or message text), base64url runs of 42 and 43, and mixed-digit runs of 13 and 14; unmasked code units stay, and runs across code unit 4,000 are replaced |
| `src/test/static/log-writers.test.ts` | security | R6.8: the `.ts` and `.tsx` files under `src/lib` and `src/app/api`, except Test_Suite files, `log.ts`, and `startup-guard.ts`, with comments and strings blanked (the scanner of `env-access.test.ts`); each `console`, `process.stdout`, `process.stderr`, or `node:console` use is reported as `file:line` |
| `src/lib/http/__tests__/route-wrapper.test.ts` (C7) | security | R6.8, R6.9, R9.2, R9.6 through the wrapper |

### C9. Body readers and malformed bodies (Requirement 11)

**Responsibility.** Read JSON and multipart bodies without throwing, record the body state that selects `invalid_request` or `validation_failed` (C6), give C10 the helpers that turn today's crashes and wrong successes into 400s, and make the upload modules loadable by the Test_Runner.

**Files.** `src/lib/http/json.ts` (the readers and `invalidBody()`, beside the coded helpers of C6); `src/lib/http/request-guards.ts` (`readMultipartForm` and `UnreadableBody`; `isSameOriginRequest`, `readLimitedBody`, `BodyTooLarge`, and `clientIp` stay as R18.10, R18.11, and R18.14 pin them); `src/lib/uploads/process.ts` (`UploadRejected`). Both `src/lib/http/` files import `markBody` from `./request-context` (C5).

**Interface.**

```ts
// json.ts
export type JsonObject = Record<string, unknown>;
export function isJsonObject(value: unknown): value is JsonObject;          // a non-null object that is not an array
export function readJson(req: Request): Promise<unknown | null>;             // today's results, plus the body state
export function readJsonObject(req: Request): Promise<JsonObject | null>;    // null for every Unreadable_Body
export function stringProperty(record: JsonObject | null, key: string): string | undefined; // own string property only
export function invalidBody(): NextResponse;                                 // 400 'طلب غير صالح', no field, sets no code
// request-guards.ts
export class UnreadableBody extends Error { name = 'UnreadableBody'; }
export function readMultipartForm(request: Request, limit: number): Promise<FormData>; // throws UnreadableBody or BodyTooLarge
```

The JSON readers catch every rejection of `req.json()` and never throw. Neither checks `content-type`, which the JSON routes ignore today. `invalidBody()` gets `invalid_request` from the recorded state (C6 rule 2), so a handler returns it only right after a reader reported an Unreadable_Body.

**JSON readers.**

| Body | `readJson` | `readJsonObject` | State |
|---|---|---|---|
| None, empty, only whitespace, not JSON, or a failing stream | `null` | `null` | `unreadable` |
| JSON `null` | `null` | `null` | `unreadable` |
| JSON array, string, number, or boolean | The value | `null` | `unreadable` |
| JSON object | The object | The object | `read` |

A route that keeps `readJson` keeps its Baseline_Response for every body; its 400s get `invalid_request` for an Unreadable_Body (R7.7) and `validation_failed` otherwise (R7.8).

**Multipart reader.** The media type is checked first, then the size; the body is parsed only after both size checks pass.

| Request | Result | State |
|---|---|---|
| `content-type` missing or not starting with `multipart/form-data` (letter case ignored), at any body size | `UnreadableBody`, before any byte is read | `unreadable` |
| `Content-Length` above the limit, or a stream that passes it | `BodyTooLarge` from `readLimitedBody`, without waiting for the stream to end (R18.11) | `unread` |
| A stream error, or a body within the limit that does not parse, such as one without `boundary` | `UnreadableBody` | `unreadable` |
| A valid form | The `FormData` | `read` |

Each Multipart_Handler keeps its `try` around the call: `BodyTooLarge` gives its 413 (`payload_too_large`), and any other error `invalidBody()`, so rows 1 and 3 get 400 `طلب غير صالح` with `invalid_request` and no `field` (R11.4).

**Reading rules (C10 applies them).**

1. A Route_File reads a body only through these readers, at most once per request, so the state is always recorded (R7.7, R11.8). Today only `src/app/api/track/route.ts` calls `req.json()` itself (verified).
2. A handler reads where it reads today: after the checks that come first, such as the origin check, the Session_Guard, and the record lookups behind a 404, which keep their answers (R10.1), and before its first check that can answer 400.
3. A Pinned JSON_Body_Handler that answers some Unreadable_Body with a 2xx or a crash today starts with `readJsonObject` and answers `null` with `invalidBody()`: `PATCH /api/applicants/[id]/supervisor` (today 200, supervisor cleared) and `POST /api/track` (today 500 for JSON `null`) (R11.5, BC5). `PATCH /api/applicants/[id]/work` replaces its check `typeof body !== 'object' || body === null`, which lets arrays through, with `!isJsonObject(body)`. The others keep `readJson` and their 4xx answers (R11.1, R11.2).
4. A Pinned JSON_Body_Handler guards each property read of an object body with a check that accepts every JSON type, such as `typeof` before a string method or a reader of `src/lib/payroll/rules.ts` (R11.3). `POST /api/track` reads `code` and `phone` with `stringProperty`, so a value of another type, a 500 today unless it is `null`, reads as absent and gets the 400 of a missing value (R11.6).
5. A Pinned_Route_Handler answers the requests of R11.1, R11.2, R11.4, and R11.6 before any Repository write, Failure_Limiter record or reset, or file store or delete; the readers have no side effects (R11.7).

R11.1 to R11.7 apply to the Pinned_Route_Handlers only (D12); the Generic_Route_Handlers follow rules 1 and 2 and keep their answers.

**UploadRejected (R15.1).** Node.js type stripping rejects the parameter property `constructor(readonly code: UploadErrorCode)`, the only one under `src/` (verified). The Test_Runner therefore cannot load `process.ts` or the Route_Files that import it directly or through `src/lib/documents-server.ts` or `src/lib/branding/logo.ts`: four at `96f1fa1` (`applicants`, `applicants/[id]/documents`, `track`, `track/documents`) and the working-tree `admin/tenants/[id]/logo`. The rewrite uses a plain class field:

```ts
export class UploadRejected extends Error {
  readonly code: UploadErrorCode;
  constructor(code: UploadErrorCode) {
    super(`upload rejected: ${code}`);
    this.code = code;
  }
}
```

Verified on Node.js 24.19.0: the old form fails with a syntax error at `readonly code` and the new one loads, with the same `name` (`Error`, inherited), `message` (`upload rejected: <code>`), and `code` (an own enumerable property; `Object.keys` gives `['code']`), and with both `instanceof UploadRejected` and `instanceof Error`. The callers keep mapping `tooLarge` to 413 and the other codes to 415.

**Behavior per Runtime_Mode.** The same in every mode.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R7.7, R7.8 | Every reader calls `markBody` (C5); `codeFor` reads the state (C6) |
| R11.1 to R11.3, R11.5 to R11.7 | Reading rules 3 to 5; a crash that remains becomes the 500 envelope (C7), which the Property_Tests of R22.5 report |
| R11.4 | The multipart order, `UnreadableBody`, and `invalidBody()` in each route's `catch` |
| R11.8, R15.1 (upload modules) | Reading rule 1 and `body-reads.test.ts`; the `UploadRejected` rewrite |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/lib/http/__tests__/body-readers.test.ts` | security | Each row of both reader tables inside a request context (result, thrown class, recorded state), with `MULTIPART/FORM-DATA` with and without `boundary`, a `text/plain` body above the limit (`UnreadableBody`, not `BodyTooLarge`), and a streamed body without `Content-Length` past the limit; `stringProperty` ignores inherited `constructor` and `toString`; the same results outside a context |
| `src/lib/uploads/__tests__/process.test.ts` | unit | `UploadRejected` for each `UploadErrorCode`: `name`, `message`, `code`, `Object.keys`, both `instanceof` checks |
| `src/test/static/body-reads.test.ts` | unit | R11.8: parses every Route_File that `route-inventory.ts` finds with `ts.createSourceFile` and reports `file:line` for a call of `json`, `formData`, `text`, `arrayBuffer`, or `blob`, by property or string-literal element access, on any receiver other than the identifiers `NextResponse` and `Response` (aliases and `req.clone()` included); a destructuring that takes one of these names; and a Route_Handler with more than one reader call. Fixtures cover each form and the allowed `NextResponse.json(…)` and `readJson(req)`. Only Route_Files are scanned; helpers outside them, such as `src/lib/platform/http.ts`, are not Route_Files |
| Route_Tests (C15) | integration | R11.1 to R11.3 through the Property_Tests of R22.5 and R22.6; R11.4 to R11.7 by example on the Pinned_Route_Handlers (C10) |

### C10. Route migration and session guards (Requirements 7, 10, 11, 23, and 24)

**Responsibility.** Move every Route_File onto `withApiRoute` (C7), the coded helpers (C6), and the readers (C9), keeping each check, answer, and success response apart from BC1 to BC18; code the Session_Guard, tenant, and plan refusals; and set the Secure flag of every Session_Cookie by Runtime_Mode.

**Files.** Every Route_File (77 at `888d1e5`); `src/lib/staff/session.ts`, `src/lib/platform/session.ts`, `src/lib/platform/support.ts`, `src/lib/security/runtime.ts`, `src/lib/platform/entitlements-server.ts`, and `src/lib/site/http.ts`; `src/test/static/secure-flags.test.ts` (new). Library outcomes `{ ok: false, status, error, field? }`, such as those of `uploadApplicantDocument`, and `refused()` of `src/lib/platform/http.ts` stay unchanged; finalization codes them (C6).

**Migration rules for every Route_File**, pinned or generic:

1. **Wrap.** `export async function <METHOD>(req, { params })` becomes `export const <METHOD> = withApiRoute(async (req, { params }: RouteContext<{ id: string }>) => { … }, options?)`, with `withApiRoute` and `RouteContext` from `@/lib/http/route`. Only the four Sign_In_Handlers pass `{ unauthorizedCode: 'invalid_credentials' }`, and only `GET /api/files/[fileId]` passes `{ errors: 'plain_text' }` (C7). The request parameter keeps its name; other exports, such as `export const dynamic = 'force-dynamic'`, stay.
2. **Keep every check.** Each check keeps its place in the order, its status, its `error` text (English texts included), and its `field` or the absence of one; success responses keep status, headers, body, and cookies (R10.1, R10.2, R10.5). Beyond what C6 to C8 add to every response and the Secure flag of BC12, only the BC5 changes differ; the table below lists them.
3. **Use the coded helpers where they exist.** A hand-built error response moves to the `json.ts` helper with the same status, `error`, and `field`: `forbiddenOrigin()` for every same-origin refusal (R7.12), `invalidBody()` after an Unreadable_Body, else `badRequest`, `fieldError`, `unauthorized`, `forbidden`, `notFound`, or `conflict`. The rest stay as built for finalization: 413, 415, 429, and 507 responses, the duplicate 409 of `POST /api/applicants` with its `code`, library outcomes, and `refused()`. Finalization rebuilds every error body, so only the same-origin refusal changes by moving (to `forbidden_origin`), and only `json.ts` may hold its message.
4. **Read bodies** only through the readers of C9, by its reading rules.
5. **Keep module scope inert.** Nothing at module top level reads configuration or holds a response: finalization reads each response body, which can be read once, and a `withTestConfig` scope (C2) must reach every configuration read. Module-level Failure_Limiters and constants stay.
6. **Build no 500.** The wrapper answers every Unexpected_Error (C7). Existing rethrows stay, such as the rethrow after `POST /api/applicants` deletes the files it stored.

**Before and after** (`POST /api/track/documents`, abridged; each `was:` comment shows the line before the migration):

```ts
export const POST = withApiRoute(async (req) => {          // was: export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) return forbiddenOrigin();  // was: NextResponse.json({ error: 'طلب غير مسموح' }, { status: 403 })
  // … readMultipartForm in try; catch: the same hand-built 413 (payload_too_large), else invalidBody() (invalid_request),
  //   was: NextResponse.json({ error: 'طلب غير صالح' }, { status: 400 })
  if (!applicant) return unauthorized('انتهت جلستك. سجّل الدخول مرة أخرى.'); // session by C6 rule 3; was: hand-built with code: 'session'
  // … unchanged
});                                                         // was: }
```

**Session modules.**

- `requireStaff` and `requireAdmin` answer the same-origin refusal with `forbiddenOrigin()` and a pending one-time password with `passwordChangeRequired()` (C6). `unauthorized()` (401 `سجّل الدخول أولًا`, `session` by C6 rule 3) and `forbidden()` (403 `ليس لديك صلاحية لهذا الإجراء`) stay, as do the check order, `allowPendingPassword` (passed only by `POST /api/staff/password` and `POST /api/admin/password`), and the 404s of `requireStaffApplicant` and `requireAdminTenant` (R7.9, R7.12, R7.16, R7.17, R10.9, R23.2 to R23.5). No Sign_In_Handler calls a Session_Guard (verified), so every guard 401 is `session`. The working-tree `support_read_only` refusal keeps its hand-built body; C6 rule 4 keeps its `code` through the catalog entry of `platform-admin-panel`.
- All Session_Cookie writes are nine `res.cookies.set` calls in the four files (verified): `setPortalCookie`, `clearPortalCookie`, `setStaffCookie`, `clearStaffCookie`, `setAdminCookie`, `clearAdminCookies` (which also clears `ecourier_support`), and `setSupportCookie` and `clearSupportCookie`. Since `4cacbb4`, each sets `secure: secureSessionCookies()`; this feature changes that function in `src/lib/security/runtime.ts` to `runtimeMode() === 'Production_Server'`, read at each write (R20.2, R23.9, BC12); the module-level `cookieBase` objects of `platform/session.ts` and `support.ts` therefore become functions. The other attributes stay, and Development and Test keep the flag off, as today. Route_Tests (C15) check R20.2 and R23.9 in simulated Production_Server.
- Both guard modules import `cache` from `react`, which React 18.3.1 exports only in Next.js's own build; C14 resolves it for the Test_Runner. The Config_Accessor import brings `server-only` into the four files, which is safe because client modules import only types from them, such as `StaffClientInfo` and `AdminClientInfo` (verified; `client-boundary.test.ts`, C2).

**Generic_Route_Handlers.** The same rules migrate them mechanically, without exact pins (D12). Each keeps its checks, answers, library outcomes, and `readJson` with its own checks, such as `asRecord(await readJson(req))` in the admin routes, so its 400 to an Unreadable_Body keeps its text and gets `invalid_request` (R7.7); a crash becomes the 500 envelope (C7). The working-tree catches of C6: `GET /api/vendors/[id]/logo` answers its plain-text 404 `Not found.` with `notFound('Not found.')`, since finalization rejects a body that is not a JSON object; the 503 that `POST /api/admin/tenants/[id]/logo` passes on from `src/lib/branding/logo.ts` has no catalog code, so the wrapper answers it with a 500 until `platform-admin-panel` adds a 503 code or answers 507. Specs that add Route_Files after this feature must use `withApiRoute` and the readers, or `route-files.test.ts` and `body-reads.test.ts` fail.

**Static checks.** Each failure names the file and the line.

| Test_File | Category | The Test_Suite fails when |
|---|---|---|
| `src/test/static/route-files.test.ts` (C7) | unit | A Route_Handler export is not `export const <METHOD> = withApiRoute(…)` with `withApiRoute` from `@/lib/http/route`, or an option is not on exactly the handlers of migration rule 1 |
| `src/test/static/body-reads.test.ts` (C9) | unit | A Route_File reads a body other than through the readers, or a Route_Handler calls them more than once (R11.8) |
| `src/test/static/secure-flags.test.ts` | security | R23.10: a `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, or `.cjs` file under `src/` outside the Test_Suite, parsed with `ts.createSourceFile`, has a `secure` property, shorthand, or assignment whose value mentions `NODE_ENV`, directly or through a `const` of the same file, or a conditional that mentions `NODE_ENV` with a string or template branch containing `secure` in any letter case (a hand-built `Set-Cookie`). Imports are not followed: in a Next.js server, `runtimeMode()` sees `NODE_ENV` only as inlined at build time, which a runtime value cannot change (C2, R3.17). Fixtures: today's six decisions in the four files are reported; `secure: runtimeMode() === 'Production_Server'` is not |
| `src/test/static/error-code-usage.test.ts` (C6) | unit | `طلب غير مسموح` or `غيّر كلمة المرور المؤقتة أولًا` occurs outside `json.ts`, or the string `duplicate` outside `error-codes.ts` and `src/app/api/applicants/route.ts` (R7.11, R7.12, R7.16, R10.7) |

The table of the Pinned_Route_Handlers follows under `#### Pinned_Route_Handlers`.

#### Pinned_Route_Handlers

One row per Pinned_Route_Handler (24 at `888d1e5`). `#` numbers the 19 Route_Files (`src/app/api/<path after /api/>/route.ts`, the same in the working tree). Each row lists its error responses in check order as `status message · field`, without `·` when the response has no field.

- **Messages.** ORIGIN `طلب غير مسموح`; INVALID `طلب غير صالح`; STAFF_SESSION `سجّل الدخول أولًا`; PORTAL_SESSION `انتهت جلستك. سجّل الدخول مرة أخرى.`, today with `code: 'session'`; NO_PERMISSION `ليس لديك صلاحية لهذا الإجراء`; PENDING `غيّر كلمة المرور المؤقتة أولًا`; NO_APPLICANT `المتقدم غير موجود`; NO_PAYSLIP `التقفيلة غير موجودة`; NO_ACCOUNT `الحساب غير موجود`; RATE `محاولات كثيرة غير صحيحة. حاول مرة أخرى بعد ربع ساعة.`; TOO_LARGE `حجم الملف أكبر من 8 ميجابايت`; TENANT the Tenant_Inactive_Message → `tenant_inactive`; PLAN(key) the Plan_Limit_Response of that Entitlement_Key → `plan_limit`, with `key`. A function name, such as `readPayslipWeekInput`, stands for the messages and fields that it returns.
- **Codes after this feature.** A response gets the code of its status unless the row names another after `→`: 400 `validation_failed`, 401 `session`, 403 `forbidden`, 404 `not_found`, 409 `conflict`, 413 `payload_too_large`, 415 `unsupported_media_type`, 429 `rate_limited`, 507 `storage_full`. ORIGIN gets `forbidden_origin`, PENDING `password_change_required`, and INVALID right after a reader `invalid_request`. `400*` gets `invalid_request` for an Unreadable_Body and `validation_failed` otherwise (C6 rule 2).
- **MULTIPART(m)**: the C9 multipart table in its order: 400 INVALID for a missing or other content type, 413 m above the size limit, 400 INVALID for a body that does not parse.
- **Staff_Guard (R23.2 to R23.5, R23.7)**, in order: 403 ORIGIN for a method other than GET and HEAD (R23.2); 401 STAFF_SESSION (R23.3); 403 PENDING (R23.4); 403 NO_PERMISSION (R23.5); then, in `requireStaffApplicant` only, 404 NO_APPLICANT for an Applicant that is missing or of another Vendor (R23.7). Each row cites only the criteria that apply to it. ORIGIN and PENDING move to `forbiddenOrigin()` and `passwordChangeRequired()` inside `src/lib/staff/session.ts` (Session modules above), so the Change column covers the Route_File only. A Support_Session adds 403 `جلسة الدعم للعرض فقط` → `support_read_only` after R23.3 in the 9 non-GET Staff_Handlers. Since `59d62a1`, the session check also refuses the Staff_Member of a Vendor that is not an Operating_Vendor with 401 STAFF_SESSION (R24.7), and right after NO_PERMISSION the guard answers PLAN(key) for the first entitlement that the row names and the Vendor lacks, except for a Support_Session (R24.8, R24.11).
- **Portal_Session**: `readPortalApplicant` returns no session, so the row answers 401 PORTAL_SESSION, also for a Portal_User whose Vendor is not an Operating_Vendor or lacks `courier_portal` (R24.5).
- **UPLOAD**: the outcomes of `uploadApplicantDocument`, without field, kept as library outcomes: 400 `نوع المستند غير مطلوب لهذا المتقدم`; 400 `documentDateError`; from `processUploadedFile`, 415 `UPLOAD_ERROR_MESSAGES.invalid` or `.empty`, 413 TOO_LARGE, 415 `.type` or `.invalid`; 507 `.storageFull`; 404 NO_APPLICANT when the Applicant is gone at the store.
- **Body.** C9 reading rules 1, 2, and 5 apply to every row; the column names the reader and rule 3 or 4. Every row also gets what C6 to C8 give every handler (BC3, BC4, BC9); "envelope only" means nothing else changes.

| # | Route_Handler | Session check | Body (reader; C9 rule) | Error responses in check order | Change |
|---|---|---|---|---|---|
| 1 | `POST /api/applicants` | Request_Guard same-origin | Multipart, 33,816,576 bytes | 403 ORIGIN; MULTIPART(`حجم الملفات المرفقة أكبر من المسموح`); 400 `fullNameError` · `full_name`, `phoneError` · `phone`, `checkNationalId` · `national_id`, `اختر وسيلة النقل` · `vehicle_type`, `passwordError` · `password`; 404 `الشركة غير موجودة`; 403 TENANT, a new code (R24.1, BC17); 400 `اختر منطقة خدمة صحيحة` · `zone_id`; 409 the national-ID or phone duplicate message · `national_id` or `phone`, with `code: 'duplicate'` → `duplicate`; per Applicable_Document_Type, 400 `ارفع <label>` · `doc_<type>`, 400 `documentDateError` · `date_<type>`, 413 `<label>: <tooLarge text>` · `doc_<type>`, 415 `<label>: <type or invalid text>` · `doc_<type>`; 507 `UPLOAD_ERROR_MESSAGES.storageFull` | ORIGIN to `forbiddenOrigin()`, INVALID to `invalidBody()`, TENANT to `tenantInactive()`; otherwise envelope only |
| 2 | `POST /api/track` | none (Sign_In_Handler, `unauthorizedCode: 'invalid_credentials'`) | JSON, `readJsonObject`, `stringProperty` for `code` and `phone`; rules 3, 4 | 400 INVALID for every Unreadable_Body; 400 `كود التقديم ورقم الهاتف وكلمة المرور مطلوبة` for a `code` or `phone` that is missing, not a string, empty, or whitespace only, or a missing or empty `password`; 429 RATE; 401 `البيانات غير متطابقة. تأكد من الكود ورقم الهاتف وكلمة المرور.` → `invalid_credentials`; 403 TENANT after the code's failures are cleared (R24.2) | BC5 (R11.5, R11.6); TENANT to `tenantInactive()` |
| 3 | `POST /api/track/documents` | Request_Guard same-origin; after the body, a Tracking_Session token in the `token` part, else Portal_Session | Multipart, 8,454,144 bytes | 403 ORIGIN; MULTIPART(TOO_LARGE); 401 PORTAL_SESSION; 409 `لا يمكن رفع مستندات لطلب مغلق`; UPLOAD | ORIGIN to `forbiddenOrigin()`, INVALID to `invalidBody()`; otherwise envelope only |
| 4 | `GET /api/files/[fileId]` | none; signed link (`exp`, `sig`) | — | Plain text without code (R7.13): 403 `This link has expired or is not valid. Reopen the document to get a new one.`; 404 `Not found.` | `errors: 'plain_text'`: no envelope, plain-text 500 (R8.2) |
| 5 | `POST /api/portal/login` | Request_Guard same-origin (Sign_In_Handler, `unauthorizedCode: 'invalid_credentials'`) | JSON, `readJson`; rule 4 | 403 ORIGIN; 400* `اكتب اسم المستخدم وكلمة المرور`; 404 `الصفحة غير موجودة`; 403 TENANT (R24.3); PLAN(`courier_portal`) (R24.4); 429 RATE; 401 `اسم المستخدم أو كلمة المرور غير صحيحة.` → `invalid_credentials` | ORIGIN to `forbiddenOrigin()`, TENANT to `tenantInactive()`; otherwise envelope only |
| 6 | `POST /api/portal/logout` | Request_Guard same-origin | — | 403 ORIGIN | ORIGIN to `forbiddenOrigin()` |
| 7 | `POST /api/portal/password` | Request_Guard same-origin; Portal_Session | JSON, `readJson`; rule 4 | 403 ORIGIN; 401 PORTAL_SESSION; 400* `اكتب كلمة المرور الحالية` · `current_password`; 400 `portalPasswordError` · `new_password`, `اختر كلمة مرور مختلفة عن الحالية` · `new_password`; 429 RATE; 400 `كلمة المرور الحالية غير صحيحة` · `current_password`; 404 NO_ACCOUNT | ORIGIN to `forbiddenOrigin()`; otherwise envelope only |
| 8 | `PATCH /api/portal/payout-method` | Request_Guard same-origin; Portal_Session | JSON, `readJson` into `readPayoutInput`; rule 4 | 403 ORIGIN; 401 PORTAL_SESSION; 400* `readPayoutInput` · `payout_method` or `payout_account` (INVALID · `payout_method` for an Unreadable_Body); 404 NO_ACCOUNT | ORIGIN to `forbiddenOrigin()`; otherwise envelope only |
| 9 | `GET /api/portal/subscriptions` | Portal_Session | — | 401 PORTAL_SESSION; PLAN(`optional_services`) (R24.6) | Envelope only |
| 9 | `POST /api/portal/subscriptions` | Request_Guard same-origin; Portal_Session | JSON, `readJson`; rule 4 | 403 ORIGIN; 401 PORTAL_SESSION; PLAN(`optional_services`) (R24.6); 400* `الخدمة مطلوبة` · `service_id`; 400 `إجراء غير معروف`; 404 `الخدمة غير موجودة`; `subscribe`: 409 `هذه الخدمة غير متاحة حاليًا`, `أنت مشترك بالفعل في هذه الخدمة`; `cancel`: 409 `لا يوجد اشتراك نشط في هذه الخدمة`, 404 `الاشتراك غير موجود` | ORIGIN to `forbiddenOrigin()`; otherwise envelope only |
| 10 | `GET /api/applicants/[id]/documents` | Staff_Guard `applicants.documents` | — | Staff_Guard (R23.3 to R23.5, R23.7) | Envelope only |
| 10 | `POST /api/applicants/[id]/documents` | Staff_Guard `applicants.documents` | Multipart, 8,454,144 bytes, after the guard (R11.4) | Staff_Guard (R23.2 to R23.5, R23.7); MULTIPART(TOO_LARGE); UPLOAD | INVALID to `invalidBody()`; otherwise envelope only |
| 11 | `GET /api/applicants/[id]/notes` | Staff_Guard `applicants.manage` | — | Staff_Guard (R23.3 to R23.5, R23.7) | Envelope only |
| 11 | `POST /api/applicants/[id]/notes` | Staff_Guard `applicants.manage` | JSON, `readJson`; rule 4 | Staff_Guard (R23.2 to R23.5, R23.7); 400* `اكتب نص الملاحظة`; 400 `الملاحظة أطول من المسموح` | Envelope only |
| 12 | `POST /api/applicants/[id]/portal-account` | Staff_Guard `applicants.decide`, entitlement `courier_portal` | JSON, `readJson`; rule 4 | Staff_Guard (R23.2 to R23.5, R23.7); 409 `لا يمكن إنشاء حساب لمتقدم مرفوض`; 400* `اسم المستخدم مطلوب`; 400 `usernameError` · `username`, `اسم المستخدم مستخدم لمندوب آخر` · `username`; 404 NO_APPLICANT when the update finds no record | Envelope only |
| 13 | `PATCH /api/applicants/[id]/status` | Staff_Guard `applicants.manage` | JSON, `readJson`; rule 4 | Staff_Guard (R23.2 to R23.5, R23.7); 400* `مرحلة غير معروفة`; 403 `التفعيل والرفض من صلاحية مسؤول التفعيلات` (R23.6); for `activated` from another status, PLAN(`max_active_couriers`) when the Vendor's activated count has reached the limit, inside `withRepositoryWrite` (R24.9); 404 NO_APPLICANT when the update finds no record | Envelope only |
| 14 | `PATCH /api/applicants/[id]/supervisor` | Staff_Guard `applicants.manage` | JSON, `readJsonObject`; rule 3 | Staff_Guard (R23.2 to R23.5, R23.7); new 400 INVALID for every Unreadable_Body; 400 `المشرف غير موجود`, `هذا الحساب معطَّل؛ اختر مشرفًا نشطًا`; 404 NO_APPLICANT when the update finds no record | BC5 (R11.5) |
| 15 | `PATCH /api/applicants/[id]/work` | Staff_Guard `applicants.manage` | JSON, `readJson`, then `isJsonObject`; rule 3 | Staff_Guard (R23.2 to R23.5, R23.7); 400 INVALID for every Unreadable_Body, now arrays too; 400 `المنطقة غير صالحة`, `المنطقة غير موجودة` · `zone_id`; `الفرع غير صالح`, `الفرع غير موجود`, `هذا الفرع مؤرشف` · `branch_id`; `readPayoutInput` · `payout_method` or `payout_account`; 404 NO_APPLICANT when the update finds no record | BC5; INVALID to `invalidBody()` |
| 16 | `GET /api/payroll/payslips` | Staff_Guard `payroll.read`, entitlement `payroll`, on `applicantId`, after the query check | — | 400 `applicantId مطلوب`, before the guard (R23.3); Staff_Guard (R23.3 to R23.5, R23.7) | Envelope only |
| 16 | `PUT /api/payroll/payslips` | Staff_Guard `payroll.write`, entitlement `payroll` | JSON, `readJson` into `readPayslipWeekInput`; rule 4 | Staff_Guard (R23.2 to R23.5); 400* `readPayslipWeekInput` · `applicant_id`, `week_start`, `days.…`, or `extras.…` (INVALID · `applicant_id` for an Unreadable_Body); 404 NO_APPLICANT for an `applicant_id` missing or of another Vendor (R23.7); 409 `saveWeek`, one · `branch_id` | Envelope only; the 409 keeps its field |
| 17 | `PATCH /api/payroll/payslips/[id]/status` | Staff_Guard `payroll.write`, entitlement `payroll` | JSON, `readJson`, a non-object read as `{}`; rule 4 | Staff_Guard (R23.2 to R23.5); 404 NO_PAYSLIP for a Payslip, or its courier, missing or of another Vendor (R23.7); `publish`: 409 `التقفيلة مدفوعة بالفعل`, `لا يمكن نشر تقفيلة بدون شروط محاسبة`; `unpublish`: 409 `التقفيلة ليست منشورة`; `pay`: 409 `التقفيلة مدفوعة بالفعل`, `انشر التقفيلة أولًا ثم سجّل الدفع`, 400 `حدد طريقة القبض قبل تسجيل الدفع` · `method`, `اكتب <accountLabel>` · `account`; `reopen`: 409 `التقفيلة ليست مدفوعة`, 400 `اكتب سبب إعادة الفتح` · `reason`; any other `action`: 400* `إجراء غير معروف` | Envelope only |
| 17 | `DELETE /api/payroll/payslips/[id]/status` | Staff_Guard `payroll.write`, entitlement `payroll` | — | Staff_Guard (R23.2 to R23.5); 404 NO_PAYSLIP (R23.7); 409 `يمكن حذف المسودات فقط` | Envelope only |
| 18 | `GET /api/payroll/weeks/[weekStart]` | Staff_Guard `payroll.read`, entitlement `payroll` | — | Staff_Guard (R23.3 to R23.5); 400 `readWeekStart` · `week_start` | Envelope only; a `vendorId` query value stays ignored (R23.8) |
| 19 | `GET /api/payroll/weeks/[weekStart]/payout-sheet` | Staff_Guard `payroll.read`, entitlements `payroll` then `payroll_export` | — | Staff_Guard (R23.3 to R23.5); 400 `readWeekStart` · `week_start` | Envelope only; the CSV success and the ignored `vendorId` stay (R23.8) |

**BC5 in detail (R11.5 to R11.7).** Each new answer comes before any Repository write or Failure_Limiter call.

- `PATCH /api/applicants/[id]/supervisor` reads with `readJsonObject` after the Staff_Guard and answers `null` with `invalidBody()` before `getSupervisorById` and `assignSupervisor`. Today every Unreadable_Body reads as `supervisorId: null`, so the route answers 200 and clears the supervisor.
- `PATCH /api/applicants/[id]/work` tests `!isJsonObject(body)` instead of `typeof body !== 'object' || body === null`. Today an array passes, matches no `in` check, and gets 200 with the Applicant unchanged; it now gets `invalidBody()` like the other Unreadable_Bodies.
- `POST /api/track` replaces its `req.json()` block, the only direct body read in a Route_File, with `readJsonObject` and answers `null` with `invalidBody()`. This replaces the 500 for JSON `null` and the missing-value 400 for an array, string, number, or boolean. `stringProperty` reads `code` and `phone`, so a number, boolean, object, or array, a 500 from the string helpers today, gets the missing-value 400. `password` keeps `body.password ?? ''`, its truthiness test, and the strict comparison.

**Documented exception (R23.3).** `GET /api/payroll/payslips` is the only Pinned_Route_Handler that answers before its Session_Guard: without an `applicantId` value, an empty one included, it gets 400 `applicantId مطلوب` with or without a session, and so does its Bare_Request. The order stays (R10.1).

**Decision 403 (R23.6).** `PATCH /api/applicants/[id]/status` refuses a decision without `applicants.decide` after the stage check and before the update, with `forbidden('التفعيل والرفض من صلاحية مسؤول التفعيلات')`. `forbidden(message?)` sets the code `forbidden` itself (C6), whatever the message.

**Statuses and codes.**

- 401, from 21 handlers: `session` from the 14 Staff_Handlers and the 5 Portal_Session handlers (`POST /api/portal/password`, `PATCH /api/portal/payout-method`, both `/api/portal/subscriptions` handlers, `POST /api/track/documents`); `invalid_credentials` from `POST /api/portal/login` and `POST /api/track` only.
- 403: `forbidden_origin` from 16 handlers, the 7 Request_Guard rows and the 9 non-GET Staff_Handlers; `password_change_required` and `forbidden` from the 14 Staff_Handlers, and `forbidden` from the decision refusal; `support_read_only` from the 9 non-GET Staff_Handlers for a Support_Session; `tenant_inactive` from `POST /api/applicants`, `POST /api/track`, and `POST /api/portal/login`; `plan_limit` from `POST /api/portal/login`, both `/api/portal/subscriptions` handlers, `POST /api/applicants/[id]/portal-account`, `PATCH /api/applicants/[id]/status`, and the six `/api/payroll/` handlers; no code on the plain-text 403 of `GET /api/files/[fileId]` (R7.13). `POST /api/track` and `GET /api/portal/subscriptions` have no origin check, and none is added.
- 409: `duplicate` only from `POST /api/applicants`; `conflict` from `POST /api/track/documents`, `POST /api/portal/subscriptions`, `POST /api/applicants/[id]/portal-account`, `PUT /api/payroll/payslips`, and both `/api/payroll/payslips/[id]/status` handlers.
- 413, 415, and 507 come only from the 3 Multipart_Handlers; 429 only from `POST /api/track`, `POST /api/portal/login`, and `POST /api/portal/password`.
- Every status in the table (400, 401, 403, 404, 409, 413, 415, 429, 507) has a catalog code, so no pinned response raises an InvalidErrorResponse; 500 comes only from the wrapper.

**Flagged for the closing section.**

- The portal API routes do not check `portal_must_change_password`. With the one-time password still pending, a courier can change payout details and subscriptions through the API; only the portal pages redirect (`requirePortalPage`), while the Staff_Guard answers the staff case with 403 PENDING. Requirement 20 does not pin this; it is a Known_Weak_Behavior candidate.
- `PATCH /api/applicants/[id]/supervisor` still answers 200 and clears the supervisor for a JSON object without a non-empty string `supervisorId`, such as `{ "supervisorId": 5 }`; BC5 covers non-objects only.
- `POST /api/track/documents` reads the Portal_Session only when the `token` part does not verify: a valid token of a removed Applicant gets 401 despite a Valid_Portal_Session, and the 409 for a `rejected` Applicant is reachable by token only, because `readPortalApplicant` refuses a rejected one with 401.

### C11. CI pipeline (Requirement 12)

**Responsibility.** Run the six CI_Stages through the Npm_Scripts for every pull request and every push to `main`: one job on a pinned Linux runner, a read-only Job_Token, actions pinned by commit SHA, no configuration values, and one CI_Status_Check named `ci-pipeline`.

**Files.** `.github/workflows/ci.yml` and the README section "CI and branch protection".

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

The file keeps a plain style that `ci-workflow.test.ts` checks line by line: two-space indentation, block mappings, short flow sequences, no anchors, aliases, or block scalars, and comments only on the first line and after `uses:`. The pins were read on 2026-11-06 from the GitHub REST API, [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) of 2026-07-20 and [setup-node v7.1.0](https://github.com/actions/setup-node/releases/tag/v7.1.0) of 2026-10-08, each tag pointing at its commit. The implementation task reads them again before it commits the workflow; a bump changes the SHA and the comment together.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R1.4 | `node-version-file: .nvmrc` (Node.js 24.22.2 with its bundled npm 11.19.1); no step installs another npm |
| R12.1, R12.2 | `pull_request` (default activity types, listed) and `push` to `main`, without filters or a `concurrency` group, so each event keeps its own run. A pull request run tests `refs/pull/<n>/merge`; a merge conflict leaves no merge commit and no run |
| R12.3, R12.6 | Only `npm ci` installs, and it stops without a Lockfile (`EUSAGE`, verified) or when the Lockfile does not match `package.json` ([npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci)). No cache: setup-node caches by default when `packageManager` names npm, and with a cache it fails on a missing Lockfile before the install stage |
| R12.4, R12.5, R12.18 | One job, so one CI_Status_Check named `ci-pipeline`, whose steps are the stages in order under their names; the default `success()` condition skips the later steps after a failure (no `if:`, no `continue-on-error`); the build output stays in the workspace for the start check |
| R12.7 to R12.11 | The exit code of each command: `--max-warnings 0` (C12); `tsc` exits 2 on a type error (verified with 5.5.4); `run-tests.mjs` (C12); `next build`; `check-production-start.mjs` (C13) |
| R12.12, R12.13 | No `secrets.`; both actions use `github.token`, and `persist-credentials: false` (default `true`) keeps it out of `.git/config`. Top-level `permissions: contents: read` and none per job, so every other permission is none ([workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)) |
| R12.15 | `timeout-minutes: 20`: GitHub cancels the job, and the check is not a success |
| R12.16 | Exact toolchain, Lockfile, pinned actions and runner, no cache, and the fixed test seed and clock (C14). Network only for github.com, the tool cache or nodejs.org, registry.npmjs.org (the Lockfile has `@next/swc-linux-x64-gnu`), and the Google Fonts hosts, which `next/font/google` in `src/app/layout.tsx` calls during `next build` |
| R12.19 | Only `NEXT_TELEMETRY_DISABLED` is set, not a Config_Schema variable (Next.js already disables telemetry in CI); no Env_File is written; `.gitignore` and `env-files.test.ts` keep Env_Files out of commits (C12); the start check makes its own values (C13) |
| R12.20 | `ubuntu-24.04` names one OS version; `ubuntu-latest` will move ([runner images](https://github.com/actions/runner-images)) |

**README "CI and branch protection" (R12.17).** It names `ci-pipeline`, the stages, and the network services, and lists the settings for `main` under Settings → Branches (a branch protection rule or a ruleset): "Require a pull request before merging"; "Require status checks to pass before merging" with `ci-pipeline`, selectable after its first run; "Require branches to be up to date before merging", so the tested merge commit is the one that lands; and "Do not allow bypassing the above settings". It warns that `[skip ci]` and the other [skip instructions](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs) start no run, so a required check stays "Pending" and blocks the merge.

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/test/static/ci-workflow.test.ts` | security | `ci.yml`, CRLF read as LF, against the style rules and the table above: triggers without `branches-ignore`, `paths`, `paths-ignore`, or `tags`; one `npm ci` and no other install command (`npm install`, `npm i`, `yarn`, `pnpm`, `npx`, `corepack`); no `cache:`; steps in order without `if:` or `continue-on-error`; no `secrets.`; one top-level `permissions:` holding only `contents: read`; each `uses:` matching `^[\w.-]+/[\w.-]+(/[^@\s]+)?@[0-9a-f]{40}$` with a `# vX.Y.Z` comment; `timeout-minutes: 20`; one job, `ci-pipeline`, without `strategy`; only `NEXT_TELEMETRY_DISABLED` under `env:` and no Config_Schema name or `.env`; `ubuntu-24.04`; `node-version-file: .nvmrc` without `node-version:` (R1.4, R12.1 to R12.6, R12.12 to R12.15, R12.18 to R12.20) |
| `src/test/static/readme.test.ts` | unit | R12.17: the section names `ci-pipeline` and the two "Require …" settings above |
| First pull request on GitHub | none | R12.1, R12.2, R12.5, and R12.18 on GitHub itself, once (task list); R12.15 relies on `timeout-minutes` |

The Default_Branch is `main` on the GitHub remote `origin` (`aohijazi/eCourier`). `ci.yml` sits beside `deploy.yml` and `keepalive.yml`, uses none of their Vercel secrets, and, as the R12.1, R12.2 row states, has no `concurrency` group, so it never cancels or waits for a run of the Deploy_Workflow (D1).

### C12. npm scripts and local verification (Requirement 13)

**Responsibility.** One Npm_Script per CI_Stage, Test_Scripts with exact file sets, and `verify`, as Node.js launchers that run alike under `cmd.exe` and `sh` and ignore the configuration of the shell and the Env_Files (D9).

**Files.** `package.json`, `tsconfig.typecheck.json`, `scripts/run-tests.mjs`, `scripts/verify.mjs`, and `scripts/lib/` (`test-files.mjs`, `test-reporter.mjs`, `child-env.mjs`, `processes.mjs`). These ES modules import only `node:` modules and repository files (R13.11), act only when called or run as the entry module, and are linted, not type-checked. `child-env.mjs` takes `CONFIG_VARIABLES` from `src/lib/config/schema.ts` by type stripping (verified on Node.js 24.19.0). README "Scripts": each script, the category line, the seed variable (C14), running one file, and the `.next` caveat of `verify`.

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

`lint` gains `--max-warnings 0`, with which `next lint` 14.2.5 exits 1 on a warning (BC10). `test:payroll` drops its globs, which at `888d1e5` also cover the security, staff, platform, website, and landing folders (BC11). `verify` changes from `typecheck`, `lint`, and `test` to the five steps of R13.7 (BC18). `db:push`, `db:push:dry`, and `db:backup` stay as they are, and their scripts join the lint scope (R13.3). No script uses `&&`, environment assignments, quotes, globs, or arguments after `--`, which Windows PowerShell 5.1 can drop through `npm.ps1` (R13.10).

**Scopes.** `lint` lints only the given paths, with the default extensions of `next lint` (`.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, `.mts`, `.cts`, `.tsx`): `src/`, `scripts/` with the smoke scripts, and the three root files that Node.js runs (0 problems at `96f1fa1`, checked; the first task checks them again with `scripts/db-push.mjs` and `scripts/backup-supabase.mjs` of `888d1e5`); ESLint would skip dot names, and `src/` and `scripts/` have none (R13.3). `tsconfig.typecheck.json` is `{ "extends": "./tsconfig.json", "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"], "exclude": ["node_modules", ".next"] }`: the include of `tsconfig.json` without `.next/types/**/*.ts`, with `noEmit: true` inherited and the `incremental` build info in `tsconfig.typecheck.tsbuildinfo`, which `*.tsbuildinfo` ignores. Verified with 5.5.4: `**` skips dot folders, and a type error in `.next/types/` fails `tsc -p tsconfig.json` (exit 2) but not this config, while `next build` still checks it (R13.2). `.gitignore` already holds `.env`, `.env.*`, and `!.env.example` at `888d1e5`, so it needs no change; `env-files.test.ts` keeps them (R12.19).

**Test_Scripts.** `node scripts/run-tests.mjs <test|unit|integration|security|payroll>` exits 0 when every selected Test_File ran a test and none failed, 2 for unknown or extra arguments (R13.4), and 1 otherwise.

| Step | Rule |
|---|---|
| Discovery (R13.4, R13.10) | Every `.test.ts` file under the root, dot folders included, outside folders named `node_modules` or `.next` and outside `.git` (an assumption), links not followed; `/` paths sorted by UTF-16 code units, one list on every OS. Runnable fixtures go under `os.tmpdir()` |
| Category (R13.5, R13.6) | An Existing_Test keeps its bytes (R15.9), so `EXISTING_TESTS` in `test-files.mjs` maps its path to a category, recorded from the Test_Files of the Baseline_Commit with R13.5's precedence: at `888d1e5`, 4 security (`src/lib/security/__tests__/`) and 17 unit. Every other Test_File, of this feature or of a later spec, starts with `// @test-category unit`, `integration`, or `security` (BOM and CR tolerated): the first of security, integration, and unit that fits. A file with neither runs only in `test`, and `test-files.test.ts` fails, naming it |
| Selection | `test`: all; `unit`, `integration`, `security`: that category; `payroll`: the paths that start with `src/lib/payroll/` or `src/lib/__tests__/` (R13.8) |

```text
node --import <file URL of src/test/harness/setup.ts>
     --test --test-isolation=process --test-concurrency=2 --test-timeout=60000 --test-force-exit
     --test-reporter=spec --test-reporter-destination=stdout
     --test-reporter=<file URL of scripts/lib/test-reporter.mjs> --test-reporter-destination=<temp>/report.jsonl
     <globLiteral(file) for each selected Test_File, sorted>
```

One invocation per script, at the root, with `stdio: 'inherit'` and `testRunnerEnv`. Verified on 24.19.0: the preload runs in each test process, not in the runner, which runs no test; `--test-timeout` fails a hanging test inside its child (C14's clock replaces `Date`, not timers); `--test-force-exit` ends a child left with an open handle (8 s and still running without it, 0.8 s with it); file URLs keep `New folder` intact. Process isolation gives each file a fresh process, alone or in the suite (R15.6); `--test-isolation=none` would share globals, end the run on one crash, and drop per-file summaries. Concurrency is fixed at 2 (R13.10): a process that imports `next/server` holds 49 MB, and the default (13 on the developer machine) would exceed the 0.5 GB left beside `next dev`. `node --test` reads arguments as globs (`a/[id]/x.test.ts` matched nothing and exited 0 with 0 tests), so `globLiteral` wraps each `[`, `]`, `{`, `}`, `(`, `)`, `*`, and `?` in a class such as `[[]`, verified for `[id]`, `(group)`, `@(e)`, `!(n)`, `+(p)`, and `{x}`, and keeps `!`, `+`, and `@`, since `[!]` negates. A path starting with `!` or `#`, or a command line over 30,000 characters, stops the script with a message.

**After-run checks.** The JSON reporter keeps each `test:summary`: a file that ran tests gets one with its path and `counts.tests` (skipped and todo included), while a file without tests, or one that fails to load, gets only an invented entry. A failed check exits 1:

| Check | Message |
|---|---|
| A file was selected (R13.8, R13.9) | `No tests ran: <script> matched no Test_File.`; for `payroll`, `No tests ran: no Test_File under src/lib/payroll/ or src/lib/__tests__/.` |
| Each selected file has a per-file count of at least 1, which also catches a failed glob escape | `No test results for <file>: it failed to load, declares no tests, or did not run.` |
| The per-file counts sum to at least 1 (R13.9) | `No tests ran: the Test_Runner reported 0 tests for <script>.` |
| `test` only, once the rest passed: each Pinned_Route_Handler got a 2xx response (R22.1); C15's Bare_Request checks cover the Generic_Route_Handlers | `R22.1: no Route_Test got a 2xx response from these Pinned_Route_Handlers: <METHOD path>, …` |

A non-zero Test_Runner exit wins. The script prints files, tests, and time, with a `::warning::` naming R13.12 when `GITHUB_ACTIONS=true` and the run took over 120 s; on Ctrl+C it waits for the Test_Runner, removes its temporary folder, and exits 130.

**Route coverage contract.** For `test` only, `run-tests.mjs` passes `<temp>/route-hits/` in `ECOURIER_TEST_ROUTE_HITS_DIR`, and C14's `callRoute` appends a line per response, such as `{"method":"PATCH","route":"/api/applicants/[id]/status","status":200}`, to `<pid>.jsonl` there. The handlers come from `routeInventory(root)` of `src/test/harness/route-inventory.ts` (C14), which parses the Route_Files at run time and marks a row `pinned` by the Glossary rule (the four named handlers, and every handler under `/api/portal/`, `/api/applicants/[id]/`, or `/api/payroll/`), so a later Route_File is found without an edit. `run-tests.mjs` imports the module by type stripping, without the harness, so the module may import only `node:` modules and the installed `typescript`, writes `import type` for types, uses erasable syntax only, and acts only when called. A load failure, or no pinned row, exits 1, naming the module.

**Environment (D9, R13.14).**

| Variable | `testRunnerEnv` | `nextProcessEnv` (`verify` steps, Start_Cases) |
|---|---|---|
| Each Config_Schema variable | Removed | `''` or the Start_Case value: `@next/env` keeps a variable that exists, even empty, and `''` counts as unset (R2.14) |
| Other `NEXT_PUBLIC_*` names of the shell or an Env_File | Removed | `''`, so no Env_File adds a browser variable that R2.7 or R2.8 reports |
| `NODE_ENV` | Removed; the harness sets `test` (C14) | Removed, so Next.js sets it; only Start_Case 3 sets `development` |
| `NEXT_RUNTIME`, `NEXT_PHASE`, `ECOURIER_TEST_ROUTE_HITS_DIR` | Removed (the last set again for `test`) | Removed |
| Anything else (`PATH`, `npm_execpath`, the seed variable) | Kept | Kept |

`envFileNames(root)` reads names, never values, from each root `.env*` file except `.env.example`: per line, CRLF read as LF, an optional `export ` and a `[\w.-]+` name before `=` or `: `, a superset of what `@next/env` parses. Names ignore case on Windows. No script writes an Env_File (R14.9).

**`verify` (R13.7).** `runSteps(VERIFY_STEPS, …)` runs `lint`, `typecheck`, `test`, `build`, and `check:production-start` as `process.execPath <npm-cli.js> run <step>` with `nextProcessEnv`, the configuration that CI has. The first non-zero exit or signal stops it with `verify: <step> failed (exit code <n>); the remaining steps did not run.` and that code (1 for a signal); five zeros exit 0 with the step times. It warns first when `.next/static/development` exists, because `next build` replaces the `.next` of a running `next dev`. On Ctrl+C it waits for the step, then exits 130. It runs no `npm ci`.

**Criterion → mechanism.** The other criteria are cited where they are met.

| Criteria | Mechanism |
|---|---|
| R13.11 | Only `node`, `next`, `tsc`, and npm through `npm-cli.js`; `next` and `typescript` are declared packages; nothing is downloaded |
| R13.12 | Concurrency 2, the 0 ms Repository delay (D10), the Property_Test minimums (C15), and the 60 s limit: an estimated 30 to 70 s on the runner. The time is printed and annotated, not enforced, since a hard limit near 120 s turns runner noise into failures (R12.16) |
| R13.13 | `--max-warnings 0`; `tsc` exit 2; the Test_Runner's exit code |

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/test/scripts/npm-scripts.test.ts` | unit | The `scripts` block (R13.1); `tsconfig.typecheck.json` extends `./tsconfig.json` with only `include` and `exclude`, the include being that of `tsconfig.json` without `.next/` (R13.2); the lint flags, a `--file` for each root `.js`, `.cjs`, `.mjs`, `.ts`, `.mts`, or `.cts` file except `.d.ts`, and no dot names under `src/` or `scripts/` (R13.3); imports of `scripts/**/*.mjs` start with `node:` or `.` and stay in the repository, and `route-inventory.ts` imports only `node:` modules and `typescript` (R13.11) |
| `src/test/scripts/test-files.test.ts` | unit | Discovery in a temporary tree with dot, `[id]`, `(group)`, and `@slot` folders, `node_modules`, `.next`, `.git`, and links (R13.4). On the real repository: one category per Test_File, disjoint sets whose union is the `test` set, every `EXISTING_TESTS` path present, each violation named (R13.5, R13.6). `payroll` takes `src/lib/payroll/a.test.ts` and `src/lib/__tests__/b.test.ts`, not `src/lib/payroll-x/c.test.ts` (R13.8). `globLiteral` per special character |
| `src/test/scripts/run-tests.test.ts` | unit | `run-tests.mjs` in temporary repositories (copies of `scripts/` and `schema.ts`, a stub harness, a stub `route-inventory.ts` with two pinned rows and a generic one), as concurrent subtests: exit 1 with its message for no matching file, `payroll` included, and for a file without tests (R13.8, R13.9); non-zero for a failing, timed-out, or unloadable file (R13.13); 0 for passing files in `[id]` and `(group)` folders; 2xx hits for one pinned row and the generic row make `test` exit 1 naming only the other pinned row, while `integration` exits 0 (R22.1); the stub harness ran in each test process. `runSteps` stops at the first non-zero code (R13.7) |
| `src/test/scripts/child-env.test.ts` | security | With every Config_Schema variable, `NODE_ENV`, `NEXT_PUBLIC_EXTRA_SECRET`, and mixed-case names (Windows) set in the shell and the Env_Files, a sentinel found only in an Env_File appears in no result, and the Env_Files keep bytes and times (R13.14, R14.9). A child started with `nextProcessEnv` runs `loadEnvConfig` of `@next/env`, through the installed `next`, on `.env`, `.env.local`, and `.env.production`, and sees each such name as `''` or the set value |
| `src/test/scripts/env-files.test.ts` | security | The `.gitignore` lines; where `git` runs, `git check-ignore --no-index` ignores `.env`, `.env.local`, `.env.production`, `.env.development.local`, and `.env.test` but not `.env.example`, and `git ls-files` lists no Env_File (R12.19) |
| `src/test/static/readme.test.ts` | unit | "Scripts" names every Npm_Script, the category line, and the seed variable |

### C13. Production_Start_Check (Requirement 14)

**Responsibility.** Start the built eCourier six times as a Production_Server and prove that it refuses to start without configuration, serves `GET /` with complete or demo configuration, prints no generated secret, and leaves no process of a Start_Case running.

**Files.** `scripts/check-production-start.mjs` (precondition, loop, Probes, report) and the pure `scripts/lib/start-cases.mjs` (`START_CASES`, `generateValues`, `selfCheck`, `evaluate`, `maskGenerated`, `caseReport`; imports `schema.ts`, `validator.ts`, `redact.ts`, and `startup-report.ts` of C2 and C3), with `processes.mjs` and `child-env.mjs` (C12). Without arguments, the check exits 0 when all six Start_Cases ran and passed (R14.5), 1 when one failed or `.next` holds no usable production build, and 130 after Ctrl+C or SIGTERM, once the running case is stopped.

**Start_Cases (R14.1 to R14.5, R14.9).** Each case gets a new free port and `nextProcessEnv` with only its values, so every other Config_Schema variable is `''`. No case sets `PLATFORM_BOOTSTRAP_EMAIL` or `PLATFORM_BOOTSTRAP_PASSWORD`, so none produces a `bootstrap_incomplete` problem. "npm" is `node <npm-cli> start -- -p <port> -H 127.0.0.1`; "next" is `node <next-bin> start -p <port> -H 127.0.0.1`.

| # | Id | Command | Values set | `NODE_ENV` | Outcome |
|---|---|---|---|---|---|
| 1 | `unset/npm` | npm | none | unset | Refuse, naming the 4 Production_Variables |
| 2 | `unset/next` | next | none | unset | As case 1 |
| 3 | `unset/next-node-env-development` | next | none | `development` | As case 1 (R3.17) |
| 4 | `app-secret-only/npm` | npm | `APP_SECRET` | unset | Refuse, naming the 3 Supabase_Variables |
| 5 | `complete/npm` | npm | `APP_SECRET`, the 3 Supabase_Variables, `NEXT_PUBLIC_DATA_SOURCE=mock`, `ECOURIER_DEMO_MODE=false` | unset | Serve, `statusLine('mock', false)` |
| 6 | `demo/npm` | npm | `APP_SECRET`, `ECOURIER_DEMO_MODE=true` | unset | Serve, `statusLine('mock', true)` |

Refuse: exit code 1 within 60,000 ms of the launch, no HTTP response to any Probe, and each expected name in the Case_Output with no letter, digit, or `_` beside it. Serve: the first Probe response has status 200 within 60,000 ms, and the Case_Output holds the case's `statusLine` and `IN_MEMORY_WARNING` exactly as `startup-report.ts` exports them (C3). Every case: the Case_Output holds no value of a Secret_Variable that the case sets and no 8-character substring of its random part (`secretSubstringMask` of `redact.ts`, R14.7), and all processes stop within 10 s (R14.8). `GET /` is the `force-dynamic` website home page `src/app/(site)/page.tsx`, rendered from the published content, with no `src/middleware.ts` and no redirect (checked at `888d1e5`). With the Data_Source `mock`, its first request writes the seed content to `.data/site/` (git-ignored) when that folder has no `content.json`, and reads the existing file otherwise; the check writes no other data.

**Generated values (R14.6).** New for every case of every run, from `crypto.randomBytes`: `APP_SECRET`, 32 bytes in base64url (43 characters, all random); `NEXT_PUBLIC_SUPABASE_URL`, `https://<ref>.supabase.co` with 20 random lowercase letters as `<ref>`; the anon and service-role keys, `sb_publishable_` and `sb_secret_` followed by 24 random bytes in base64url (32 characters). Before each launch, `selfCheck` requires `validateConfig(values, 'Production_Server')` to report nothing for cases 5 and 6 and exactly the expected `required` problems for cases 1 to 4; otherwise the case fails unlaunched with `generated configuration does not match the Config_Schema`.

**One Start_Case (R14.10, R14.11).** `freePort()` listens on 127.0.0.1 port 0 and closes, skipping 3000 and the ports up to 10080 that `next start` reserves, and the launch follows at once; `-p` wins over `PORT`. `spawnTree` pipes stdout and stderr; a spawn `error` or a missing npm CLI fails the case, and the loop goes on. A Probe (`http.get` of `/` on 127.0.0.1, `agent: false`) goes out at the launch and every 500 ms and stays open until the case ends. Next.js binds the port before the Startup_Guard runs and holds requests until `prepare()` resolves, so a refused start closes them unanswered. Waiting ends at the exit, the first response (then at most 2 s more for the startup lines), or 60 s. The Case_Output is stdout and stderr in arrival order, decoded as UTF-8 once both pipes close; `evaluate` runs after the stop.

**Process control (R14.8).** `npm start` runs npm, then `cmd.exe` or `sh`, then `next start`, which serves in its own process and forks no worker (checked in `next/dist/cli/next-start.js`). `stopTree` runs `<SystemRoot>\System32\taskkill.exe /pid <root> /T /F` on Windows (verified on a `node --test` tree) and `process.kill(-pid, 'SIGKILL')` on Linux, where `detached: true` made the root a group leader. It confirms by the root's exit (on Linux, `ESRCH` from `process.kill(-pid, 0)`) and a free port within 10 s, or the case fails with `processes of the Start_Case still run (<detail>)`. Ctrl+C or SIGTERM kills the running tree at once, waits for the confirmation, and exits 130, since the detached group misses the terminal's SIGINT; a `process.on('exit')` handler kills it synchronously if the check crashes. Only the spawned tree is touched.

**Precondition.** `next start` needs `.next/BUILD_ID`. `next build` and `next dev` empty `.next` when they start, and `next dev` writes `static/development` but no `BUILD_ID`. Without a non-empty `BUILD_ID`, or with `static/development` beside it, the check exits 1 before any launch with a message that says to stop `next dev` and run `npm run build`, and lists the six cases as not run, so the cause shows once.

**Output (R14.11).** A PASS line per passed case (`PASS 1/6 unset/npm: exit 1 after 4.1 s, no HTTP response`); a FAIL block per failed case with the command, the names of the set variables and `NODE_ENV`, each failed expectation (`first HTTP response: expected status 200 within 60 s, got 500 after 6.3 s`), and the Case_Output; then `5 of 6 Start_Cases passed. Failed: complete/npm`. The printed Case_Output replaces each generated secret with `<APP_SECRET value>` (or its own variable name) and each other 8-character piece of a random part with `<part of APP_SECRET>`, so a leak shows where it happened and CI logs hold no key-shaped string for secret scanners to flag; `evaluate` uses the unmasked text.

**Criterion → mechanism.**

| Criteria | Mechanism |
|---|---|
| R14.1 to R14.5 | `START_CASES` and the outcomes; exit 0 only after all six ran and passed |
| R14.6, R14.7 | `generateValues` per case; `evaluate` with the set values and their random parts |
| R14.8 | `stopTree` and the port check within 10 s, after each case and on Ctrl+C; the exit handler last |
| R14.9, R14.10 | `nextProcessEnv` (C12), with Env_Files read only for names; `freePort`, `-H 127.0.0.1`, Probes every 500 ms |
| R14.11 | The loop never stops early; FAIL blocks; exit 1 after the last case |

The same run checks R3.1, R3.6 to R3.11, and R3.17 on a real `next start` (C3).

**Tests.**

| Test_File | Category | Criteria and checks |
|---|---|---|
| `src/test/scripts/start-cases.test.ts` | security | The six rows, without bootstrap variables (R14.5); two calls give different values, each passing `selfCheck` (R14.6). `evaluate`: exit 1 at 60,000 ms passes and at 60,001 ms fails; exit 0 or any response fails Refuse; 200 at 60,000 ms passes and 307 fails Serve; a missing name, status line, or warning fails; the full secret and an 8-character piece of its random part fail, while a 7-character piece and `sb_secret_` pass (R14.7); an unstopped tree fails (R14.8). `maskGenerated` leaves no 8-character piece, and `caseReport` holds every part of R14.11 |
| `src/test/scripts/processes.test.ts` | unit | `freePort` gives a bindable port, neither 3000 nor reserved; `stopTree` after `spawnTree` of a three-level `node` tree whose last process listens leaves no process and a free port within 10 s (R14.8), and returns at once for an exited tree; `npmCliPath` and `nextBinPath` name existing files |
| CI stage `production start check` | none | R14.1 to R14.11, R3.1, R3.6 to R3.11, and R3.17 on the real build |

**Assumptions and open questions for the closing section (C11 to C13).**

| # | Item | Why it is open |
|---|---|---|
| 1 | No hard 120 s limit for `npm test`; the time is printed and annotated | A hard limit trades visibility for flaky failures on slow runners (R13.12, R12.16) |
| 2 | Discovery skips `.git`; categories come from one comment line or the `EXISTING_TESTS` map, by R13.5's precedence | The Glossary excludes only `node_modules` and `.next`, and no tool can decide which categories a file "fits" |
| 3 | A handler added later under the three pinned prefixes is marked pinned, so R22.1 then needs a 2xx Route_Test for it | The Glossary pins only handlers of the Baseline_Commit; the check is stricter, not weaker |
| 4 | A missing build stops the check before any Start_Case, and the printed Case_Output is masked | R14.11 covers failing Start_Cases, and key-shaped strings in CI logs trigger secret scanners |
| 5 | Residual risks: a start or a test slower than 60 s fails its stage; on Windows, `taskkill /T` misses a process whose parent already exited, which the port check then reports | Limits of R14.1 to R14.4 and `--test-timeout`; Windows builds trees from parent process IDs |

### C14. Test harness (Requirement 15)

**Responsibility.** Let the Test_Runner load Route_Files and server modules unchanged; fix the Runtime_Mode, environment, time zone, and clock of each test process; seed Property_Test inputs; start each test unit from the state right after the Seeded_Demo_Data loads; and provide the fixtures, sessions, requests, and route calls of C15. Only the Test_Suite and `scripts/run-tests.mjs` (through `route-inventory.ts`) import it, so it adds no runtime behavior.

**Files.** All in `src/test/harness/`; the next part details the rows from `state.ts` on.

| File | Role |
|---|---|
| `package.json` | `{ "type": "module" }`, so `setup.ts` and `resolve.ts`, which load before the hook, print no `MODULE_TYPELESS_PACKAGE_JSON` (the root `package.json` has no `type`) |
| `setup.ts`, `resolve.ts` | The `--import` preload of C12; the resolve hook, which registers itself on import, so `--import` can load it alone (C2, C3) |
| `environment.ts`, `clock.ts`, `random.ts` | Environment normalization and frozen copy; the fixed `Date`; the run seed and `Random` |
| `generators.ts`, `property.ts`, `index.ts` | `gen`; `property()`; the test-facing API as `@/test/harness` |
| `state.ts`, `network-guard.ts` | Store discovery, baseline, and reset, test units, unit-end checks, `resetState()`, `tempDir()`; the loopback-only network guard, installed on import |
| `egypt.ts`, `files.ts`, `fixtures.ts` | Valid national IDs and mobile numbers; sample documents; record builders and `SEEDED` |
| `sessions.ts`, `requests.ts` | Cookies and tokens per Session_Guard; headers, bodies, Bare_Requests |
| `routes.ts`, `route-inventory.ts` | `callRoute`, `expectError`, route-hit lines (C12); `routeInventory(root)` from the Route_Files (C7, C12) |
| `names.ts`, `children.ts` | `knownWeak` (R22.7); `childNodeArgs` |
| `__tests__/*.test.ts` | Self-tests |

Erasable TypeScript only (no enums, namespaces, parameter properties, or decorators). `setup.ts` statically imports only `node:` modules, runs steps 1 and 3 itself, and loads the rest by `await import()` at their steps, so an orchestrator loads nothing more and every later module gets the hook's format hint. `resolve.ts` imports only `node:` modules; `environment.ts`, `clock.ts`, `network-guard.ts`, `random.ts`, and `state.ts` only `node:` modules, each other, and the pure `schema.ts` (C2), so no other application module loads before step 8. Only `setup.ts`, `resolve.ts`, and `network-guard.ts` act on import. `route-inventory.ts` imports only `node:` modules and `typescript` (C12). Only `setup.ts` writes the Test marker; only `accessor.ts` reads it.

**Preload order (`setup.ts`).**

| Step | Action | Why here |
|---|---|---|
| 1 | Stop in a `node --test` orchestrator: `--test` in `process.execArgv`, `NODE_TEST_CONTEXT` unset, no `--test-isolation=none` | Verified on Node.js 24.19.0: with process isolation the preload runs only in each Test_File's child process (`NODE_TEST_CONTEXT=child-v8`), and with `--test-isolation=none` or without `--test` in the process that runs the tests; the check covers a release that also preloads the orchestrator |
| 2 | Import `resolve.ts` | Later imports resolve (R15.1) |
| 3 | Set the Test marker | Before any `runtimeMode()` call (C2) |
| 4 | Normalize the environment and freeze a copy | Before the Config_Accessor's snapshot (R15.10) |
| 5 | Install the fixed clock | Before the Seeded_Demo_Data reads the date (R15.5) |
| 6 | Import `network-guard.ts` | Before any module connects while loading (R15.3) |
| 7 | Read `ECOURIER_TEST_SEED` | An invalid seed fails the Test_File before any test (R15.7) |
| 8 | In a new temporary working directory (removed at exit), `await import()` of `src/lib/repository.ts`, which generates the Seeded_Demo_Data, then, in path order, of each other `.ts` file in `src/lib/` outside `__tests__` that names `globalThis` (today `storage.ts`, `security/rate-limit.ts`, `security/signing.ts`, `platform/bootstrap.ts`, and the working tree's `site/store.ts`); then, back in the original directory, `state.ts` discovers the stores and keeps their baseline | The reset needs the state right after the Seeded_Demo_Data loads (R15.11). Stores are found, not named: the Repository key changes with its shape (`__deliveryflowDbV6` in the working tree). `site/store.ts` fixes `.data/site/` from `process.cwd()` at load, so tests never touch the repository's copy |
| 9 | Register the root `beforeEach` and `afterEach` hooks of `state.ts` | Last: registering a hook starts the root test |

**Test units.** A test unit is a test whose ancestors are all suites; a subtest from `t.test()` joins its parent's unit, and its `t.fullName` starts with the unit's followed by ` > `. Verified on 24.19.0: hooks that the preload registers run around every test at every depth, not for suites, before the file's own hooks; an error in such an `afterEach` fails the test; a test that `--test-name-pattern` filters out runs none. A unit start restores the environment and the clock and resets the stores, so a unit cancelled by `--test-timeout` leaves nothing behind; a unit end runs the unit-end checks. Concurrent units get no reset, and the store helpers throw while two overlap (R15.6, R15.11).

**Module resolution (`resolve.ts`, R15.1).** One synchronous `module.registerHooks({ resolve })` hook serves `import`, `import()`, and `require`. The root is two folders above `src/test/harness/`; a repository file lies under it, outside `node_modules`. The first matching row applies.

| Specifier | Importer | Result |
|---|---|---|
| `server-only` | Any | `data:text/javascript,`, the empty module that Next.js gives server layers (its `next/dist/compiled/server-only` throws) |
| `react` | Repository file | `<root>/node_modules/next/dist/compiled/react/index.js`, Next.js's own React build, which exports `cache` (verified); React 18.3.1 does not, and `src/lib/staff/session.ts`, `src/lib/platform/session.ts`, and the working tree's `src/lib/site/public.ts` import it. Outside a render, `cache(fn)` calls `fn` every time |
| `@/<path>` | Any | `<root>/src/<path>`, then the extension rule (`resolve.test.ts` pins `paths` to `{ "@/*": ["./src/*"] }`) |
| `./…`, `../…` | Repository file | The extension rule |
| `<package>/<subpath>` without extension, the package in `<root>/node_modules` with no `exports` map | Repository file | `<subpath>.js`, else `<subpath>/index.js`: `next/server`, `next/headers`, `next/navigation` (`next@14.2.5` has no `exports` map, and ESM adds no extension) |
| Anything else; other imports inside `node_modules` | | Node.js's default |

The extension rule takes the path as written when it names a file, else `<path>.ts`, else `<path>/index.ts`; a `.tsx` result, or a path that only a `.tsx` file matches, fails with `ERR_HARNESS_TSX: <specifier> from <importer> is a .tsx module, which Node.js type stripping cannot load`. Query strings and fragments stay, so a test can load a second module copy (C2, C4). A `.ts` repository file gets the format hint `module-typescript`; without it Node.js parses each such file as CommonJS first and prints `MODULE_TYPELESS_PACKAGE_JSON` once per process (verified). Paths pass only through `fileURLToPath` and `pathToFileURL`, so `New folder`, `[id]`, and `(group)` work; the repository check ignores letter case on Windows.

**Test marker and environment (R15.10).** Step 3 defines `globalThis[Symbol.for('ecourier.test-harness.v1')]` as `true`, neither writable nor configurable. Step 4 deletes the eight Config_Schema variables, every other `NEXT_PUBLIC_*` name (in upper case on Windows, where names ignore case), `NEXT_RUNTIME`, `NEXT_PHASE`, `VERCEL`, and `VERCEL_ENV` (`src/lib/site/store.ts` makes its file store read-only when `VERCEL` is `1`); sets `NODE_ENV=test` and `TZ=UTC`; and keeps the rest, such as `PATH`, `ECOURIER_TEST_SEED`, `ECOURIER_TEST_ROUTE_HITS_DIR`, and `NODE_TEST_CONTEXT`. Assigning `process.env.TZ` moves the local time of `Date` and the default zone of `Intl` at once, Windows included (verified). Each unit start restores the frozen copy: added names deleted, changed and deleted ones put back, `TZ` assigned again. No test process reads an Env_File: only `next dev`, `next build`, and `next start` load them, and no application module imports `@next/env`. Other values and modes come only through `withTestConfig` (C2). One zone on every machine keeps results equal; `timezone.test.ts` checks that the date code ignores the zone.

**Clock (R15.5).** `clock.ts` replaces `globalThis.Date` and exports:

```ts
export const DEFAULT_INSTANT = '2026-11-11T12:00:00+02:00'; // Wednesday noon, Cairo standard time
export const DEFAULT_EPOCH_MS = 1_794_391_200_000;          // Date.parse(DEFAULT_INSTANT)
export const clock: {
  now(): number;
  set(instant: number | string | Date): void; // rest of the unit; safe-integer ms, or ISO 8601 with Z or an offset
  advance(ms: number): void;                  // set(now() + ms)
  setCairo(local: string): void;              // YYYY-MM-DDTHH:MM[:SS[.mmm]] in Africa/Cairo
};
export function installFixedClock(): void;    // step 5 and each unit start
```

| Aspect | Behavior |
|---|---|
| `new Date()`, `Date.now()`, `Date()` | The fixed instant; it moves only through `set`, `advance`, and `setCairo` |
| Other forms, `Date.parse`, `Date.UTC`, `instanceof Date` | Built-in: the replacement's `prototype` is the built-in `Date.prototype` and its own prototype the built-in `Date`; `next/server` sees the clock (verified on a `maxAge` cookie's `Expires`) |
| Timers, `performance.now()`, `process.hrtime()` | Real, so `--test-timeout` still ends a hanging test (verified); the Repository delay is 0 ms (D10) |
| `setCairo` | Keeps each of +02:00 and +03:00 whose Africa/Cairo reading through `Intl` equals the local time; none (spring gap) or two (autumn overlap) throws |
| Not covered | `Intl.DateTimeFormat` `format()` without a date reads the real clock; `src/` never calls it that way |

The default instant is outside Egyptian summer time (last Friday of April to last Thursday of October since 2023) and after 2026-10-04, the reference week of the Existing_Tests; with Week_Start 2026-11-08, the Seeded_Demo_Data holds the paid week 2026-10-25 and the published week 2026-11-01.

**Seed (R15.7).** `ECOURIER_TEST_SEED` unset or empty gives the default seed `20261111`, and 1 to 10 decimal digits with a value up to 4,294,967,295 give that value. Anything else, such as `-1`, `+7`, ` 7`, `0x10`, `1e3`, `1.5`, or `4294967296`, makes step 7 throw `ECOURIER_TEST_SEED must be a decimal integer from 0 to 4294967295; got "<value>"`, so every Test_File fails to load. README "Scripts" (C12) names the variable, its range and default, and the rerun commands. `Random.forInput(seed, fullName, label, index)` is an sfc32 stream seeded by SplitMix32 from the FNV-1a hash of the four values (first 12 outputs dropped), with `int(min, max)` uniform by rejection, `pick`, `shuffle`, and `fork(label)`. An input thus depends neither on other inputs nor on other tests or their order (R15.6), and the same seed draws it again (R15.8); renaming a test changes its inputs, and raising `runs` keeps the earlier ones.

**Generators.** A `Gen<T>` has `generate(random, { index })` and an optional `show(value)` for failure messages. Besides `constant`, `oneOf`, `frequency`, `array`, `record`, `tuple`, `map`, and `chain`, `gen` has:

| Generator | Values |
|---|---|
| `integer(min, max)`, `piasters(max = 10_000_000)` | Safe integers, the ends and their neighbors with probability 1/8; whole piasters, often 0, 1, 99, 100, and `max` |
| `text({ ranges, minLength, maxLength })`, `digits(length, kind)` | Code points from `RANGES` (lone surrogates only from `RANGES.surrogates`); Western, Arabic-Indic, or Extended Arabic-Indic digits |
| `passwordSample()` | A Password_Sample over the five glossary ranges, a third mixing several |
| `calendarDate`, `weekStart`, `instant`, `hhmm` | Real YYYY-MM-DD dates; Sundays of 2000 to 2099; epoch milliseconds; `00:00` to `23:59` |
| `validWeekInput()` | Exactly the Valid_Week_Inputs |
| `jsonValue`, `jsonOfType(type)` | Any JSON value, all six types within 100 draws; a value of one type |
| `malformedJsonText()` | 13 kinds that `JSON.parse` rejects: empty, whitespace, truncated object or array, unterminated string, trailing comma, single quotes, unquoted key, comment, `NaN`, `undefined`, two values, a raw control character |
| `bodyCaseFor(spec)` | By input index: 0 to 4 invalid JSON of five kinds; 5 to 9 an array, string, number, boolean, and `null`; 10 to 14 an object in which a property of `spec` (what a JSON_Body_Handler reads, with its JSON types) holds another type; then any of these. Twenty inputs meet the quotas of R22.5 |
| `nationalId({ age, gender, governorate })` | Valid national IDs (`egypt.ts`) for an age range at the clock's Cairo_Date |
| `egyptianMobile({ forms })` | One local number as local, `+20`, `0020`, `20`, or 10 bare digits, with spaces, dashes, or brackets, or in Arabic-Indic digits |

**Property runner (R15.8, R15.12).** `property(t, { label = '', runs = 100, kind = 'pure', freshState = false }, gen, check)` awaits `check(value, index)` for `runs` inputs, after `resetState()` when `freshState` is set, and throws before the first when `runs` is below 100, or below 20 for kind `route` or `password` (R15.12). A `route` input without a `callRoute` call, counted in an AsyncLocalStorage scope, fails the property; `password` is declared, not counted. Error responses inside inputs skip the unchecked-response check of `routes.ts`, since R22.4 excludes Property_Tests. The first failing input throws a `PropertyFailure` (`cause`: the check's error) that prints the input through `show`, else `formatInput` (JSON-like, escaped strings; byte arrays over 4,096 bytes as length, SHA-256, and first 64 bytes). Nothing shrinks: the seed and index draw the full input again.

```text
Property "<label, or the test name>" failed at input 37 of 100 (seed 20261111, the default).
Input: {"username":"fx.courier1","password":"Ａb3ﺍ"}
Cause: AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: ...
Run it again with the same inputs:
  PowerShell: $env:ECOURIER_TEST_SEED='20261111'; node --import ./src/test/harness/setup.ts --test --test-name-pattern="<name>" <file>
  sh:         ECOURIER_TEST_SEED=20261111 node --import ./src/test/harness/setup.ts --test --test-name-pattern='<name>' <file>
```

`<name>` is the test name with regular-expression characters escaped, and `<file>` is `t.filePath` relative to the root.

The stores, fixtures, sessions, requests, route calls, Route_Inventory, network guard, and self-tests follow under `#### Stores, fixtures, and route calls`.

#### Stores, fixtures, and route calls

**Stores and reset (R15.11).** After step 8, `state.ts` collects every own property of `globalThis` whose name starts with `__deliveryflow` or `__ecourier` (the prefix of the site store and of the repository context of `3eb5d7f`, which step 8 loads) and every own symbol whose description starts with `ecourier.`, and classifies each value by shape:

| Shape | Globals today | At each unit start |
|---|---|---|
| Plain object whose values are all arrays | `__deliveryflowDbV6` (Repository) | Each array emptied and refilled in place from a fresh clone of its baseline; the object stays, since `repository.ts` holds it in a constant |
| `Map` | `__deliveryflowLimitsV1` (rate limits) | Cleared and refilled from a fresh clone |
| `{ files: Map, totalBytes }` | `__deliveryflowFilesV1` (documents) | `files` cleared and refilled, `totalBytes` set back |
| `{ document, leads, queue }` | `__ecourierSiteStoreV1` (`site/store.ts`) | `document` and `leads` set to `null`, `queue` to a resolved promise, and step 8's temporary working directory emptied, since the store keeps `.data/site/` there |
| Cached key (`Buffer`) or promise (`Promise`, `null`) | `__deliveryflowSigningKeyV1` (C4), `__deliveryflowBootstrapV1` | Key deleted, so the next call creates it again; promise set to `null` |
| AsyncLocalStorage holder or instance | `ecourier.request-context.v1` (C5), `ecourier.log-sink.v1` (C8), `__ecourierRepositoryContextV1` (`src/lib/repositoryState.ts`, used only with the Data_Source `supabase`) | Nothing: a scope ends with its callback |
| Config_Accessor state | `ecourier.config.v1` (C2) | Snapshot cleared, so the next read takes the restored environment; its test scopes need nothing |
| `WeakSet` | `ecourier.startup-guard.v1` (C3) | Nothing: each unit reads a new snapshot object |
| Array | `ecourier.invalid-error-responses.v1` (C6) | Emptied |
| `true` | `ecourier.test-harness.v1`, the Test marker | Nothing |

The baseline is a `structuredClone` of the first three rows, taken once after step 8, and every restore uses a fresh clone, so no test can alter it (the site store holds a promise, which cannot be cloned, so it is reset by rule). A global of any other shape fails every Test_File at step 8 with a message that names it, and a global of the first three shapes first seen after step 8, which has no baseline, fails the unit in which it appears, so a store that another spec adds is noticed (`state.test.ts`). `resetState()` repeats the reset inside a unit; `property()` calls it before each input when `freshState` is set.

**Fixtures.** The builders of `fixtures.ts` are synchronous: they write records straight into the stores that `state.ts` found, without the Repository delay or any route check, and return deep-frozen copies. IDs are `fx-<kind>-<n>`, with `n` counted per kind from 1 in each unit and again after each `resetState()`, and times come from the clock, so a record repeats on every run apart from password salts and file IDs. Staff_Members, Platform_Operators, and portal accounts share `FIXTURE_PASSWORD` (`Fixture-Pass-2026`), hashed with `hashPassword` once per process because scrypt is slow by design.

| Builder | Record |
|---|---|
| `vendor()` | An Unrestricted_Vendor at every clock reading: `subscription_status` `active` with `subscription_ends_at` `null`, so `effectiveStatus` stays `active`; a VendorSubscription at price 0 on `fx-plan-1`, a plan added on the unit's first call whose `entitlements`, built from `ENTITLEMENTS`, set every feature to `true` and every limit to `null`; no entitlement override. Slug and email from `n`, other fields as on `v-001` |
| `staff(vendor, role = 'supervisor_full', { pendingPassword = false, active = true })` | Email `fx.staff<n>@fixture.test`, not the owner; the options set `must_change_password` and `is_active` |
| `operator(role = 'super_admin', { pendingPassword, active })` | Email `fx.operator<n>@fixture.test`, options as for `staff` |
| `zone(vendor)`, `project(vendor)`, `branch(project, { zone })`, `service(vendor)` | Active; the project's `default_terms` pass `assertPayTerms`, the branch has no `terms_override`, the service costs 2,500 piasters a week |
| `applicant(vendor, overrides)` | Status `new`, code `#FX-<n>`, the tracking password `1234` as a Stored_Hash, made once per process with `hashPassword`, as `src/lib/mockData.ts` does since `3eb5d7f`, vehicle `motorcycle`, mobile `012` followed by `n` in 8 digits, and a national ID with a correct check digit, governorate `88`, and a birth date 25 years before the clock's Cairo_Date (28 February for 29 February); `birth_date`, `gender`, and `governorate_code` come from `parseNationalId`. Seeded applicants have `010` numbers and other governorates, so none collides. `overrides` merge last |
| `courier(branch, overrides)` | An `applicant()` of the branch's Vendor, `activated`, with that Branch_Assignment |
| `portalAccount(applicant)` | Username `fx.courier<n>` (it matches `USERNAME_PATTERN`) and the fixture hash; returns `{ username, password }` |
| `note(applicant, author, { isPublic = false })` | A note by the Staff_Member `author` |
| `document(applicant, type = 'national_id_front')` | A real sample file of `files.ts` stored with `putFile` (its UUID is the one ID without `fx-`), and `documents[type]` with the date its Document_Date_Rule needs: issued on the Cairo_Date, or expiring a year after it |
| `payslip(courier, { weekStart, status = 'draft', days })` | `terms_snapshot` is the Branch_Assignment's current terms, and `result` comes from `calculatePayslip` with `days` (default 20 day orders on Sunday to Thursday), `EMPTY_EXTRAS`, and the fees of the courier's Service_Subscriptions covering the week; `published` sets `published_at`, and `paid` also `payout.paid_at` and a reference |
| `subscription(applicant, service, { startedWeek, endedWeek = null })` | A Service_Subscription |
| `vendorState(vendor, state)` | Sets the stored subscription fields of the Vendor: `'suspended'` (`subscription_status` `suspended`), `'trial_ended'` (`subscription_status` `trial` and `trial_ends_at` at the clock, so `effectiveStatus` gives `expired`, R24.12), or `'operating'` (the fields of `vendor()` again) |
| `entitlementOverride(vendor, key, value)` | An `EntitlementOverride` in force (`expires_at` null, reason `fixture`), so `resolveEntitlements` gives `value` for `key`: `false` for a feature, or a number for a limit |
| `scene()` | A `vendor()` with a zone, project, branch in the zone, service, `supervisor_full` Staff_Member, `new` applicant, and courier of the branch with a portal account, returned as one frozen object |

`weekStart` and `startedWeek` default to the Week_Start of the clock's Cairo_Date. `SEEDED` holds the fixed parts of the Seeded_Demo_Data: vendor `v-001` (slug `fast-delivery`, plan `pl-growth`, on trial until 2026-11-16 12:00 Cairo time, 5 days after the default instant), applicants `a-001` to `a-018` with codes `#AMZ-1001` to `#AMZ-1018`, the portal account `amz1014` / `demo1234`, the five Staff_Members of the Glossary (password `demo1234`), the paid week 2026-10-25, and the published week 2026-11-01. Past that trial end `v-001` is expired, so tests that need an Unrestricted_Vendor call `vendor()`. `TEST_APP_SECRET` is `fx-test-app-secret-0123456789abcdefghijklmn`, 43 printable ASCII characters without a space, so valid by R2.2; tests pass it through `withTestConfig`, since step 4 removes `APP_SECRET`.

**Sessions.** `sessions.ts` returns, per Session_Guard, the request headers that carry a valid cookie or token: `sessions.portal(account)`, `sessions.tracking(applicant)`, `sessions.staff(member)`, `sessions.operator(operator)`, and `sessions.support(operator, vendor)`. Each signs through the Signing_Module (C4) with the key in use at the call, so a test that sets `APP_SECRET` with `withTestConfig` builds the session and calls the route inside the same scope. Options build the variants: `{ tamper: 'signature' }` (a wrong signature), `{ issuedAt }` (an issue time whose Expiry_Time has passed gives an expired token), and `{ passwordHash }` (a token for an older hash, as after a password change or reset). A deactivated or removed account comes from the fixture options (such as `active: false`) or by deleting the record.

**Requests.** `requests.ts` builds headers, bodies, and Bare_Requests. Headers: `headers.sameOrigin()` (Origin and Host equal), `headers.sameOriginByFetchMetadata()` (no Origin, `Sec-Fetch-Site: same-origin`), `headers.forwardedHost()` (with `X-Forwarded-Host`), and the cross-site variants of the Request_Guard (foreign Origin, `null` Origin, no Origin with `Sec-Fetch-Site: cross-site`, and so on). Bodies: `body.json(value)`, `body.text(raw)`, `body.malformed(kind)` (a kind of `malformedJsonText()`), `body.multipart(parts)` (fields, and files of `files.ts`), `body.oversize(limit, { by: 'content-length' | 'stream' })` (`limit + 1` bytes, declared in `Content-Length` or streamed without it, R15.2), and `body.multipartWithoutBoundary()`. `requests.bare(row)` is the Bare_Request of a Route_Inventory row: its method, `headers.sameOrigin()`, each route parameter `fx-missing-<n>` (numbered in path order), and no query string, cookie, `authorization` header, or body.

**Route calls.** `callRoute({ row, request, params })`, or `{ file, method }` in place of `row`, imports the Route_File through the resolve hook and calls the wrapped handler in-process with the request and `{ params }`, with no server, port, or middleware (R15.2). It appends the route-hit line of C12 when `ECOURIER_TEST_ROUTE_HITS_DIR` is set, captures the Error_Log_Entries through `withServerLogSink` (C8), fails the test when the call left an InvalidErrorResponse record (C6, R7.18), and returns the status, headers, cookies (parsed `Set-Cookie`), the parsed body (JSON, else text), and the log lines. `expectError(result, { status, error, code, field })` asserts R22.4 (the status, `error`, `code`, `field` or its absence, `request_id` equal to the `x-request-id` header, no other property) and marks the response checked. An error response (400 to 599) of a Pinned_Route_Handler that no `expectError` checked fails its unit at the unit end, except inside `property()`.

**Route_Inventory.** `routeInventory(root)` in `route-inventory.ts` parses every Route_File with `ts.createSourceFile` of the installed `typescript` and returns a row per exported HTTP method, declared as a function or a `const`: `{ method, path, file, pinned, guard, readsJson, readsMultipart }`. `path` comes from the file location, `[id]` kept and route groups dropped; `pinned` follows the Glossary rule (the four named handlers and the prefixes `/api/portal/`, `/api/applicants/[id]/`, and `/api/payroll/`); `guard` is `'staff'` when the handler calls `requireStaff` or `requireStaffApplicant`, directly or through a function of its file, `'operator'` for `requireAdmin` or `requireAdminTenant`, else `null`, so the Session_Guarded_Handlers are the rows with a guard; `readsJson` and `readsMultipart` mark calls, found the same way, to the C9 readers (`readJson` or `readJsonObject`; `readMultipartForm`). It imports only `node:` modules and `typescript` (C12) and is the single source of the route lists in C12 and C15.

**Network guard, children, and labels.** `network-guard.ts`, installed at step 6, lets only loopback connections and lookups through (`localhost`, `127.0.0.0/8`, `::1`); any other connection or DNS lookup is refused and recorded, and the record fails the unit at its end even if the code swallows the error (R15.3). `childNodeArgs(kind)` (`children.ts`) gives the `--import` arguments for child `node` processes: the full harness, or only `resolve.ts`, without the Test marker. `knownWeak(task, description)` (`names.ts`) builds `KNOWN-WEAK(Task <n>) <description>`, or `KNOWN-WEAK(unplanned) <description>` for `'unplanned'`, and throws for Task 1 or a task outside 2 to 18; `KNOWN_WEAK_LABEL` is its pattern (R22.7).

**Criterion → mechanism (Requirement 15).**

| Criterion | Mechanism in C14 |
|---|---|
| R15.1 Loading | Module resolution; `route-loading.test.ts` |
| R15.2 In-process calls | Route calls, with `body.multipart` and `body.oversize(limit, { by: 'stream' })` |
| R15.3 No network, Supabase, or browser | Network guard; step 4 removes every `NEXT_PUBLIC_*` name, so the Data_Source is `mock`; no test starts a browser |
| R15.4 Same results | Fixtures: `fx-` IDs and clock times, independent of the random Seeded_Demo_Data (`SEEDED` holds only its fixed parts); `expectError` compares `request_id` with `x-request-id`; the clock and the seed |
| R15.5 Fixed clock | Clock, installed at step 5, before step 8 generates the Seeded_Demo_Data |
| R15.6 Any subset or order | Test units: each start restores the environment, clock, and stores, and the store helpers throw while units overlap; `Random.forInput` |
| R15.7 Seed | Seed (`ECOURIER_TEST_SEED`, default `20261111`) |
| R15.8 Failure message | Property runner: `PropertyFailure` with seed, input index, input, and rerun commands |
| R15.9 Existing_Tests | Their files unchanged apart from `runtime.test.ts`, which C4 rewrites; `test` and `test:payroll` run them (C12); the default instant lies after their reference week 2026-10-04 |
| R15.10 Platform, zone, environment | Test marker and environment: step 4, the frozen copy, `TZ=UTC`, no Env_File, Windows paths and names; `timezone.test.ts` |
| R15.11 Fresh state | Stores and reset; `state.test.ts` |
| R15.13 Data_Source `mock` | Step 4 deletes `NEXT_PUBLIC_DATA_SOURCE` and the Supabase_Variables, and `dataSource()` reads the snapshot or a test scope; `state.test.ts` checks at each unit start that `usesSupabaseDataSource()` is false and that no Supabase client was created |
| R15.14 Network refusal | `network-guard.ts` refuses connections and lookups outside `localhost`, `127.0.0.0/8`, and `::1` with an error that names the host, and the unit fails; `network-guard.test.ts` covers `net`, `tls`, `http`, `https`, `fetch`, and `dns.lookup` |
| R15.12 Minimum inputs | Property runner: `runs` at least 100, or 20 for kind `route` or `password` |

**Self-tests.** A check that a unit fails runs a small Test_File in a child `node --test` process with `childNodeArgs`.

| `src/test/harness/__tests__/` | Category | Checks |
|---|---|---|
| `resolve.test.ts` | unit | Each resolution row, the `paths` pin, `ERR_HARNESS_TSX`, query strings, paths with a space, `[id]`, or `(group)`, no `MODULE_TYPELESS_PACKAGE_JSON` |
| `environment.test.ts` | unit | Step 4's deletions and values; a unit start restores added, changed, and deleted names |
| `timezone.test.ts` | unit | The date code gives equal results under `TZ` UTC, Africa/Cairo, and America/New_York |
| `clock.test.ts` | unit | Fixed instant, `set`, `advance`, `setCairo` (gap and overlap throw), `instanceof Date`, a `next/server` cookie's `Expires`, real timers |
| `random.test.ts` | unit | Seed parsing; `forInput` repeats per seed and ignores other inputs |
| `generators.test.ts` | unit | Ranges; each `malformedJsonText()` kind fails `JSON.parse`; the R22.5 quotas of `bodyCaseFor` in 20 inputs |
| `property.test.ts` | unit | R15.12 minimums, the `route` count, `freshState`, the failure message |
| `state.test.ts` | integration | Store discovery, in-place reset, an unknown shape fails, a late store fails its unit, overlapping units throw, no file or Failure_Limiter entry in the baseline |
| `fixtures.test.ts` | integration | The Repository returns each record; `vendor()` passes `effectiveStatus` and `resolveEntitlements` as an Unrestricted_Vendor; IDs repeat per unit |
| `sessions.test.ts` | security | Each session passes its Session_Guard; a tampered, expired, or older-hash token and a deactivated account are refused; the `withTestConfig` key signs |
| `requests.test.ts` | security | Same-origin forms pass the Request_Guard, cross-site variants fail it; body sizes and headers; Bare_Request fields |
| `routes.test.ts` | integration | Hit lines, `expectError`, an unchecked error response fails its unit, an InvalidErrorResponse record fails the call, log lines |
| `route-inventory.test.ts` | unit | Rows of a temporary tree; the real tree's pinned rows |
| `network-guard.test.ts` | unit | Loopback passes; another connection or lookup fails the unit, also when swallowed |
| `names.test.ts` | unit | `knownWeak` labels and throws; `KNOWN_WEAK_LABEL` matches its labels |
| `route-loading.test.ts` | integration | Every Route_File loads under the harness (R15.1) |

### C15. Test suites (Requirements 16 to 24)

**Responsibility.** Pin the stable modules and the Pinned_Route_Handlers with Characterization_Tests (R16 to R21, R23, R24), check every Route_Handler of the Route_Inventory without exact pins (R22.1 to R22.3), and label each pinned Known_Weak_Behavior (R22.7), all on C14: Route_Tests go through `callRoute`, fixtures, and sessions, and Property_Tests through the property runner (R15.12). The only production change of C15 is BC6 in `src/lib/security/password.ts` (R18.4).

#### Test_File layout

Module tests sit in a `__tests__` folder beside their module; Route_Tests are in `src/test/routes/`, one file per area. Each new file's `// @test-category` line (C12) follows R13.5's precedence: security when a test pins a result of the Password_Module, the Signing_Module (session tokens included), the configuration, the Request_Guard (cross-site refusals, body-size limits), or the Failure_Limiter (blocks), or checks an error answer for leaks; else integration when it calls Route_Handlers or Repository-backed modules; else unit. So most route files are security; the `Route_Tests (C15)` rows of C6, C7, and C9 give the kind of test, not the category.

| Path | Category | C | Requirements |
|---|---|---|---|
| The 14 Test_Files of the Baseline_Commit, unchanged (Existing_Tests) | 3 security, 11 unit (C12) | — | R15.9; R16.8 in `engine.test.ts` |
| `src/lib/__tests__/money-properties.test.ts` | unit | C15 | R16.9 to R16.12 |
| `src/lib/config/__tests__/{accessor,accessor-process,consumers,schema,startup-guard,startup-report,validator}.test.ts` | security | C2, C3 | R2.1 to R2.17, R2.21, R2.23 to R2.26, R3.2 to R3.14, R3.16, R3.18, R3.19, R4.2 to R4.5, R4.7, R4.9 to R4.13 |
| `src/lib/http/__tests__/body-readers.test.ts` | security | C9 | R7.7, R7.8, R11.1 to R11.4 |
| `src/lib/http/__tests__/envelope.test.ts` | security | C6 | R7.1 to R7.3, R7.6 to R7.10, R7.15, R7.17, R10.1 to R10.4 |
| `src/lib/http/__tests__/error-codes.test.ts` | unit | C6 | R7.4, R7.5 |
| `src/lib/http/__tests__/log.test.ts` | security | C8 | R8.4, R8.5, R9.1, R9.3 to R9.5 |
| `src/lib/http/__tests__/request-context.test.ts` | unit | C5 | R6.1 to R6.4, R6.9 |
| `src/lib/http/__tests__/request-guards.test.ts` | security | C15 | R18.10, R18.11, R18.14 |
| `src/lib/http/__tests__/route-wrapper.test.ts` | security | C7 | R6.3, R6.5 to R6.9, R8.1 to R8.3, R8.6, R9.2, R9.6 |
| `src/lib/payroll/__tests__/engine-properties.test.ts` | unit | C15 | R16.1 to R16.7, R16.13 to R16.15 |
| `src/lib/portal/__tests__/data.test.ts` | integration | C15 | R17.28, R17.29 |
| `src/lib/portal/__tests__/subscriptions.test.ts` | integration | C15 | R21.1 to R21.3 |
| `src/lib/security/__tests__/password-properties.test.ts` | security | C15 | R18.1 to R18.9, R18.13 |
| `src/lib/security/__tests__/rate-limit.test.ts` | security | C15 | R18.12, R18.15 |
| `src/lib/security/__tests__/signing-{exports,properties,reference}.test.ts` | security | C4 | R5.1 to R5.10 |
| `src/lib/uploads/__tests__/process.test.ts` | unit | C9 | R15.1 |
| `src/test/harness/__tests__/{clock,environment,generators,names,network-guard,property,random,resolve,route-inventory,timezone}.test.ts` | unit | C14 | R15.1, R15.3, R15.5 to R15.8, R15.10, R15.12, R22.5, R22.7 |
| `src/test/harness/__tests__/{fixtures,route-loading,routes,state}.test.ts` | integration | C14 | R7.18, R15.1, R15.2, R15.4, R15.6, R15.11, R22.4 |
| `src/test/harness/__tests__/{requests,sessions}.test.ts` | security | C14 | R15.2, R15.4 |
| `src/test/routes/access-control.test.ts` | security | C15 | R23.1 to R23.9 |
| `src/test/routes/applicant-management.test.ts` | security | C15 | R19.28 to R19.35 |
| `src/test/routes/applications.test.ts` | security | C15 | R19.1 to R19.18 |
| `src/test/routes/generic-checks.test.ts` | security | C15 | R7.12, R7.16, R7.18, R22.2, R22.3 |
| `src/test/routes/malformed-bodies.test.ts` | integration | C15 | R11.1 to R11.7, R22.5, R22.6 |
| `src/test/routes/payroll-week-save.test.ts` | integration | C15 | R17.13, R17.16 to R17.24, R17.27, R17.30 |
| `src/test/routes/payroll.test.ts` | integration | C15 | R17.1 to R17.16, R17.25 to R17.27, R17.30 |
| `src/test/routes/portal-subscriptions.test.ts` | security | C15 | R21.4 to R21.15 |
| `src/test/routes/portal.test.ts` | security | C15 | R20.1 to R20.5, R20.8 to R20.13, R20.15 to R20.18 |
| `src/test/routes/rate-limits.test.ts` | security | C15 | R19.23, R20.6, R20.7, R20.14 |
| `src/test/routes/tenant-plan.test.ts` | security | C15 | R24.1 to R24.12 |
| `src/test/routes/tracking.test.ts` | security | C15 | R19.3, R19.4, R19.19 to R19.22, R19.24 to R19.27 |
| `src/test/scripts/{child-env,env-files,start-cases}.test.ts` | security | C12, C13 | R12.19, R13.14, R14.5 to R14.9, R14.11 |
| `src/test/scripts/{npm-scripts,processes,run-tests,test-files}.test.ts` | unit | C12, C13 | R13.1 to R13.9, R13.11, R13.13, R14.8, R22.1 |
| `src/test/static/body-reads.test.ts` | unit | C9 | R11.8 |
| `src/test/static/ci-workflow.test.ts` | security | C11 | R1.4, R12.1 to R12.6, R12.12 to R12.15, R12.18 to R12.20 |
| `src/test/static/client-boundary.test.ts` | security | C2 | R4.6 |
| `src/test/static/engine-check.test.ts` | unit | C1 | R1.3, R1.6 |
| `src/test/static/env-access.test.ts` | security | C2 | R4.1, R4.8 |
| `src/test/static/env-example.test.ts` | security | C2 | R2.18, R2.19, R2.22, R3.8 |
| `src/test/static/error-code-usage.test.ts` | unit | C6 | R7.11, R7.12, R7.16, R10.7 |
| `src/test/static/known-weak-labels.test.ts` | unit | C15 | R22.7 |
| `src/test/static/log-writers.test.ts` | security | C8 | R6.8 |
| `src/test/static/readme.test.ts` | unit | C1, C2, C6, C11, C12 | R1.5, R2.20, R7.14, R12.17, C12's "Scripts" |
| `src/test/static/route-files.test.ts` | unit | C7 | R6.5, R7.10, R7.13, R8.1 |
| `src/test/static/secure-flags.test.ts` | security | C10 | R23.10 |
| `src/test/static/toolchain.test.ts` | unit | C1 | R1.1, R1.2, R1.7, R1.8 |
| `src/test/static/ui-consumers.test.ts` | unit | C6 | R10.8 |

Not listed: the four working-tree Test_Files of other specs, which C12 classifies.

#### Generic checks over the Route_Inventory (R22.1 to R22.3)

`generic-checks.test.ts` calls `routeInventory(root)` at load and declares one test per row, named `<METHOD> <path> answers a Bare_Request`; the rows come from the Route_Files at run time, so a Route_File added later gets these tests without an edit. Each test sends the requests below through `callRoute`. `state.ts` (C14) also exports `captureState()` (clones of the Repository, rate-limit, and document stores, and the SHA-256 of each file under step 8's working directory) and `stateDiff(before)`, which names the first change.

| Request | Rows | The test fails, naming `<METHOD> <path>`, when |
|---|---|---|
| `requests.bare(row)` | All | The status is outside 200 to 499 (for `GET /api/health`, is not 503 `unavailable`); `x-request-id` is not one UUID v4 (R6.2; two joined values fail); or, on a JSON_API_Route (all but `GET /api/files/[fileId]`), a 4xx body is not an Error_Envelope with a `code` that passes `isErrorCode` and a `request_id` equal to the header, or has the code `forbidden_origin` (R22.2, R7.18) |
| The same | With a `guard` | A 2xx status, or a change in `stateDiff` (R22.3) |
| The Bare_Request with each cross-site header variant of `requests.ts` | Method neither GET nor HEAD | Not 403 `forbidden_origin`, or a state change (R7.12). `NO_ORIGIN_CHECK` lists `POST /api/track`, which checks no origin (R19.3 omits it), so its variants get its Bare_Request answer; a new handler without the check fails until listed |
| The Bare_Request with a session of the row's guard whose one-time password is pending | With a `guard`, except `POST /api/staff/password` and `POST /api/admin/password` | Not 403 `password_change_required`, or a state change (R7.16, as C6 states) |

R22.4 applies to the Pinned_Route_Handlers, so their error answers are checked exactly: by `expectError` against `BARE_ANSWERS` (per Pinned_Route_Handler, the answer that C10's check order gives a Bare_Request; a missing entry fails) or the fixed messages of R7.12 and R7.16, and by status and text for the plain-text `GET /api/files/[fileId]`.

Documented exception: `GET /api/payroll/payslips` answers 400 `applicantId مطلوب` before its Staff_Guard runs (R23.3), with or without a pending one-time password; still 4xx and changing nothing, so R22.3 holds, and the last row exempts it.

R22.1 is checked after `npm test`: `callRoute` appends a route-hit line per response, and `run-tests.mjs` names each Pinned_Route_Handler that no Route_Test answered with 2xx (C12). Bare_Requests get 2xx only from unguarded rows such as `POST /api/portal/logout`; the area files supply the rest.

#### KNOWN-WEAK labels (R22.7)

At `888d1e5`, no Known_Weak_Behavior is pinned, so `KNOWN_WEAK_TABLE` is empty. `3eb5d7f` stores the Tracking_Password as a Stored_Hash, which turns the former KW-01 into the plain characterization of R19.18, and D16 drops the former KW-02 (Failure_Limiter restarts). A table row, with ID, criterion, behavior, label, Test_File, and status, is added together with its labeled test when the user labels a candidate below.

Each test is named `knownWeak(<task>, '[KW-nn] <behavior>')` (C14). `known-weak-labels.test.ts` keeps this table as `KNOWN_WEAK_TABLE`, parses each Test_File that `scripts/lib/test-files.mjs` discovers with `ts.createSourceFile`, and reads the calls of `test`, `it`, `describe`, and `suite` from `node:test` (aliases, `.skip`, `.todo`, `.only`, and `t.test` included). It fails, naming file and line, when:

- a test name contains `KNOWN-WEAK` other than through a `knownWeak(…)` call;
- a `knownWeak` call's task is not a literal from 2 to 18 or `'unplanned'`, its description not a string literal starting with `[KW-<two digits>] `, or its name not matched by `KNOWN_WEAK_LABEL`;
- a labeled test, or a suite around it, uses `.skip`, `.todo`, a `skip` or `todo` option, or a `skip()` or `todo()` call on its test context;
- a table row has no labeled test or several, or one in another file or with another task; or a labeled test names an ID that the table lacks.

Fixtures cover each rejected form. Candidates for the closing section, which the requirements do not pin (pinning one adds a row, a test, and a task):

- The portal API routes ignore a pending one-time password: only `requirePortalPage` checks `portal_must_change_password`, not `readPortalApplicant`, so `PATCH /api/portal/payout-method` and `/api/portal/subscriptions` work before the change.
- `PATCH /api/applicants/[id]/supervisor` clears the supervisor for any JSON object without a non-empty string `supervisorId`, such as `{}` or `{"supervisorId": 5}`, not only for `null`.
- `clientIp` takes the first `X-Forwarded-For` entry, which a client can set on a self-hosted `next start`, so the client picks its own key for the per-IP limits (R19.23, R20.7). On Vercel the platform overwrites `X-Forwarded-For` and drops external values to prevent IP spoofing ([Vercel request headers](https://vercel.com/docs/headers/request-headers)), so production on Vercel is not affected.
- Portal_Users who are not `activated` can sign in: `canUsePortal` refuses only `rejected` Applicants and those without a portal account.
- `POST /api/track/documents` does not check the tenant state: a Tracking_Session token issued before a suspension keeps working for its 2 hours, while `POST /api/track` refuses new ones (R24.2).

#### Tests for Requirement 16: payroll calculation and money

Unit tests of two pure modules, without fixtures, stores, or configuration. Each row is one `test()` named after its criterion, with one `property()` of kind `pure` unless it says example. `engine-properties` is `src/lib/payroll/__tests__/engine-properties.test.ts`, `money-properties` is `src/lib/__tests__/money-properties.test.ts`, and "the model" is the reference model below.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R16.1 | `engine-properties` | `net_piasters === gross_piasters - deductions_piasters`; shape 3 gives nets below 0 | property, `validWeekInput()`, 100 | — |
| R16.2 | `engine-properties` | Gross and deduction total equal the sums of the `earning` and the `deduction` line amounts | property, `validWeekInput()`, 100 | — |
| R16.3 | `engine-properties` | `days` holds the model's 7 dates in order, each with its entry's orders, else 0 and 0 | property, `validWeekInput()`, 100 | — |
| R16.4 | `engine-properties` | `worked` exactly when day plus night orders are at least 1; `worked_days` counts those days | property, `validWeekInput()`, 100 | — |
| R16.5 | `engine-properties` | `Number.isSafeInteger` for gross, deduction total, net, every line amount, and every day's four amounts | property, `validWeekInput()`, 100 | — |
| R16.6 | `engine-properties` | The input, its `structuredClone`, and a copy with its day entries shuffled give `deepStrictEqual` results | property, `validWeekInput()`, 100 | — |
| R16.7 | `engine-properties` | `assert.throws(() => calculatePayslip(input), RangeError)` | property, `invalidWeekInput`, 102 (6 per kind) | — |
| R16.8 | `engine.test.ts` | The existing `calculatePayslip › matches the reference case: net 4,648 EGP` | example | None; the file stays byte-identical (R15.9) |
| R16.9 | `money-properties` | `parseEgpToPiasters(piastersToInput(n)) === n` | property, `amountPiasters(1, 10 ** 12)`, 100 | — |
| R16.10 | `money-properties` | `parseEgpToPiasters(formatPiastersFigure(n)) === n` | property, `amountPiasters(0, 10 ** 12)`, 100 | — |
| R16.11 | `money-properties` | `piastersToInput(0) === ''` | example | — |
| R16.12 | `money-properties` | The result is `null`; boundary pair: a valid text of n piasters gives n with maximum n and `null` with maximum n - 1 | property, `invalidMoneyText`, 120 (20 per kind) | — |
| R16.13 | `engine-properties` | Each day's `daily_piasters`, `day_orders_piasters`, `night_orders_piasters`, and `total_piasters` equal the model's | property, `validWeekInput()`, 100 | — |
| R16.14 | `engine-properties` | Gross is the 7 day totals plus the five extras; deduction total is the service fees plus the manual deductions | property, `validWeekInput()`, 100 | — |
| R16.15 | `engine-properties` | `exceptions` deep-equals the model's list | property, `validWeekInput()`, 100 | — |

**`validWeekInput()` (C14).** Each draw is a Valid_Week_Input, which `generators.test.ts` checks: a `weekStart()` Sunday of 2000 to 2099, 0 to 7 entries on distinct dates in random order with 0 to 200 orders each, amounts from `piasters()` (0, 1, 99, 100, and 10,000,000 often), `hhmm()` times, 0 to 10 service fees and 0 to 10 manual deductions, and `text()` labels of 0 to 30 code units, blank included. The input index mod 8 sets a shape: 0, no Pay_Terms; 1, Pay_Terms that pay nothing; 2, no worked day; 3, Pay_Terms amounts and extras from `piasters(1_000)`, at most 20 orders per count, and one deduction of `integer(300_000, 10_000_000)`, so the gross is at most 292,000 and the net below 0; 4, every count and amount at its maximum (gross 28,120,000,000 piasters, the largest totals for R16.5); 5 to 7, unconstrained. Each Payslip_Exception thus appears in at least 12 of 100 inputs.

**Reference model.** About 30 lines in `engine-properties` recompute the result with integer `+` and `*` only: the 7 dates through the built-in `Date.UTC`, each day's three pay amounts and total (night orders at the day-order rate when night pay is off; every rate 0 without Pay_Terms), the gross, the deduction total, and the exceptions in R16.15 order. It shares no code with `engine.ts`, so R16.3 also checks the engine's date helpers.

**`invalidWeekInput` (R16.7).** A Valid_Week_Input with one change, the kind by input index mod 17: a Week_Start badly written (`2026-1-4`, `2026/01/04`, ` 2026-01-04`, empty), not in the calendar (29 February of a common year, 31 April, month 13), or not a Sunday; a day-entry date of those two kinds, 1 to 400 days outside the week, or repeating another entry's date; a negative integer, a fraction, `NaN`, `Infinity`, `2 ** 53`, or the string `'5'` in one of 8 places (day orders, night orders, the three Pay_Terms amounts with night pay on or off, an extra, a service fee, a manual deduction); or a day-window start or end of `24:00`, `8:00`, `08:60`, `08:00:00`, empty, or Arabic-Indic digits.

**Money generators.** `amountPiasters(min, max)` draws half from `integer(min, max)`, a quarter whole pounds, and a quarter amounts ending in 01, 05, 10, 50, or 99 piasters, where floating-point parsing fails (`Math.trunc(parseFloat('0.29') * 100)` is 28). `invalidMoneyText`, by input index mod 6: empty or only whitespace (U+00A0 and U+3000 included); a valid text with a `-` inserted; a valid text with a Latin, Arabic, or full-width letter inserted, `e` included; 13 to 20 digits before the point, with leading zeros, commas, or Arabic-Indic digits; 3 to 6 digits after `.` or `٫`; or a valid text of n ≥ 1 piasters with a maximum of `integer(0, n - 1)`. Valid texts come from `piastersToInput` and `formatPiastersFigure`, a third rewritten in Arabic-Indic digits.

**R16.8.** The existing reference case already asserts the gross of 469,800, the deduction total of 5,000, the net of 464,800, and no exception. R15.9 keeps `engine.test.ts` byte-identical, so every new engine test goes in `engine-properties`.

#### Tests for Requirement 17: payslip lifecycle and week saving

`payroll` is `src/test/routes/payroll.test.ts`, `week-save` is `src/test/routes/payroll-week-save.test.ts`, and `data` is `src/lib/portal/__tests__/data.test.ts`. Setup terms: Scene is `fixtures.scene()`, an Unrestricted_Vendor with a `supervisor_full` Staff_Member (C14); every Route_Test sends `sessions.staff(scene.staff)` with `headers.sameOrigin()` (R17.30). W is the Week_Start of the clock's Cairo_Date (`2026-11-08`); `slip(status)` is `fixtures.payslip(scene.courier, { weekStart: W, status })`; `t+` is `clock.advance(60_000)` before the request. Route properties have kind `route` and `freshState: true`. Refusals by the Staff_Guard and another Vendor's records are tested in `access-control.test.ts` (R23).

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R17.1 | `payroll` | `publish`: 200, `published`, `published_at` at the clock, `updated_after_publish_at` null | example, 8: draft, stale × 4 subsets of `NO_WORKED_DAYS`, `NEGATIVE_NET` | Stale: published, recalculated after `t+`; `t+` |
| R17.2 | `payroll` | `publish`: 409 for paid; with zero terms, for draft, published, and paid (paid message) | example, 4 | Zero terms: a branch `terms_override` paying nothing (`MISSING_TERMS`) |
| R17.3 | `payroll` | `unpublish`: 200, `draft`, both times null | example | Stale `slip` |
| R17.4 | `payroll` | `unpublish` of draft and paid: 409 | example, 2 | — |
| R17.5 | `payroll` | `pay` per the payout model: 200, `paid`, its `payout`, `paid_at` at the clock | property, `payCase`, 60 | Stored details, published `slip`, Courier details by `updateApplicantWork`; `t+` |
| R17.6 | `payroll` | `pay` of draft or paid: 409, payout fields from `payCase`, `jsonValue()` | property, 20 | — |
| R17.7 | `payroll` | 400 `method`; also stored `instapay` over the Courier's later `cash`, request `'crypto'` over a valid stored one (400), `method: null` skipped | R17.5 property; example, 3 | As R17.5 |
| R17.8 | `payroll` | 400 `account`; also request `'  '` over a stored account (400), `account: 5` falls back to it, stored `''` over the Courier's (400) | R17.5 property; example, 3 | As R17.5 |
| R17.9 | `payroll` | `reopen` per the reason model: 200, `published`, no reference or `paid_at`, method and account kept, `updated_after_publish_at` at the clock | property, `reasonCase`, 40 | Paid `slip`; `t+` |
| R17.10 | `payroll` | `reopen` of draft or published: 409, `reason` from `reasonCase` | property, 20 | — |
| R17.11 | `payroll` | 400 `reason` | R17.9 property | — |
| R17.12 | `payroll` | `action` deleted or `Publish`, `pay `, `''`, a number, `null`, an array, an object: 400 `validation_failed`, no field | property, `jsonOfType('object')`, 20 | `slip`, random status |
| R17.13 | `payroll`, `week-save` | 404 for an unknown Payslip ID (`DELETE`; `PATCH` with `jsonValue()`, `malformedJsonText()`, valid actions) or `applicant_id` in a valid week body | property, 20 per file | IDs: `text()`, 0 to 80 code units, printable ASCII and Arabic, not a record's |
| R17.14 | `payroll` | `DELETE` of a draft: 200 `{ ok: true }`; `getPayslipById` gives null | example | — |
| R17.15 | `payroll` | `DELETE` of published and paid: 409 | example, 2 | — |
| R17.16 | `payroll`, `week-save` | Exactly one new note per success, not public, its message with `weekLabel(W)` | example, 7: the 4 actions, republish, create, published recalculation | — |
| R17.17 | `week-save` | Create: 201 draft with the Branch_Assignment's terms, project, and branch; `result` = `calculatePayslip` | example, 3: branch terms, project defaults, inactive branch and project | — |
| R17.18 | `week-save` | Recalculation: 200, same ID and status; stored terms, project, branch unless `refresh_terms` is `true` | example, 10: draft, published × `refresh_terms` absent, `true`, `false`, `'true'`, `1` | Saved, then new terms (`updateBranch`) and another project (`updateApplicantWork`) |
| R17.19 | `week-save` | Published at T0, recalculated after `clock.advance(3_600_000)`: `published_at` T0, `updated_after_publish_at` T0 + 1 h | example | — |
| R17.20 | `week-save` | One broken rule: 400 `validation_failed` with its field, even for an unknown `applicant_id` (half the inputs) | property, `brokenWeekBody`, 32 (2 per field) | — |
| R17.21 | `week-save` | `new`, `screening`, `documents_pending`, `onboarding`, `rejected`, and `rejected` without a branch: 409, no field | example, 6 | Valid Branch_Assignment except the last |
| R17.22 | `week-save` | No `branch_id`, unknown branch, branch of a missing project, project of another Vendor: 409 `branch_id` | example, 4 | — |
| R17.23 | `week-save` | A paid `slip` for W: 409 | example | — |
| R17.24 | `week-save` | `SERVICE_FEE` lines = one per covering subscription at the service's current fee (multiset) | property, 20 | 1 to 4 services; subscriptions from W - 14 to W + 7 days, open or ending later, then deactivated or repriced by `updateService`; odd inputs recalculate a prior draft |
| R17.25 | `payroll` | 200; rows: the Vendor's published Payslips for W only, for `status` absent, `published`, `paid`, `draft`, `ALL`, ` all`, empty, or `text()` (not `all`); odd inputs add `vendorId` of the other Vendor | property, 20 | Draft, 2 published, and paid Payslips for W; more of a second Scene and of W - 7 days |
| R17.26 | `payroll` | `status=all`: one row per Payslip of the Vendor for W, any status | example, 2: with and without `vendorId` of the other Vendor | As R17.25 |
| R17.27 | `payroll`, `week-save` | All Payslips and notes unchanged after each 4xx example and in a property of mixed requests | property, 40 per file | — |
| R17.28 | `data` | `portalPayslips(c.id)` equals the model | property, `pure`, 100, `freshState` | 3 Couriers with Payslips on up to 6 distinct weeks, random statuses |
| R17.29 | `data` | `portalPayslip(c.id, id)` is null for c's drafts and other Couriers' Payslips, seeded ones included | property, `pure`, 100, `freshState` | As R17.28 |
| R17.30 | `payroll`, `week-save` | Each route request above uses the Scene's session and headers on its Vendor's records or unknown IDs | setup | Scene |

**Check order and statuses.** The checks of each row run after the Staff_Guard (R23) and the Vendor-scoped 404s of C10's table; only `PUT` checks its body first, so its row lists its 404. `PATCH …/status` then reads a non-object body as `{}` and answers any `action` but the four below with 400 `validation_failed`, no field (R17.12).

| Request | Must hold, in order (answer otherwise) | On success (200 unless noted) |
|---|---|---|
| `publish` | Not paid (409) · result without `MISSING_TERMS` (409) | Draft or published → `published`; `published_at` now; `updated_after_publish_at` null |
| `unpublish` | Published (409) | → `draft`; both times null |
| `pay` | Not paid (409) · not draft (409) · a method (400 `method`) · an account (400 `account`) | Published → `paid`; `payout` replaced; `paid_at` now |
| `reopen` | Paid (409) · a reason (400 `reason`) | → `published`; reference and `paid_at` null; `updated_after_publish_at` now |
| `DELETE …/status` | Draft (409) | Removed; `{ ok: true }` |
| `PUT /api/payroll/payslips` | `readPayslipWeekInput` (400, its first broken rule) · Applicant of the Vendor (404) · `activated` (409) · Branch_Assignment (409 `branch_id`) · no paid Payslip for the week (409) · current terms (409; unreachable through the API, as every project has `default_terms`) | 201 new draft; 200 recalculated, ID and status kept |

The cases of R17.2, R17.6, R17.10, R17.20, and R17.21 that fail two checks at once pin this order.

**Payout model (R17.5, R17.7, R17.8).** `payCase` draws the request `method` (absent, null, a payout method, or `''`, `CASH`, `paypal`, 5, `true`, `{}`); the Payslip's stored and the Courier's method (null or a payout method); the request `account` (absent, null, 5, or text, maybe blank or padded); the stored and the Courier's account (null, `''`, or text); and `reference` (absent, 7, blank, or 1 to 120 code units with padding). The method is the first present, non-null value of the request, the stored, and the Courier's method; anything but `vodafone_cash`, `instapay`, `cash`, or `bank` gives 400 `method`. The account is the trimmed request value when it is a string, else the stored account, or the Courier's when the stored one is null, untrimmed; it is null for `cash`, and a missing or empty one gives 400 `account` for the other three. The reference is `trim().slice(0, 80)` of a non-blank string, else null. `slice` counts UTF-16 code units, taken as R17.5's characters; `payCase` draws BMP text only, where the two agree.

`savePayslip` copies the Courier's payout details into the Payslip at every save, so a Courier who changes them in the portal after the last save is paid with the copy. The tests pin this as current behavior, unlabeled. Whether preferring the stored Payslip details should be `KNOWN-WEAK(Task 8)` is an open question for the closing section; if so, the R17.7 example of a stored `instapay` over the Courier's later `cash` becomes the labeled test, with a KW row.

**Reason model (R17.9, R17.11).** `reasonCase` draws `reason` absent, of another JSON type, or as text of 0 to 10 code units padded with spaces, tabs, line feeds, or U+00A0, with trimmed lengths 2 and 3 drawn often. On a paid `slip`, the answer is 200 exactly when `reason` is a string of at least 3 code units after `trim()`, else 400 `reason`.

**`brokenWeekBody` (R17.20).** A valid week body with one rule broken, by input index mod 16, one kind per field of `readPayslipWeekInput`: `applicant_id`, `week_start`, `days.<i>` and its `day_orders` and `night_orders`, the five `extras` amounts, `extras.other_earning_note`, `extras.deductions`, and `extras.deductions.<i>` and its `label`, `amount_piasters`, and `reason`. The generator gives the expected field, and `readPayslipWeekInput` on the same body the expected message.

**Unchanged state (R17.27).** `captureState()` and `stateDiff(before)` of C14 compare the Payslips and notes before and after each 4xx answer, in the examples and in the mixed-request properties; a change fails the test. Those properties draw from the pools of R17.5 to R17.13 and R17.20 on a `slip` of random status, so their answers spread over 200, 400, 404, and 409.

**Service fees (R17.24).** Fees come from `integer(1, 1_000_000)`: `readServiceInput` refuses a weekly fee of 0 and the engine leaves out a 0-fee line, so no service that the API can create or edit breaks "one line per subscription". A subscription covers W when its start week is on or before W and its end week is unset or after W (`subscriptionCoversWeek`).

**CSV (R17.25, R17.26).** The test reads the sheet with a CSV reader of about 15 lines (BOM removed, CRLF rows, quoted cells) and checks the data rows by count and by their status column, `PAYSLIP_STATUS_META[status].label`.

**Portal_Data_Module (R17.28, R17.29).** The model of `portalPayslips` is the input plan without drafts, newest Week_Start first, as `getPayslipsByApplicant` sorts; a Courier's weeks are distinct, so the order has no ties. `portalPayslip` is checked for every pair of input Courier and stored Payslip ID, seeded Payslips included: null for a draft or another Courier's Payslip, else the Payslip.

#### Tests for Requirement 18: security modules

`password-properties` and `rate-limit` are in `src/lib/security/__tests__/`, `request-guards` in `src/lib/http/__tests__/`. They use no fixture, Repository data, or configuration; only `rate-limit` moves the clock. `hashChecked(p)` wraps `hashPassword` and applies the R18.5 checks to every hash it returns.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R18.1 | `password-properties` | `verifyPassword(p, hashChecked(p))` is true | property `password`, `passwordSample()`, 20 | — |
| R18.2 | `password-properties` | `verifyPassword(q, hashChecked(p))` is false | property `password`, `differentPair`, 20 | — |
| R18.3 | `password-properties` | `verifyPassword(v, hashChecked(p))` is true | property `password`, `nfkcVariant`, 20 | — |
| R18.4 | `password-properties` | False, without a throw. Examples: each power of two from 65,536 to 1,048,576 as the cost, with a valid salt and hash, gives false; a cost-1,024 Stored_Hash built with `scryptSync` gives true | property, `malformedStored`, 102 (17 per kind); example, 6 | Fixed salt in the examples |
| R18.5 | `password-properties` | `hashPassword(p)` matches `^scrypt\$32768\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$`, salt and hash decode to 16 and 32 bytes, and the salt is new in the file's Set of salts | property `password`, `passwordSample()`, 20 | — |
| R18.6 | `password-properties` | `portalPasswordError(s) === null` exactly when the model accepts `s` | property, `passwordRuleText`, 200 | — |
| R18.7 | `password-properties` | `usernameError(s) === null` exactly when the model accepts `s` | property, `usernameText`, 200 | — |
| R18.8 | `password-properties` | `normalizeUsername(normalizeUsername(s)) === normalizeUsername(s)` | property, `usernameText`, 100 | — |
| R18.9 | `password-properties` | `generateInitialPassword()` has 10 alphabet characters with a letter and a digit, passes `portalPasswordError`, and is new among earlier results | property, `gen.constant(undefined)`, 1,000 | — |
| R18.10 | `request-guards` | `isSameOriginRequest(request)` equals the Origin model | property, `originCase`, 200 | `new Request` with the drawn headers |
| R18.11 | `request-guards` | `readLimitedBody(request, limit)` rejects with `BodyTooLarge` exactly when the model says too large, else returns the body bytes | property, `limitedBodyCase`, 100; example, 2 | Streams built in the test |
| R18.12 | `rate-limit` | `isBlocked` after every step equals the window model | property, `limiterSteps`, 100, `freshState`; example | `clock.advance`; no `now` argument |
| R18.13 | `password-properties` | `verifyPassword(PRE_FEATURE_PASSWORD, PRE_FEATURE_HASH)` is true | example | Constants recorded before BC6 |
| R18.14 | `request-guards` | `isSameOriginRequest(request)` equals the Sec-Fetch-Site model | property, `noOriginCase`, 100 | As R18.10 |
| R18.15 | `rate-limit` | The reset steps of the R18.12 property; an example with limiters `a` and `b` and keys `x` and `x:y` | R18.12 property; example | As R18.12 |

**BC6 (R18.4).** Today `verifyPassword` accepts power-of-two costs from 1,024 to 1,048,576, but from 65,536 on scrypt needs more than the 64 MiB `maxmem` (128 × r × (N + 2 + p) bytes, 67,111,936 at N = 65,536, r = 8, p = 1), so `scryptSync` throws `ERR_CRYPTO_INVALID_SCRYPT_PARAMS` out of `verifyPassword`, whose `try` covers only the base64url decoding. The change, in `verifyPassword` only: the bound `cost > 1_048_576` becomes `cost > COST`, the 32,768 that `hashPassword` writes. Every stored value that R18.4 rejects then returns false at a check that runs before `scryptSync`: the empty value, the part count, the prefix, the cost (a safe-integer power of two from 1,024 to `COST`), or the decoded salt and hash lengths (Node.js base64url decoding skips invalid characters and does not throw). `hashPassword`, `KEY_LENGTH`, `COST`, and the format stay unchanged. The R18.4 examples throw before the change and pass after it.

**`PRE_FEATURE_HASH` (R18.13).** Before editing `password.ts`, the implementation hashes `PRE_FEATURE_PASSWORD = 'Courier2026مندوب'` (Latin letters, digits, and Arabic letters; no account uses it) once with the current `hashPassword`, from a one-line Node.js script, and writes the printed Stored_Hash into `password-properties` as the literal `PRE_FEATURE_HASH`, with a comment naming its commit. It is never regenerated, so it catches a change of scrypt parameters, NFKC handling, or encoding that R18.1 cannot see, because R18.1 hashes and verifies with the same code.

**Password generators.**

- `differentPair` (R18.2), by input index mod 4: q is p with one code unit replaced from the five Password_Sample ranges, with one letter's case flipped, or with one code unit inserted (removed when p has 64), or an independent `passwordSample()`. q stays a Password_Sample; a pair with equal NFKC forms is drawn again.
- `nfkcVariant` (R18.3): v gives at least one character of p another NFKC spelling: its full-width form, an Arabic presentation form, or, for U+0622 to U+0626, a base letter followed by U+0653, U+0654, or U+0655. The check first asserts `v !== p` and equal NFKC forms.
- `malformedStored` (R18.4), by input index mod 6: null, undefined, or empty; 1 to 3 or 5 to 8 parts; a first part `Scrypt`, `scrypt `, `bcrypt`, or empty; a cost that is a power of two from 2^16 to 2^30 or from 1 to 512, another integer from 1,025 to 32,767, 0, negative, a fraction, `NaN`, `1e400`, or text; a salt `''`, `=`, or `!!`; a hash of 0 to 31 or 33 to 64 bytes. Valid parts take their bytes from the input's seeded `Random` (R15.7).
- `passwordRuleText` (R18.6): 0 to 80 code units (7, 8, 64, and 65 often) of ASCII, Arabic-Indic digits, Arabic letters, astral characters, and unpaired surrogates. The model counts code units: 8 to 64, with at least one ASCII digit and one other code unit.
- `usernameText` (R18.7, R18.8): cores that fit or break the pattern, random upper case, padding that `trim` removes (U+00A0 and U+FEFF included), `İ` (two code units in lower case, so refused), and the Kelvin sign (lowercased to `k`, so it can pass). The model checks the normalized text by code unit, not with `USERNAME_PATTERN`.
- R18.9: the input is a constant, since `generateInitialPassword` draws from `node:crypto`. The test builds the 54-character alphabet itself; a repeat in 1,000 draws has a chance below 10^-11.

**Header models (R18.10, R18.14).** Each request is `new Request('http://ecourier.test/', { headers })`, and the models read the headers back with `request.headers.get`, as the Fetch rules leave them (lowercase names, outer spaces and tabs removed). `originCase` varies the Origin's scheme, host (upper case, `[::1]`, and punycode included), and port, adds `null` and unparsable values such as `http://a b`, and sets Host and X-Forwarded-Host each to the Origin_Host, a case or port variant, another value, or nothing, with any Sec-Fetch-Site. Model: same-origin exactly when `new URL(origin).host` parses and equals either header. `noOriginCase` sends no Origin or an empty one, with Sec-Fetch-Site absent, `same-origin`, `Same-Origin`, sent twice, `same-site`, `cross-site`, `none`, or random, padded. Model: same-origin exactly when the value read back is `same-origin`.

**Body-limit model (R18.11).** `limitedBodyCase` draws a limit of 0 to 262,144 bytes; a body of limit - 1, limit, limit + 1, or 0 to 2 × limit + 1 bytes, streamed in chunks of 1 to 65,536 bytes; and a Content-Length that is absent, the body size, the limit, limit + 1, `1e3`, `0x10`, empty, or `abc`. Model: too large exactly when `Number` reads the Content-Length as a finite value above the limit, or the body has more bytes than the limit. The two examples stop waiting after 2 s on a real timer: an endless stream with limit 1,024 rejects with `BodyTooLarge` and has its `cancel` callback run; with `content-length: 1025`, it rejects before any read, with `request.bodyUsed` false.

**Failure_Window model (R18.12, R18.15).** `limiterSteps` draws a limit of 1 to 10, a window of 1 to 20 ms, and 1 to 40 steps (`recordFailure`, `isBlocked`, `reset`, or `clock.advance` by 0 to 25 ms) on limiters `a<index>` and `b<index>` and keys `10.0.0.1`, `::1`, and `amz1014`. The calls pass no `now`, so they read the harness clock. The model keeps a count and a start per limiter and key: a failure opens a window when none is open, else adds 1 without moving the start; a window is open while at most the window length has passed since its start; a check is blocked exactly when the window is open and holds at least the limit; a reset deletes that one entry. Examples: with the routes' window of 900,000 ms and limit 8, a key with 8 failures is blocked at start + 900,000 and not at start + 900,001, where a new failure opens a window with count 1; with `x` and `x:y` blocked under `a` and `x` under `b`, `a.reset('x')` unblocks only `x` under `a`.

**Timing of `password-properties`.** Scrypt at cost 32,768 runs 141 times (40 in each of R18.1 to R18.3, 20 in R18.5, 1 in R18.13) at 50 to 100 ms each: about 7 to 14 s for the file and 1 to 4 s per `password` property, within the 60-second `--test-timeout` (C12), so those properties stay at the minimum of 20 inputs. The R18.4 property runs no scrypt.

#### Tests for Requirement 19: applications, tracking, and applicant management

`applications`, `tracking`, `applicant-management`, and `rate-limits` are the Test_Files `<name>.test.ts` in `src/test/routes/`. V is `fixtures.vendor()`, an Unrestricted_Vendor, so suspension enforcement added later leaves the pinned behavior unchanged; `form(overrides)` is a valid multipart application to V with sample files of C14's `files.ts`; and the applicant-management requests send `sessions.staff(scene.staff)` (`supervisor_full`) with `headers.sameOrigin()` (R19.35).

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R19.1 | `applications` | 201, body exactly `application_code` and `id`; one new Applicant: `new`, null supervisor, project, branch, and payout fields, no portal account, its included files and dates as documents, and a `#AMZ-` code of 4 digits that no other Applicant has, 6 digits once all are taken | property, `validApplication`, 40; example | Example: another Vendor's Applicants hold every free code `#AMZ-1000` to `#AMZ-9999` |
| R19.2 | `applications` | Stored ID in 14 Western digits, phone in the 11-digit local form, and birth date, governorate, and gender decoded from the ID, whatever forms and values the request sends | R19.1 property | — |
| R19.3 | `applications`, `tracking` | A valid request with each cross-site variant of `requests.ts`: 403 `forbidden_origin`, no `stateDiff` change; with `sameOriginByFetchMetadata()` or `forwardedHost()`, it passes | example, 10 per file | Upload: a `sessions.tracking` token |
| R19.4 | `applications`, `tracking` | Caps 33,816,576 (apply) and 8,454,144 (upload) bytes: `body.oversize(cap, { by })` gives 413 for both `by`; cap bytes do not | example, 4 per file | — |
| R19.5 | `applications` | 400 `validation_failed`, the input as field, its rule's message | R19.17 property | — |
| R19.6 | `applications` | 400 `vehicle_type`, `اختر وسيلة النقل` | R19.17 property | — |
| R19.7 | `applications` | 400 `national_id`, underage message, the day before the 18th birthday; 201 on it and the day after; the same for 29 February (birthday 1 March) | example, 6; R19.17 property | `clock.setCairo` |
| R19.8 | `applications` | 404 `not_found`, no field, for a missing, unknown, or upper-cased `vendor_id` | R19.17 property | — |
| R19.9 | `applications` | 400 `zone_id` for a missing or unknown zone or one of another Vendor | R19.17 property | A second Vendor's zone |
| R19.10 | `applications` | 409 `duplicate`, field `national_id`, when an Applicant of V, any status, holds the ID sent in another form | R19.17 property | — |
| R19.11 | `applications` | The same for `phone`; with both held, the field is `national_id` | R19.17 property | — |
| R19.12 | `applications` | 201 when only an Applicant of another Vendor holds the ID and phone | R19.1 property, half its inputs | An Applicant of a second Vendor |
| R19.13 | `applications` | 400 `doc_national_id_front` or `doc_national_id_back`, `ارفع <label>`, for a missing or empty file | R19.17 property | — |
| R19.14 | `applications` | 400 `date_<type>` with the `documentDateError` message; an expired licence passes | R19.17 property; R19.1 property | — |
| R19.15 | `applications` | 415 `unsupported_media_type`, field `doc_<type>`, `<label>: ` and the rejection text | R19.17 property | — |
| R19.16 | `applications` | 413, field `doc_<type>`, `<label>: ` and the too-large text, at 8,388,609 bytes; 8,388,608 pass | R19.17 property; example, 2 | Padded PDF samples of `files.ts` |
| R19.17 | `applications` | 1 to 3 broken rules of R19.17's list: the C10 answer of the first, no `stateDiff` change; also 507, no change, with the document store 1 byte under its 256 MiB cap | property, 2 inputs per rule; example | — |
| R19.18 | `applications` | The new Applicant's `password_hash` is a Stored_Hash of cost 32,768 that `verifyPassword` accepts for the sent `password` exactly, surrounding spaces included, and refuses for its trimmed form; `POST /api/track` with the sent text gets 200, and with the trimmed text 401 | example, 2: `1234` and ` 1234 ` | — |

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R19.19 | `tracking` | 200 for each of the six statuses and the code and phone forms of the normalization notes: exactly the `TrackedApplicant` properties, the assigned supervisor or null, the public notes in order, and document links and a Tracking_Session token that expire 7,200 s after the request | property, `trackCase`, 30 | — |
| R19.20 | `tracking`, `rate-limits` | The response scan of the notes passes on every `POST /api/track` response | R19.19 property; every track call | — |
| R19.21 | `tracking` | 400 `validation_failed`, no field, `كود التقديم ورقم الهاتف وكلمة المرور مطلوبة`; a password of two spaces is not missing and gets 401 | property, `missingCase`, 20; example | — |
| R19.22 | `tracking` | 401 `invalid_credentials` with one body, apart from `request_id`, for every non-empty set of mismatched values | property, `mismatchCase`, 20 | — |
| R19.23 | `rate-limits` | Every status equals the rate-window model of the notes | property, `trackSteps`, 20; example, 6 | Two fixture Applicants |
| R19.24 | `tracking` | 201 with the stored document view, its link expiring 7,200 s after the request; the replaced file deleted, the other documents unchanged; exactly one new Internal_Note, naming the type | property, `validUpload`, 30 | A `sessions.tracking` token or only a `sessions.portal` cookie; half the inputs replace a `fixtures.document` of the type |
| R19.25 | `tracking` | 401 `session`, no `stateDiff` change, for: no token or cookie; a `token` of random text; a tracking token altered, expired, or of a deleted Applicant; a portal cookie altered, expired, signed before a password reset, or of a `rejected` Applicant | example, 9 | The `tamper`, `issuedAt`, and `passwordHash` options of `sessions.ts` |
| R19.26 | `tracking` | 409 `conflict`, `لا يمكن رفع مستندات لطلب مغلق`, for a valid token of an Applicant made `rejected` before and after sign-in; no `stateDiff` change | example, 2 | — |
| R19.27 | `tracking` | The answer of the broken rule of lowest rank in the check order of the notes, no field, no `stateDiff` change. Examples: 8,388,608 bytes get 201 and 8,388,609 bytes 413; with the document store 1 byte under its cap, 507 keeps the old document | property, `brokenUpload`, 60; example, 3 | — |
| R19.28 | `applicant-management` | 200 with the stored Applicant without `password_hash` and `portal_password_hash`, its status the new one and `updated_at` at the clock | example, 36: every current and new status | `clock.advance(60_000)` before each request |
| R19.29 | `applicant-management` | 400 `validation_failed`, no field, `مرحلة غير معروفة`, for an existing Applicant of the session's Vendor; no `stateDiff` change | property, `badStatusBody`, 20 | `status` absent, `''`, `New`, ` new`, `activated `, or another `jsonValue()` |
| R19.30 | `applicant-management` | 404 `not_found`, `المتقدم غير موجود`, for an unknown ID and for an Applicant of another Vendor, whatever the body; no `stateDiff` change | property, 20 | Unknown IDs, or for half the inputs a second Vendor's Applicant; body none, `malformedJsonText()`, `jsonValue()`, or a valid status |
| R19.31 | `applicant-management` | 201 with exactly `applicant` (without the two hashes), `password`, and `reset` false, and the portal-account checks of the notes | example, 2; R19.33 property | A Courier without a portal account; a username held only at another Vendor |
| R19.32 | `applicant-management` | 200 with `reset` true and the portal-account checks; the previous password no longer verifies | example, 2 | The same username; a new one, after which another Applicant can take the old one |
| R19.33 | `applicant-management` | The answer of the username model of the notes; each 400 with no `stateDiff` change | property, `usernameCase`, 20 | — |
| R19.34 | `applicant-management` | 409 `conflict` for a `rejected` Applicant, with or without an account, whatever the body; no `stateDiff` change | property, `rejectedAccountCase`, 20 | Body: none, `malformedJsonText()`, `jsonValue()`, or a valid username |
| R19.35 | `applicant-management` | Each request of R19.28 to R19.34 sends `sessions.staff(scene.staff)` with `headers.sameOrigin()`, on the scene Vendor's Applicants (R19.30 adds unknown IDs and another Vendor's); R23 tests the Staff_Guard refusals | setup | `scene()` |

**Check orders (R19.17, R19.27).** The rule kinds are the entries of each criterion's list, rank 1 checked first; in R19.17's per-document part, the file presence applies to the ID sides only and the date to the licence and record only. The first inputs break one kind each, the next ones each adjacent pair, the rest 2 to 4 kinds at random; the expected answer is the C10 answer of the broken kind of lowest rank, with no `stateDiff` change. Pairs that one request cannot break together, such as a session break and a rejected Applicant or a missing file and a too-large one, are not drawn but pinned by examples.

**National IDs and ages (R19.2, R19.7).** The R19.1 property draws the ID with `gen.nationalId({ age: [18, 70] })`, sends it in mixed Western and Arabic-Indic digits with spaces or dashes, adds `birth_date`, `governorate_code`, and `gender` parts that contradict it, and expects the values the ID encodes. The R19.7 examples send each of two IDs, with the two ID sides only, at three `clock.setCairo` times: 23:59:59.999 on the day before the 18th birthday gets 400 `national_id` with the underage message; 00:00 on the birthday and 12:00 on the day after get 201. One ID comes from `gen.nationalId`; the other is `3080229880001` with its `nationalIdCheckDigit`, born on 29 February 2008, so its 18th birthday is 1 March 2026.

**Sizes (R19.4, R19.16).** Each cap is 8 MiB plus 64 KiB per file: 33,816,576 bytes for the four files of `POST /api/applicants`, 8,454,144 for the one of `POST /api/track/documents`. Four examples per cap, in the C9 order (media type, size, parse): `body.oversize(cap, { by })`, cap + 1 bytes declared in Content-Length or streamed without it, gets 413 `payload_too_large`; a stream of exactly cap zero bytes with a multipart content type gets 400 `invalid_request`, so the cap itself passes; cap + 1 zero bytes with `content-type: text/plain` get 400 `invalid_request`, so the media type comes first. A padded PDF sample of `files.ts` passes at 8,388,608 bytes and gets 413 at 8,388,609, with field `doc_<type>` in `applications` and none in `tracking`.

**Normalization (R19.19).** `trackCase` writes the application code with random letter case, 0 to 3 each of `#`, `-`, and whitespace (space, tab, line feed, U+00A0, U+3000) at random places, and each digit as a Western or Arabic-Indic digit; the phone takes every form of `gen.egyptianMobile()`.

**Response scan (R19.20).** `scanTrackResponse(result, ids)` checks every `POST /api/track` response of `tracking` and `rate-limits`, errors included: no property that R19.20 lists, at any depth, and no key, string, or number whose text, read with Western digits and without whitespace and `-`, contains the 14 digits of a fixture Applicant's national ID. Generated free text (note messages, file names) has no run of 14 digits, so the tests do not decide whether an ID inside such text must be masked. Open question for the closing section: free text that an Applicant typed is returned as written.

**Rate windows (R19.23).** `trackSteps` runs the Failure_Window model of the R18 notes through `POST /api/track`, with 900,000 ms windows and limits of 8 failures per normalized code and 30 per client IP (`clientIp`). Each of 1 to 60 steps is an attempt (fixture Applicant A's or B's code in a `trackCase` form, or an unknown one; correct, wrong, or missing credentials; one of several IPs) or a clock move, by up to 300,000 ms or, often, to an open window's start plus 900,000 or 900,001 ms. Rate-window model: a missing value gets 400 and counts nothing; else a blocked code or IP gets 429; else 200, which clears that code's failures only, or 401, which counts one failure for the code and one for the IP. One of the six examples: after 8 wrong passwords for A, A's correct credentials get 429 at the window start plus 900,000 ms and 200 at plus 900,001 ms.

**Track documents (R19.24 to R19.27).** One more `tracking` example sends a valid Tracking_Session token of a deleted Applicant with a Valid_Portal_Session. Neither R19.24 nor R19.25 decides this case: the route takes the token path, finds no Applicant, and answers 401 `session` without trying the cookie. It is pinned without a `knownWeak` label.

**Portal account (R19.31 to R19.34).** Portal-account checks after a 201 or 200: the one-time password passes `portalPasswordError` and `verifyPassword` against the stored hash; the stored username is `normalizeUsername` of the input; `portal_must_change_password` is true; and each success adds exactly one Internal_Note, which names the username. `usernameCase` draws like `usernameText` of the R18 notes, except that a third of the inputs send the username of another Applicant of the same Vendor, in other case and padding, and another third one held only at another Vendor. Username model: 400 `username` with `usernameError(normalizeUsername(s))` when that is not null; else 400 `username`, `اسم المستخدم مستخدم لمندوب آخر`, when another Applicant of the same Vendor holds the name; else 201, or 200 for an Applicant with an account. A `rejected` Applicant gets 409 `conflict` whatever the body.

#### Tests for Requirement 20: courier portal

`portal` is `src/test/routes/portal.test.ts` and `rate-limits` is `src/test/routes/rate-limits.test.ts`; the Portal_User is `scene.courier`, with `scene.account` (C14). Requests use `headers.sameOrigin()` unless a row says otherwise, and route properties have kind `route` or `password` and `freshState: true`.

| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R20.1 | `portal` | 200 `{ ok: true, must_change_password: false }`; `portal_last_login_at` at the clock; one `ecourier_portal` cookie with the attributes of the cookie notes, which `applicantFromCookie` maps to the Portal_User and `GET /api/portal/subscriptions` accepts. Example: `must_change_password` through the account lifecycle of the notes | property, `loginCase`, 20; example | The Portal_User in any status but `rejected`; the username in random case and padding; `t+` |
| R20.2 | `portal` | Login, password change, and logout inside `withTestConfig(values, fn, { mode: 'Production_Server' })`, with `NODE_ENV` still `test`, set `Secure`, and the same calls in Test mode do not; the Production_Server example fails before C10's cookie change | example, 2 | Each session built inside the scope that uses it |
| R20.3 | `portal` | 401 `invalid_credentials`, `اسم المستخدم أو كلمة المرور غير صحيحة.`, for the three kinds of the notes, all checked with one `expectError` value, so the bodies are equal apart from `request_id`; no `ecourier_portal` cookie | property, `wrongLoginCase`, 21 | — |
| R20.4 | `portal` | 400 `validation_failed`, `اكتب اسم المستخدم وكلمة المرور`, no field, also with an unknown slug or a blocked username. Example: a password of two spaces is not empty and gets 401 | property, `loginFieldsCase`, 20; example | — |
| R20.5 | `portal` | 404 `not_found`, `الصفحة غير موجودة`, for an unknown slug, the slug upper-cased, and the slug with a trailing space | example, 3 | — |
| R20.6 | `rate-limits` | Every status equals the rate-window model of the notes | property, `loginSteps`, 20; example, 5 | Cost-1,024 Stored_Hashes |
| R20.7 | `rate-limits` | As R20.6, for the IP limiter | R20.6 property; example, 4 | As R20.6 |
| R20.8 | `portal` | 200 `{ ok: true }` and an `ecourier_portal` cookie with the R20.1 attributes that `GET /api/portal/subscriptions` accepts; later logins succeed with `new_password` and get 401 with the old password | example | — |
| R20.9 | `portal` | 401 `session` on the password and payout routes, no `stateDiff` change, for a cookie signed before a password change and one signed before a staff reset; the cookie that the change sets gets 200 | example, 4 | — |
| R20.10 | `portal` | 401 `session` on the password and payout routes, no `stateDiff` change, for no cookie, a tampered signature, an expired cookie, and the cookie of an Applicant made `rejected` | example, 8 | The `tamper` and `issuedAt` options of `sessions.ts`; expired: `issuedAt` 2,592,000,000 ms before the clock, so the Expiry_Time is the clock |
| R20.11 | `portal` | Each `POST /api/portal/password` answer is the C10 answer of the first check the request breaks, in C10's order, or 200 when it breaks none; every 400 with no `stateDiff` change | property, `passwordChangeCase`, 20 | — |
| R20.12 | `portal` | The `new_password` answers of the R20.11 property, drawn with a correct and with a wrong current password | R20.11 property | — |
| R20.13 | `portal` | The wrong-current answers of the R20.11 property; R20.14 tests their count | R20.11 property | — |
| R20.14 | `rate-limits` | The four examples of the rate-window notes | example, 4 | A cost-1,024 Stored_Hash at the start |
| R20.15 | `portal` | When `readPayoutInput(body)` accepts: 200; the stored Applicant holds the accepted payout details and `applicant` equals `toPortalApplicant` of it; exactly one new Internal_Note, naming the method's label or `بدون` | property, `payoutCase`, 30 | — |
| R20.16 | `portal` | When it refuses: 400 `validation_failed` with its field and message, no `stateDiff` change | R20.15 property | — |
| R20.17 | `portal` | 200 `{ ok: true }` and an `ecourier_portal` cookie with an empty value, HttpOnly, SameSite=Lax, Path=/, and Max-Age 0, with no cookie, a valid one, and a tampered one | example, 3 | — |
| R20.18 | `portal` | 403 `forbidden_origin` for each cross-site variant of `requests.ts` on login, logout, password, and payout; no `ecourier_portal` cookie and no `stateDiff` change; then the two counting checks of the notes | example, 32; example, 2 | — |

**Cookies (R20.1, R20.2, R20.8, R20.17).** `callRoute` parses `Set-Cookie`, and attribute names and values are compared case-insensitively. The R20.1 attributes: `HttpOnly` present, `SameSite` `lax`, `Path` `/`, and `Max-Age` `2592000`. R20.2 pins the C10 change: today `secure` follows `NODE_ENV === 'production'`, so the Production_Server example fails before the change and passes after it, and the Test-mode example shows that the flag does not come on everywhere. Assumption: the three routes read no Config_Schema value other than `APP_SECRET`, so the scope sets no other value.

**Account lifecycle (R20.1).** For a Courier without an account: `POST /api/applicants/[id]/portal-account` with `sessions.staff` of a member who holds `applicants.decide` answers 201 with P1; a login with P1 gives `must_change_password` true; `POST /api/portal/password` changes P1 to Q; a login with Q gives false; a staff reset answers 200 with P2; a login with Q then gets 401, and one with P2 gives true.

**Failed sign-ins (R20.3, R20.4).** `wrongLoginCase` by input index mod 3: an unknown username (a random valid name, or a Portal_User's name at another Vendor); the username of an Applicant who is not a Portal_User, or of a `rejected` one with an account, sent with its correct password; the right username with a wrong password (one code unit or the case of one letter changed, or a trailing space). The R20.6 property checks the counting of R20.3, since its model counts each 401 once per key. `loginFieldsCase` draws a JSON object in which `slug` or `password` is absent, of another JSON type, or `''`, or `username` is absent, of another type, or blank after `trim`; the other values are valid or not. A third of the inputs use an unknown slug and another third a username that 8 earlier failures have blocked, so the 400 comes before the 404 and the 429.

**Rate windows (R20.6, R20.7, R20.14).** `loginSteps`: two Vendors, each with Portal_Users `fx.courier1` and `fx.courier2` (the same names at both), and steps of attempts and clock moves as in `trackSteps`. An attempt picks a Vendor; a username, which is one of the two in other case and padding, an unknown name, or a `rejected` Applicant's; a correct or wrong password; an IP as in `trackSteps`; and, in one attempt of eight, a body that R20.4 refuses or an unknown slug. Rate-window model: a 400 or 404 counts nothing and is never 429; else a blocked `portal-account` key (Vendor ID and normalized username, limit 8) or `portal-ip` key (limit 30) gets 429; else a 200 clears the account key only, and a 401 counts one failure for each key.

R20.6 examples: 8 wrong passwords, then the correct one gets 429, also at the window start plus 900,000 ms, and 200 at plus 900,001 ms; 7 wrong, a 200, and 7 wrong leave the account open, and an 8th blocks it; failures sent as ` FX.Courier1 ` count for `fx.courier1`; the same username at the other Vendor stays open; 8 failures for an unknown name block that name only. R20.7 examples: 30 failures over 30 usernames from one IP block the correct credentials of another Portal_User from that IP and not from another IP; 29 failures, a 200, and 1 failure from one IP block it, so a success does not clear an IP; with the IP blocked, an unknown slug gets 404 and a missing password 400; with the IP blocked, a new `x-forwarded-for` value gets 200 (open question 2).

R20.14 examples, on one Portal_User with `sessions.portal` cookies: 8 wrong current passwords, then the correct one gets 429, also at the window start plus 900,000 ms, and 200 at plus 900,001 ms; 7 wrong, a success, and 7 wrong against the new password with the new cookie leave the user open, and an 8th blocks it; 8 failures spread over two cookies of the user block both, while a second Portal_User stays open; while the user is blocked, a body that R20.11 or R20.12 refuses gets its 400 and a request without a cookie gets 401, and neither counts. A success writes a cost-32,768 hash, so the four examples run about 10 slow verifications, about 1 second.

**Stale sessions (R20.9, R20.10).** A cookie from before a change: the login cookie after `POST /api/portal/password` succeeded with it, while the response cookie of that change gets 200; and the login cookie after a staff reset, which sets no portal cookie. The `rejected` case calls `updateApplicantStatus` after the cookie is built. `stateDiff` covers the stored hash, the payout details, and the notes.

**Password change (R20.11 to R20.13).** `passwordChangeCase` draws `current_password` absent, of another JSON type, `''`, wrong, or correct, and `new_password` absent, of another type, a string that `portalPasswordError` refuses (drawn as `passwordRuleText` of the R18 notes), the same string as `current_password`, or a valid new password. The model follows the handler: no non-empty string as current gives 400 `current_password`, `اكتب كلمة المرور الحالية`; then a `new_password` that is not a string, read as `''`, or that `portalPasswordError` refuses gives 400 `new_password` with that message; then the same string as current gives 400 `new_password`, `اختر كلمة مرور مختلفة عن الحالية`; then a wrong current gives 400 `current_password`, `كلمة المرور الحالية غير صحيحة`; else 200, and the new password verifies against the stored hash. The `new_password` answers come whether or not the current password is correct (R20.12). Each input runs at most two scrypt calls, about 3 seconds for the property.

**Payout (R20.15, R20.16).** `payoutCase` draws `payout_method` absent, `null`, `''`, one of the four methods, `CASH`, ` cash`, `5`, `true`, or `{}`, and `payout_account` absent, `null`, `''`, blank, padded text of 1 to 70 code units, `5`, or `{}`, so about half the bodies pass. `readPayoutInput` is the oracle, because the criteria define the result through it. On `ok`, the stored method and account equal its value, and the one new note has author type `applicant`, the Portal_User's ID and full name, `is_public_to_applicant` false, and the `PAYOUT_METHOD_META` label of the method, or `بدون` without one. On an error, the answer carries its field and message. The test also checks that the answer's `applicant` has none of the keys `password_hash`, `portal_password_hash`, `national_id`, and `documents`.

**Cross-origin (R20.18).** For each of the 8 cross-site variants: a login with a wrong password, a password change with a valid cookie and a wrong current password, a payout change with a valid cookie and a valid body, and a logout with a valid cookie. Each login example sends its request four times from one IP, 32 attempts in all, and each password example once, 8 in all. Then a same-origin login with the correct password from that IP gets 200, and a same-origin password change with the correct current password gets 200: no failed login and no wrong current password was counted, although 32 and 8 counted failures would block.

**Open questions for the closing section.** The tests pin both behaviors without a label. 1. Sign-in by a Portal_User who is not `activated`: R20.1 allows it, and `loginCase` draws the status among the five that are not `rejected`. If the user labels it, the four statuses before `activated` move out of `loginCase` into one example in `portal.test.ts`, named `knownWeak(6, '[KW-nn] …')`, with a new KW row for Task 6 (governed activation). 2. The client IP of the Failure_Limiter: `clientIp` trusts the first `X-Forwarded-For` entry of any request, so a client chooses its own IP key; a new value starts a new budget of 30 failures, and a client can block another person's address on purpose. If the user labels it, the R20.7 example "with the IP blocked, a new `x-forwarded-for` value gets 200" becomes `knownWeak(9, '[KW-nn] …')`, with a new KW row for Task 9 (durable rate limits) next to KW-02; `POST /api/track` (R19.23) uses the same `clientIp` and gets a matching labeled example.

#### Tests for Requirement 21: subscriptions
`rule` is `src/lib/portal/__tests__/subscriptions.test.ts` and `subs` is `src/test/routes/portal-subscriptions.test.ts`. Setup terms: Scene, W, `slip(status)`, and `t+` as in R17, without the staff session. C is `scene.courier`, the Portal_User of `scene.account`, with the cookie `sessions.portal(scene.account)`. E is C's effective week: W + 7 (`2026-11-15`) when C has a published or paid Payslip for W, else W. Get is `GET /api/portal/subscriptions` with C's cookie; Change is `POST /api/portal/subscriptions` with `headers.sameOrigin()`, C's cookie, and `body.json({ service_id, action })`, after `t+`. `sub(service, start, end?)` is `fixtures.subscription(C, service, { startedWeek: start, endedWeek: end })`, and an inactive service is a `fixtures.service(vendor)` followed by `updateService(id, { is_active: false })`. Route properties have kind `route` and `freshState: true`. FOUR is the Repository's subscriptions, notes, Payslips, and services: `subs` calls `captureState()` before every Change, and after a 4xx `stateDiff(before)` must report no change.
| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R21.1 | `rule` | `current_week` of `effectiveWeekFor(id)` is the Sunday on or before the Cairo_Date of the clock; the boundary examples of the notes, under three `TZ` values | property, `cairoLocal`, 100; example, 4 | `clock.setCairo`; a Courier without Payslips |
| R21.2 | `rule` | `current_week` W; `effective_week` W without a Payslip for W or with a draft (lock model of the notes) | property, `payslipPlan`, 100, `freshState`; example, 2 | — |
| R21.3 | `rule` | `effective_week` W + 7 with a published or paid Payslip for W | R21.2 property; example, 2 | — |
| R21.4 | `subs` | Get: 200 with exactly `services`, `current_week` W, and `effective_week` E, and `cache-control: no-store`; `services`, keyed by service ID, equals the catalog model | property, `catalogCase`, 30 | — |
| R21.5 | `subs` | The `subscribe` 200s of the change model: the new record, one note, Payslips unchanged | property, `changeCase`, 60; example | Example: no Payslip for W and an ended `sub(service, W - 14, W - 7)`: start week W |
| R21.6 | `subs` | The `cancel` 200s with a start week S before E: end week E | R21.5 property; example | Example: `sub(service, W - 7)`: end week W |
| R21.7 | `subs` | The `cancel` 200s with S on or after E: record removed, returned with end week S | R21.5 property; example, 2 | `slip('draft')` with `sub(service, W)`; `slip('published')` with `sub(service, W + 7)` |
| R21.8 | `subs` | 403 `forbidden_origin`, `طلب غير مسموح`, for each cross-site variant of `requests.ts`; `headers.sameOriginByFetchMetadata()` and `headers.forwardedHost()` get 200 | example, 10; R21.15 property | C's cookie, a valid `subscribe` body |
| R21.9 | `subs` | 401 `session`, `انتهت جلستك. سجّل الدخول مرة أخرى.`, for the seven session cases of the notes, on Get and on Change | example, 14; R21.15 property | Change: a valid `subscribe` body |
| R21.10 | `subs` | 400 `validation_failed`, field `service_id`, `الخدمة مطلوبة`, whatever the `action` | R21.15 property | — |
| R21.11 | `subs` | 400 `validation_failed` without field, `إجراء غير معروف` | R21.15 property | — |
| R21.12 | `subs` | 404 `not_found`, `الخدمة غير موجودة`, for `subscribe` and `cancel` | R21.15 property | A service of a second Vendor |
| R21.13 | `subs` | 409 `conflict` for an inactive service, also with an open subscription, and for an open subscription, with the messages of the change model | R21.5 and R21.15 properties | — |
| R21.14 | `subs` | 409 `conflict` for nothing open, also with ended subscriptions of C or an open one of another Applicant | R21.5 and R21.15 properties | — |
| R21.15 | `subs` | The answer of the broken check of lowest rank; no `stateDiff` change after it or after any other 4xx of the file | property, `brokenChange`, 60; example, 5 | — |

**Week boundary (R21.1).** Since 2023, Egypt keeps summer time (UTC+03:00) from 00:00 on the last Friday of April to 24:00 on the last Thursday of October: in 2026, 00:00 to 00:59 on 24 April does not exist, and 23:00 to 23:59 on 29 October occurs twice. No Saturday-to-Sunday midnight falls in either. The examples use `clock.setCairo` and also assert the instant, which shows the offset:
| Cairo local time | Instant | `current_week` |
|---|---|---|
| `2026-11-14T23:59:59` (Saturday) | `2026-11-14T21:59:59Z` | `2026-11-08` |
| `2026-11-15T00:00:00` (Sunday) | `2026-11-14T22:00:00Z` | `2026-11-15` |
| `2026-07-11T23:59:59` (Saturday) | `2026-07-11T20:59:59Z` | `2026-07-05` |
| `2026-07-12T00:00:00` (Sunday) | `2026-07-11T21:00:00Z` | `2026-07-12` |

`timezone.test.ts` (C14) covers the date code but not `effectiveWeekFor`, so `rule` repeats each example with `process.env.TZ` set in turn to `UTC`, `Africa/Cairo`, and `America/New_York`, restores `UTC`, and expects the same Week_Start each time. `cairoLocal` draws a date from 2024 to 2030, often a Saturday, a Sunday, or a clock-change day, and a time, often 00:00:00.000, 23:59:59.999, or next to a gap or an overlap; a time that `setCairo` refuses is drawn again. The model, the Sunday on or before the drawn date, uses `Date.UTC` day numbers, not `weekStartOf`.

**Lock model (R21.2, R21.3).** `payslipPlan` sets the clock from `cairoLocal` and gives C at most one Payslip on each of the six weeks from W - 21 to W + 14, each `draft`, `published`, or `paid`, with W covered in three inputs of four. Another Courier of the Vendor has a published Payslip for W when C's is absent or a draft, and a draft otherwise. Model: `effective_week` is W + 7 exactly when C's Payslip for W is published or paid. Examples: no Payslip for W, with a paid W - 7 and a published W + 7, gives W, and so does a draft W with the same other weeks; a published W with draft neighbors, and a paid W alone, give W + 7.

**Catalog (R21.4).** `catalogCase`: the scene service and 0 to 6 more `fixtures.service` services, each inactive with probability 1/2; per service, C has no subscription, an open one, an ended one, or an ended and then an open one; another Applicant of the Vendor has open subscriptions, also to inactive services; a second Vendor has an active service; `slip(status)` is random or absent. Model: the Vendor's services that are active or have an open subscription of C, each with its stored record and C's open subscription or null. The test keys `services` by service ID, failing on a repeated ID or on keys other than `service` and `subscription`, and deep-equals the model.

**Changes (R21.5 to R21.7, R21.13, R21.14).** `changeCase` aims input i, by i mod 6, at one outcome: subscribe, cancel with an end week, cancel with removal, or the 409 for an inactive service, an open subscription, or nothing open. The rest is random: `slip(status)` or none, so E is W or W + 7; Payslips of C for W - 7 and W + 7; ended subscriptions of C and open ones of another Applicant to the target; other services. For a cancel, the start week S of C's open subscription comes from W - 14 to W + 14, so S < E, S = E, and S > E all occur, and the target is inactive in half the inputs. The model, on copies of FOUR:
- `subscribe`: inactive gets `هذه الخدمة غير متاحة حاليًا`, also with an open subscription; else open gets `أنت مشترك بالفعل في هذه الخدمة`; else 200 with exactly `subscription`, the one new stored record (C, the service, start week E, end week null, `created_at` at the clock), and `effective_week` E.
- `cancel`: nothing open gets `لا يوجد اشتراك نشط في هذه الخدمة`; S < E gives 200 with the stored record, end week now E, other fields unchanged; S ≥ E gives 200 with the old record and end week S, and no stored record keeps its ID.
- After each 200, the subscriptions equal the model, the Payslips and services equal their copies, and the notes gain exactly one Internal_Note: author type `applicant`, C's ID and full name, `created_at` at the clock, and a message with the service name (names are distinct, none inside another) and E.

**Check order (R21.8 to R21.15).** `brokenChange` ranks the checks as the handler runs them: 1 origin, the 8 cross-site variants; 2 session, the seven cases of the session notes; 3 `service_id`: absent, `''`, `5`, `null`, `true`, `[]`, or `{}`; 4 `action`: absent, `''`, `Subscribe`, `CANCEL`, ` subscribe`, `unsubscribe`, `1`, or `null`; 5 lookup: an unknown ID, the target ID upper-cased or with a trailing space, or a second Vendor's service, with an open `sub` of C in half these inputs; 6 conflict, the 409s of `changeCase`. From a valid request, inputs 0 to 5 break one kind each, 6 to 10 the adjacent pairs, and 11 to 59 two to four kinds; the expected answer is that of the broken kind of lowest rank. With an origin or session break, the body is valid, absent, `body.malformed(kind)`, a JSON value that is not an object, or an object with other breaks ("whatever its body", R21.8, R21.9); Unreadable_Bodies with a valid session belong to R11 (`malformed-bodies.test.ts`). The five examples pin each adjacent pair directly:
| Pair | Request | Answer |
|---|---|---|
| Origin, session | Foreign Origin, no cookie | 403 |
| Session, `service_id` | `tamper: 'signature'`, `{ "action": "subscribe" }` | 401 |
| `service_id`, `action` | `{ "service_id": 5, "action": "Subscribe" }` | 400, field `service_id` |
| `action`, lookup | `{ "service_id": "fx-missing-1", "action": "unsubscribe" }` | 400, no field |
| Lookup, conflict | `subscribe` to an inactive service of a second Vendor | 404 |

Lookup and conflict meet only on a second Vendor's service in a conflict state. A `cancel` of a second Vendor's service with an open `sub` of C is a lookup break alone: 404, and the subscription stays open. R21.15: the handler writes only through `startSubscription`, `endSubscription`, and `addNote`, after its last check; the Payslips and services have no writer here and are in FOUR to catch a later fee recalculation. The 404 `الاشتراك غير موجود` needs two concurrent cancels, outside R21.

**Sessions (R21.9).** The seven cases: no cookie; `tamper: 'signature'`; `issuedAt` 2,592,000,000 ms before the clock, so the Expiry_Time is the clock; C's cookie from before a staff reset (`POST /api/applicants/[id]/portal-account` with `sessions.staff` of a member who holds `applicants.decide`); `createPortalToken('fx-missing-1', <C's hash>)`; C's cookie after `updateApplicantStatus(C.id, 'rejected')`; and `createPortalToken(scene.applicant.id, '')`, for an Applicant without an account. The last three are signed correctly, so they reach the lookup and `canUsePortal`.

#### Tests for Requirement 22: route coverage, generic checks, and labels
`malformed-bodies` is `src/test/routes/malformed-bodies.test.ts` and `generic-checks` is `src/test/routes/generic-checks.test.ts`; other files are named in full. The generic-checks and KNOWN-WEAK sections above describe most of these tests, and this table maps each criterion to them.
| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R22.1 | `scripts/run-tests.mjs`; `src/test/scripts/run-tests.test.ts` | After the Test_Files pass, the route-hit lines must show a 2xx answer for each Pinned_Route_Handler, else the run fails with the C12 message that names each one. The script test runs the check in a temporary repository whose stub inventory has two pinned rows and a generic one: 2xx hits for both pinned rows pass, a missing 2xx for one fails and names it, and the generic row never fails | run check; example, 3 | — |
| R22.2 | `generic-checks` | The `requests.bare(row)` row of the generic-checks table, one test per Route_Inventory row; `GET /api/health` must answer 503 `unavailable` with `status` and `database`, since no test reaches Supabase | example per row | — |
| R22.3 | `generic-checks` | The guarded row of that table: no 2xx and no `stateDiff` change | example per guarded row | — |
| R22.4 | Every Route_Test; `src/test/harness/__tests__/routes.test.ts` | `expectError` on each error answer of a Pinned_Route_Handler outside `property()`; the harness test shows that an unchecked error answer fails its unit and that a wrong `field` or `request_id` fails `expectError` | example | — |
| R22.5 | `malformed-bodies` | One property per Route_Inventory row with `pinned` and `readsJson`, named after the row: 20 `bodyCaseFor(BODY_SPECS[row])` inputs; invalid JSON and JSON that is not an object get 400 to 499 and an Error_Envelope with a catalog `code` (R11.1, R11.2), and every object gets a status below 500 (R11.3) | property, `route`, 20 per row | `BODY_SPECS` and `bodyScene` of the paragraph below |
| R22.6 | `malformed-bodies` | After its property, each row sends its valid body with the route parameters, headers, and session of the inputs and expects 2xx | example per row | `bodyScene(row)` after a reset |
| R22.7 | `src/test/static/known-weak-labels.test.ts` | The checks of the KNOWN-WEAK section against `KNOWN_WEAK_TABLE` | example | — |

`BODY_SPECS` holds, per pinned JSON_Body_Handler, the properties it reads with their JSON types and one valid body; a pinned row with `readsJson` and no entry fails the file, so a later pinned handler is noticed. `bodyScene(row)` builds, after each reset, the records, route parameters, headers, and session of the row (`sessions.staff` of a `supervisor_full` member, `sessions.portal`, or none for `POST /api/track` and `POST /api/portal/login`). Fixture IDs restart after each `resetState()` (C14) and the clock does not move in this file, so every input and the valid body get the same values, which the test asserts. Request bodies that a handler accepts as objects may write records; the reset before each input keeps them apart.

#### Tests for Requirement 23: access control on the pinned staff routes
`access` is `src/test/routes/access-control.test.ts` and `secure` is `src/test/static/secure-flags.test.ts`. STAFF_ROWS are the 14 Staff_Handlers among the Pinned_Route_Handlers, each with its Required_Permission (R23.1), its entitlements (C10 table), a valid request whose route parameters, query, and body name records of the scene's Unrestricted_Vendor, and its success status. Requests use `headers.sameOrigin()` unless a row says otherwise, and every refusal is checked with `expectError` and an unchanged `stateDiff(before)` after `captureState()`.
| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R23.1 | `access` | For each STAFF_ROW and each Staff_Role: the success status exactly when `ROLE_PERMISSIONS[role]` holds the row's permission, else 403 `forbidden`, `ليس لديك صلاحية لهذا الإجراء`; the permission table of the test equals the list of R23.1 | example, 56 (14 rows × 4 roles) | `fixtures.staff(scene.vendor, role)`; a fresh scene for each writing call |
| R23.2 | `access` | The 9 non-GET rows with each cross-site variant of `requests.ts`, each with no cookie, a valid cookie, and a tampered one, and with the valid body and a malformed one: 403 `forbidden_origin`, `طلب غير مسموح` | example, 9 × 8 × 3 × 2 | — |
| R23.3 | `access` | Each row gets 401 `session`, `سجّل الدخول أولًا`, for the six session cases of the notes; `GET /api/payroll/payslips` without `applicantId`, or with an empty one, gets 400 `applicantId مطلوب` in each case | example, 14 × 6; example, 12 | — |
| R23.4 | `access` | Each row with a member whose one-time password is pending gets 403 `password_change_required`, `غيّر كلمة المرور المؤقتة أولًا`, with `supervisor_full` and with a role that lacks the permission | example, 14 × 2 | `staff(vendor, role, { pendingPassword: true })` |
| R23.5 | `access` | The refusals of the R23.1 matrix, each with the valid request of its row | R23.1 examples | — |
| R23.6 | `access` | The status model of the notes for a `recruiter` (`applicants.manage` without `applicants.decide`): 403 `forbidden`, `التفعيل والرفض من صلاحية مسؤول التفعيلات`, with the Applicant unchanged, or the 200 of the move | property, `decisionCase`, 30; example, 4 | — |
| R23.7 | `access` | IDs of a second Vendor's Applicant and Payslip, in the route parameter, the `applicantId` query value, and the `applicant_id` body property, get the same answer as `fx-missing-1` (404 `المتقدم غير موجود` or `التقفيلة غير موجودة`) | example, 2 per ID position of each row | A second `fixtures.scene()` |
| R23.8 | `access` | `GET /api/payroll/weeks/[weekStart]` and its payout sheet with `vendorId` naming the second Vendor, naming the session's Vendor, and absent: equal bodies that hold only the session Vendor's Couriers, Payslips, projects, and branches | example, 3 per route | Both scenes with Payslips for W |
| R23.9 | `access` | Inside `withTestConfig({ APP_SECRET: TEST_APP_SECRET }, fn, { mode: 'Production_Server' })`, with `NODE_ENV` still `test`, every `Set-Cookie` for `ecourier_portal`, `ecourier_staff`, `ecourier_admin`, or `ecourier_support` from the sign-in, password, logout, impersonate, and impersonation-end routes has `Secure`; in Test mode none has it | example, 2 per route | Each session built inside the scope that uses it |
| R23.10 | `secure` | The scan of C10: a `secure` value under `src/` outside the Test_Suite that reads `NODE_ENV`, directly, through a constant, or through a function whose body reads it, fails with file and line; fixtures cover each form and the accepted `secureSessionCookies()` | example | — |

**Session cases (R23.3).** No cookie; `tamper: 'signature'`; `issuedAt` 604,800,000 ms before the clock, so the Expiry_Time is the clock; a cookie built before `setSupervisorPassword` changed the member's hash; the cookie of a member deactivated with `updateSupervisor(id, { is_active: false })`; and the cookie of a member removed with `removeSupervisor`. The cases of a Vendor that is not an Operating_Vendor belong to R24 (`tenant-plan.test.ts`).

**Matrix (R23.1, R23.5).** Every allowed call uses the valid request of its row and must answer the row's success status, so the role is the only difference between an allowed and a refused call. A refused call reaches the permission check after the origin, session, and pending-password checks pass, so its 403 is the R23.5 refusal and not another one.

**Status model (R23.6).** `decisionCase` draws the Applicant's current status and the requested `status` from the six values of R19.28, and in one input of six a value outside them. The model follows the handler: an unknown value gets 400 `مرحلة غير معروفة`; else a move whose requested or current status is `activated` or `rejected` gets the 403; else 200 with the new status. The four examples: `new` to `activated`, `activated` to `onboarding`, `rejected` to `rejected`, and `screening` to `onboarding`, the last one 200.

**Production cookies (R23.9).** The routes are `POST /api/staff/login`, `POST /api/staff/password`, and `POST /api/staff/logout` for `ecourier_staff` (the logout also clears `ecourier_support`); `POST /api/admin/login`, `POST /api/admin/password`, and `POST /api/admin/logout` for `ecourier_admin` and `ecourier_support`; `POST /api/admin/tenants/[id]/impersonate` and `POST /api/admin/impersonation/end` for `ecourier_support`; and the three portal routes of R20.2. These Generic_Route_Handlers are called only for their cookies, without pinning their bodies (D12). The Test-mode calls show that the flag does not come on everywhere, and the Production_Server calls fail before C10 changes `secureSessionCookies()` while `NODE_ENV` is `test`.

#### Tests for Requirement 24: tenant state and plan enforcement
`tenant` is `src/test/routes/tenant-plan.test.ts`. Each test starts from `fixtures.scene()` (an Unrestricted_Vendor) and builds its cookies and blocks while the Vendor operates; then `fixtures.vendorState(vendor, 'suspended' | 'trial_ended')` or `fixtures.entitlementOverride(vendor, key, value)` changes the Vendor, and the request follows. STAFF_ROWS are those of R23. Every refusal is checked with `expectError` (the `key` of a Plan_Limit_Response included), no `Set-Cookie`, and an unchanged `stateDiff(before)`, the Failure_Limiter store included.
| Criterion | File | Test | Kind | Setup |
|---|---|---|---|---|
| R24.1 | `tenant` | A valid application to the Vendor in each state: 403 `tenant_inactive`, the Tenant_Inactive_Message, no `field`, no new Applicant and no stored file; also with an unknown `zone_id`, a national ID that already applied, and a document that would get 415 | example, 2 states × 4 bodies | — |
| R24.2 | `tenant` | Correct tracking credentials of the Vendor's Applicant in each state: 403 `tenant_inactive`, with no `token` and no Applicant data; the 403 clears the failures counted for that code and keeps those of the IP, as the rate-window model of R19.23 states for a 200 | example, 2 states × 2 | 7 wrong attempts for the code, and 29 from the IP over other codes, before the state change |
| R24.3 | `tenant` | Portal login in each state: 403 `tenant_inactive` for the correct password, a wrong one, an unknown username, a username that 8 failures block, and an IP that 30 failures block; nothing counted | example, 2 states × 5 | Blocks built while the Vendor operates |
| R24.4 | `tenant` | The five requests of R24.3 with `courier_portal` false: the Plan_Limit_Response of `courier_portal`, `«بورتال المندوب» غير متاحة في باقتك الحالية`, `key` `courier_portal`; nothing counted | example, 5 | `entitlementOverride(vendor, 'courier_portal', false)` |
| R24.5 | `tenant` | A `sessions.portal` cookie, then each state or `courier_portal` false: 401 `session` on `POST /api/portal/password`, `PATCH /api/portal/payout-method`, and both `/api/portal/subscriptions` handlers, each with a valid body | example, 3 conditions × 4 routes | — |
| R24.6 | `tenant` | With `optional_services` false, both subscriptions handlers give its Plan_Limit_Response, `«الخدمات الاختيارية» غير متاحة في باقتك الحالية`, for the GET and for a POST with a valid body, a body that R21 refuses, and no body | example, 4 | `entitlementOverride(vendor, 'optional_services', false)` |
| R24.7 | `tenant` | Every STAFF_ROW with a `supervisor_full` cookie, then each state: 401 `session`, `سجّل الدخول أولًا`; `GET /api/payroll/payslips` without `applicantId` still gets 400 `applicantId مطلوب` | example, 14 × 2; example, 2 | — |
| R24.8 | `tenant` | With `payroll` false, the six `/api/payroll/` rows give the Plan_Limit_Response of `payroll`; with only `payroll_export` false, only the payout sheet gives that of `payroll_export`; with `courier_portal` false, the portal-account row gives that of `courier_portal`; each with the scene's ID, an unknown ID, and another Vendor's ID, so the answer comes before the lookup | example, 8 rows × 3 IDs | — |
| R24.9 | `tenant` | With `max_active_couriers` equal to the Vendor's count of `activated` Applicants, and with 0, activating a `new` Applicant gets the Plan_Limit_Response of `max_active_couriers`, `وصلت للحد الأقصى من «المناديب المفعّلون» في باقتك الحالية`, and the Applicant stays `new`; with the limit one higher, the same request gets 200; an `activated` Applicant sent `activated` again gets 200 at the limit | example, 4 | A `supervisor_full` member |
| R24.10 | `tenant` | After the refusals of R24.5 and R24.7, `vendorState(vendor, 'operating')`, or removing the override, makes the same cookie value work again: 200 on one GET and one write route of each session | example, 2 states × 2 sessions; example, 1 | — |
| R24.11 | `tenant` | A `sessions.support(operator, vendor)` cookie on the five GET STAFF_ROWS, for the Vendor in each state and with `payroll` false: no 401 and no `plan_limit`, so the 200 of the row, or 403 `forbidden` for the documents row, which needs `applicants.documents`; a non-GET row still gets `support_read_only` | example, 5 × 3; example, 1 | An active `super_admin` from `fixtures.operator()` |
| R24.12 | `tenant` | The file's case table runs R24.1, R24.2, R24.3, R24.5, R24.7, R24.10, and R24.11 in both states, and R24.4 to R24.6 and R24.8 to R24.11 with overrides, with exactly as many `activated` Applicants as the `max_active_couriers` override for R24.9; a test asserts these pairings from that table | example | — |

**States (R24.12).** `'suspended'` sets `subscription_status` to `suspended`; `'trial_ended'` sets `subscription_status` to `trial` and `trial_ends_at` to the clock, which `effectiveStatus` already reads as `expired` because a trial counts only while its end lies after the request (`!(trial_ends_at > now)`). The other branches of `effectiveStatus` belong to the Existing_Test `billing-status.test.ts`.

**Messages.** A test builds each expected Plan_Limit_Response from `entitlementDefinition(key)` of `src/lib/platform/entitlements.ts`: `«<label>» غير متاحة في باقتك الحالية` for a feature and `وصلت للحد الأقصى من «<label>» في باقتك الحالية` for a limit, with `key`. The labels belong to `platform-admin-panel`, so a later label change keeps these tests passing, while a change of the message pattern, the status, the code, or `key` fails them.

**Order.** Each refusal is set up so that every later check would answer differently: the blocks of R24.3 would give 429, the unknown IDs of R24.8 would give 404, and the bodies of R24.1 and R24.6 would give 400, 409, or 415. A tenant or plan answer in their place shows the order that R24 pins. `POST /api/track/documents` has no tenant check, an open question of the KNOWN-WEAK candidates.

## Data Models

This feature adds no Repository field, Supabase table, or migration. Its data are configuration values, error bodies, log lines, and records of test runs.

### Configuration

| Type | Fields | Component |
|---|---|---|
| `VariableSpec` | `name`; the Runtime_Modes and Demo_Mode setting under which the variable is required; `formatRule`; `default`; `placeholder`; `secret` | C2, `schema.ts` |
| `ConfigurationProblem` | `variable`; `rule` (`required`, `placeholder`, `format`, `undecodable`, `demo_mode_data_source`, `data_source_needs`, `secret_in_browser_variable`, `secret_named_browser_variable`, or `bootstrap_incomplete`); `message`; `fix`; `severity` (`error` or `warning`) | C2, `validator.ts` |
| `ResolvedConfig` | `problems`, `demoMode`, the Data_Source (`mock` or `supabase`), `values`, `status` per variable (`unset`, `valid`, or `invalid`), and the set Secret_Variable values | C2, `validator.ts` |
| Snapshot | One frozen copy per process of each Config_Schema value and every `NEXT_PUBLIC_*` value, on `globalThis[Symbol.for('ecourier.config.v1')]`, never refreshed | C2, `accessor.ts` |
| `ConfigurationError` | `variable` and `rule` (a problem rule, `test_only`, or `signing_unavailable`); every string property scrubbed of secrets | C2, `errors.ts` |

### Error envelope

| Type | Fields | Component |
|---|---|---|
| `ErrorCodeEntry` | `status` (400 to 599), `meaning` (the README text), optional `extras` (declared extra properties, D13), optional `owner` (the spec that added the code) | C6 |
| Error_Envelope | `error` (non-empty message), `code` (a catalog code whose status is the response status), `request_id` (equal to the `x-request-id` header), optional `field`, and the extras that the code declares | C6 |

Examples (the request IDs are UUID v4, R6.2):

```json
{ "error": "اختر وسيلة النقل", "code": "validation_failed", "field": "vehicle_type", "request_id": "2b0c6d1e-8f3a-4c1b-9a7e-5d2f0e4b6a13" }
{ "error": "«المرتبات الأسبوعية» غير متاحة في باقتك الحالية", "code": "plan_limit", "key": "payroll", "request_id": "7d41a0c2-3e9b-4f58-b1c6-0a2e9d7f4b85" }
{ "error": "الخدمة غير متاحة حاليًا", "code": "unavailable", "status": "unavailable", "database": "error", "request_id": "c93e5b70-12d4-4a6f-8e0b-6f1d2a3c4e59" }
```

### Request context and logs

| Type | Fields | Component |
|---|---|---|
| `RequestContext` | `requestId`, `method`, `path` (the percent-encoded pathname, without the query), `errors` (the route's error format, JSON or plain text), `unauthorizedCode` (`session` or `invalid_credentials`), and `bodyState` (unread, read, or unreadable); held in an AsyncLocalStorage on `globalThis[Symbol.for('ecourier.request-context.v1')]` | C5 |
| `ErrorLogEntry` | `time`, `severity`, `request_id`, `method`, `path`, `status`, and optional `code`, `field`, `error_name`, `error_message`, `error_stack`, and `thrown_type`; written as one JSON line per response with a status from 400 to 599, with secrets scrubbed | C8 |

### Test-run records

| Record | Shape | Component |
|---|---|---|
| Route_Inventory row | `{ method, path, file, pinned, guard, readsJson, readsMultipart }`, parsed from the Route_Files at run time | C14 |
| Route-hit line | `{"method":"PATCH","route":"/api/applicants/[id]/status","status":200}`, one per response, in `<pid>.jsonl` under `ECOURIER_TEST_ROUTE_HITS_DIR` | C12, C14 |
| InvalidErrorResponse record | `{ requestId, method, path, status, reason }` on `globalThis[Symbol.for('ecourier.invalid-error-responses.v1')]` | C6 |
| Fixture records | IDs `fx-<kind>-<n>`, counted from 1 in each unit and after each `resetState()`; written straight into the stores that `state.ts` found | C14 |
| `KNOWN_WEAK_TABLE` | Rows of ID, criterion, behavior, label, Test_File, and status; empty at `888d1e5` | C15 |
| Signing reference values | Literals that `signing-reference.test.ts` records from the Signing_Module at the Baseline_Commit, before C4 changes it | C4 |

## Correctness Properties

Each property is checked by the Property_Tests named after it, on the property runner of C14 with at least 100 inputs (20 for route and password kinds, R15.12) and a seed that the failure message prints.

### Property 1: Configuration validation is total and deterministic
For every snapshot of up to 4,096 characters per value and every Runtime_Mode, `validateConfig` returns without throwing, and the same values in any key order give the same problems in the same order.
**Validates: Requirements 2.17, 2.21**
Tests: `src/lib/config/__tests__/validator.test.ts`.

### Property 2: Secrets stay out of every output
For every set Secret_Variable value, no Configuration_Problem, startup message, ConfigurationError (message, stack, and string properties), Signing_Module error, or Error_Log_Entry contains a substring of 8 or more characters of that value.
**Validates: Requirements 3.16, 4.10, 5.9, 9.5**
Tests: `validator.test.ts`, `startup-report.test.ts`, `accessor.test.ts`, `signing-properties.test.ts`, and `log.test.ts`.

### Property 3: A Production_Server stops exactly on a problem
In Production_Server, `evaluateStartup` answers `stop` exactly when `validateConfig` reports at least one problem, and its report names every problem with its variable, rule, and fix; otherwise it writes one status line that names the Data_Source and Demo_Mode.
**Validates: Requirements 3.6, 3.7, 3.10**
Tests: `startup-report.test.ts`.

### Property 4: Signed values round-trip and reject every change
For every Signed_Value_Kind, subject ID, password hash, creation time, and lifetime in the ranges of R5.5, a created value verifies before its Expiry_Time; the value with one character changed, another kind's scope, another key, another subject, another hash, or a time at or after the Expiry_Time does not, and no verification throws.
**Validates: Requirements 5.5, 5.6, 5.7, 5.8**
Tests: `signing-properties.test.ts`.

### Property 5: Signing fails closed in production
In Production_Server and Production_Build without a valid `APP_SECRET`, every exported create and verify function raises a ConfigurationError that names `APP_SECRET`, whatever its arguments.
**Validates: Requirements 5.2, 5.10**
Tests: `signing-exports.test.ts`, `runtime.test.ts`.

### Property 6: Every error answer is a valid envelope
For every JSON_API_Route response with a status from 400 to 599, the body is an Error_Envelope whose `code` is in the catalog with that status, whose `request_id` equals the single `x-request-id` header, and whose other properties are `field` or the extras that the code declares.
**Validates: Requirements 6.2, 7.1, 7.2, 7.6, 22.2**
Tests: `envelope.test.ts`, `generic-checks.test.ts`.

### Property 7: The envelope keeps the Baseline_Response
For every Baseline-shaped error body, finalization keeps the status, the `error` text, `field` or its absence, the headers, and every declared extra; for every success response, status, headers, and body stay, with only `x-request-id` added.
**Validates: Requirements 10.1, 10.2, 10.4, 10.5**
Tests: `envelope.test.ts`.

### Property 8: Request IDs are reused or new, and never mixed
A well-formed inbound `x-request-id` is reused, any other value is replaced by a new UUID v4, and concurrent requests keep their own IDs in their responses and log entries.
**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9**
Tests: `request-context.test.ts`, `route.test.ts`.

### Property 9: Malformed bodies get a client error
For every pinned JSON_Body_Handler, with a valid session and route parameters, a body that is not valid JSON or whose top-level value is not an object gets a status from 400 to 499 and an Error_Envelope, every JSON object gets a status below 500, and the valid body sent afterwards gets 2xx.
**Validates: Requirements 11.1, 11.2, 11.3, 22.5, 22.6**
Tests: `src/test/routes/malformed-bodies.test.ts`.

### Property 10: Payroll results match the reference model
For every Valid_Week_Input, the Payroll_Engine returns the days, daily pay, lines, gross, deductions, net, and Payslip_Exceptions of the reference model in whole piasters, and the same result on every call; Money_Module parsing round-trips the editor text.
**Validates: Requirements 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.9, 16.10, 16.13, 16.14, 16.15**
Tests: `engine-properties.test.ts`, `money-properties.test.ts`.

### Property 11: Passwords verify only their own hash
For every Password_Sample, `hashPassword` gives a cost-32,768 Stored_Hash with a new salt that `verifyPassword` accepts for the sample and its NFKC spellings and refuses for other samples, malformed stored values give false without throwing, and the portal password and username rules equal their models.
**Validates: Requirements 18.1, 18.2, 18.3, 18.4, 18.5, 18.6, 18.7, 18.8**
Tests: `password-properties.test.ts`.

### Property 12: Rate windows follow the Failure_Window model
For every sequence of failures, resets, successes, and clock moves, the Failure_Limiter of the Data_Source `mock` and the routes that use it block a key exactly while its open window holds as many failures as the limit, and answer 429 then, also for correct credentials.
**Validates: Requirements 18.12, 18.15, 19.23, 20.6, 20.7, 20.14**
Tests: `rate-limit.test.ts`, `rate-limits.test.ts`.

### Property 13: The effective week follows the Cairo week and the Payslip lock
For every instant from 2024 to 2030, `current_week` is the Sunday on or before the Cairo_Date, and `effective_week` is one week later exactly when the Courier's Payslip for that week is published or paid.
**Validates: Requirements 21.1, 21.2, 21.3**
Tests: `src/lib/portal/__tests__/subscriptions.test.ts`.

### Property 14: A pinned route answers the first broken check
For every request with one or more broken checks, the application form, the portal password change, and the subscription change answer the check of lowest rank in the handler's order, and the request with no broken check succeeds.
**Validates: Requirements 19.17, 20.11, 21.15**
Tests: `applications.test.ts`, `portal.test.ts`, `portal-subscriptions.test.ts`.

### Property 15: Refusals change nothing
For every request that a Pinned_Route_Handler refuses with a status from 400 to 499, and every Bare_Request to a Session_Guarded_Handler, `stateDiff` finds no change in the Repository, the stored files, or the Failure_Limiter counts beyond the failure that the criterion counts.
**Validates: Requirements 17.27, 21.15, 22.3, 23.5, 24.5**
Tests: every Route_Test through `captureState()` and `stateDiff()`, and `generic-checks.test.ts`.

### Property 16: Tenant and plan answers come before later checks
For a Vendor that is not an Operating_Vendor, or that lacks an entitlement that a Pinned_Route_Handler requires, the handler answers `tenant_inactive`, `session`, or the Plan_Limit_Response at its place in the check order, whatever the later checks would answer, and the same cookie works again once the Vendor operates.
**Validates: Requirements 24.1, 24.2, 24.3, 24.4, 24.5, 24.6, 24.7, 24.8, 24.9, 24.10**
Tests: `tenant-plan.test.ts`, by example over each state and override (R24.12).

## Error Handling

The wrapper of C7 is the only place that turns an exception into a response, and the finalization of C6 is the only place that shapes an error body. Components below it either return a coded answer or throw.

| Condition | Detected by | Answer | Log |
|---|---|---|---|
| Configuration problem at a Development start | Startup_Guard (C3) | One warning per problem; the server starts | stderr |
| Configuration problem at a Production_Server start, through `next start` or on Vercel | Startup_Guard | One report, then `process.exit(1)` after the flush (at most 2 s); no request is answered, and on Vercel the request that started the instance fails, so the Deploy_Workflow does not promote the deployment (D14) | stderr or the function log |
| The Config_Validator throws | Startup_Guard | Production_Server: stop with the message that the configuration could not be validated; Development: one warning, and the start continues | stderr |
| A Config_Schema value with a problem is read in a Production_Server | Config_Accessor (C2) | ConfigurationError, which reaches the wrapper as an Unexpected_Error | Error_Log_Entry |
| Signing without a valid `APP_SECRET` in Production_Server or Production_Build | Signing_Module (C4) | ConfigurationError; in a Route_Handler, the 500 below | Error_Log_Entry |
| An exception escapes a Route_Handler (Unexpected_Error), Supabase errors of the Data_Source `supabase` included | `withApiRoute` (C7) | 500 `internal_error` with the Generic_Error_Message, or plain text for `GET /api/files/[fileId]`, without exception details | `error` entry with name, message, and stack, scrubbed |
| A handler returns an invalid error body: not a JSON object, an empty `error`, an unknown code, a code of another status, or an undeclared property | Finalization (C6) | Answered like an Unexpected_Error; a Test process also records it, which fails the test | `error` entry |
| An Unreadable_Body | Body readers (C9) | 400 `invalid_request`, `طلب غير صالح` | `warning` entry |
| A body above the byte limit | Size-limited readers (C9) | 413 `payload_too_large`, without waiting for the end of the stream | `warning` entry |
| A refusal: validation, session, origin, pending password, permission, tenant state, plan, missing record, conflict, or rate limit | The route and its guards (C10) | The coded Error_Envelope of C6, with the status, text, and field of the Baseline_Response | `warning` entry |
| The database check of `GET /api/health` fails | The route | 503 `unavailable`, keeping `status` and `database` | `error` entry |
| Full storage | Upload libraries | 507 `storage_full` for documents, 503 `unavailable` for logos | `error` entry |

**Test runs.** The harness fails the test and names the cause when code under test connects or looks up a host outside loopback (R15.14), a global store has an unknown shape (C14), an error answer of a Pinned_Route_Handler outside `property()` is not checked with `expectError` (R22.4), an InvalidErrorResponse is recorded (R7.18), or a property input fails, in which case the seed, the input index, and the input are printed, without shrinking (R15.8).

**Scripts.** `run-tests.mjs` exits non-zero with a message when a Test_Script matches no Test_File or runs zero tests (R13.9), and when a Pinned_Route_Handler got no 2xx answer (R22.1). `check-production-start.mjs` runs every Start_Case even after a failure, prints each failed expectation with its Case_Output, stops every process it launched within 10 s, also on Ctrl+C, and exits 1 at the end (R14.8, R14.11).

## Testing Strategy

The Test_Suite runs on the built-in `node --test` with native type stripping, one process per Test_File, and the preload of C14; it installs no package (R15.1).

| Layer | Checks | Test_Files | Scripts |
|---|---|---|---|
| Module tests | Configuration, startup texts, catalog and envelope, request IDs, log entries, the wrapper, body readers, Payroll_Engine and Money_Module, Password_Module, Signing_Module, Failure_Limiter, Effective_Week_Rule | `src/lib/**/__tests__/` | `test:unit`, `test:security` |
| Route_Tests | The Pinned_Route_Handlers by area (R17, R19 to R21, R23, R24), the generic checks over every Route_Handler of the Route_Inventory (R22.2, R22.3), and malformed bodies (R11, R22.5) | `src/test/routes/` | `test:integration`, `test:security` |
| Static checks | Wrapper use, body reads, `process.env` use, Secure flags, error-code use, README codes, Env_Example, Existing_UI_Consumers, toolchain files, the CI workflow, KNOWN-WEAK labels | `src/test/static/` | `test:unit`, `test:security` |
| Script tests | Test discovery and categories, the route-coverage check, child environments, process cleanup, Start_Cases | `src/test/scripts/` | `test:unit`, `test:security` |
| Real start | Six Start_Cases of a real `next start` on the latest build | `scripts/check-production-start.mjs` | `check:production-start` |
| Pipeline | All of the above, on the merge commit of each pull request and on `main` | `.github/workflows/ci.yml` | CI_Pipeline |

**Property-based testing.** C14's seeded generator and property runner replace a package: `ECOURIER_TEST_SEED` (default 20261111) fixes every input, a failure prints the seed, the input index, and the input, and nothing shrinks. Pure properties draw at least 100 inputs, and route or password properties at least 20 (R15.12). Correctness Properties 1 to 15 run this way; Property 16 runs as examples over each Vendor state and override (R24.12).

**Example tests.** Each criterion that names specific values, such as messages, boundaries, cookies, and the reference Payslip, has example tests, and every error answer of a Pinned_Route_Handler outside a property is checked exactly with `expectError` (R22.4).

**Determinism and isolation.** A fixed clock, `TZ=UTC`, fixture IDs that restart per unit, a 0 ms Repository delay (D10), and a reset of every global store at each unit start give equal results on every machine and in any order (R15.4 to R15.11). Tests keep the Data_Source `mock` and refuse network access outside loopback, so no test reaches Supabase (R15.3, R15.13, R15.14).

**Coverage.** Every Route_Handler, later ones included, gets the generic checks; every Pinned_Route_Handler needs a 2xx answer in each run of `npm test` (R22.1); the Existing_Tests keep running unchanged, apart from `runtime.test.ts` (R15.9).

**Time.** About 30 to 70 seconds on the CI runner with concurrency 2 (C12); the time is printed and annotated, not enforced.

**Checks outside the Test_Suite.** The first pull request after the implementation shows the CI_Status_Check of the `ci-pipeline` job with its six stages; the first preview deployment shows the Startup_Guard status line in the Vercel function log (D14); and the README describes the manual `next dev` check of C3.
