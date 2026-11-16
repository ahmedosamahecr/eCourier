# Implementation Plan: Production Guardrails

## Overview

This plan implements Task 1 of the production-readiness roadmap for eCourier, adding pinned toolchain enforcement, validated configuration with fail-closed signing, request IDs, error envelopes with machine-readable codes, CI pipeline, and characterization tests of stable areas. The implementation follows the 15-component design (C1-C15) and covers all 24 requirements.

The task order respects component dependencies: foundation (C1-C4) → request handling infrastructure (C5-C9) → route migration (C10) → tooling and scripts (C11-C13) → comprehensive test coverage (C14-C15).

## Tasks

- [ ] 1. Implement pinned toolchain enforcement (C1)
  - [x] 1.1 Add engines field and .nvmrc file
    - Add `engines` field to package.json: `"node": "24.x"`, `"npm": "11.x"`
    - Create `.nvmrc` at repository root with content: `24.19.0\n` (single line ending)
    - Create `.npmrc` with `engine-strict=true` to enforce version checks
    - _Requirements: R1.1, R1.2, R1.14_

  - [-] 1.2 Create toolchain validation test
    - Create test file to verify Package_Manifest has correct engine ranges
    - Verify .nvmrc contains valid Node.js version from Supported_Toolchain
    - Test that engine-strict is enabled in .npmrc
    - _Requirements: R1.8_

  - [~] 1.3 Update README with toolchain documentation
    - Document Supported_Toolchain (Node.js 24.x, npm 11.x)
    - Document .nvmrc path and purpose
    - Document that npm ci/install stop on unsupported versions
    - _Requirements: R1.5_

- [ ] 2. Build configuration schema and validation (C2)
  - [x] 2.1 Create configuration schema module
    - Create `src/lib/config/schema.ts`
    - Define Config_Schema with all 8 variables (APP_SECRET, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_DATA_SOURCE, ECOURIER_DEMO_MODE, PLATFORM_BOOTSTRAP_EMAIL, PLATFORM_BOOTSTRAP_PASSWORD)
    - Define format rules, required modes, defaults, Env_Example_Placeholders, and Secret_Variable flags
    - _Requirements: R2.1_

  - [-] 2.2 Create configuration validator
    - Create `src/lib/config/validator.ts`
    - Implement Config_Validator that checks all format rules (R2.2 to R2.27)
    - Return Configuration_Problems with variable name, failed rule, fix action, and severity
    - Handle unparseable values without throwing (R2.21)
    - _Requirements: R2.2-R2.27_

  - [-] 2.3 Create configuration errors and redaction
    - Create `src/lib/config/errors.ts` with Configuration_Error class
    - Create `src/lib/config/redact.ts` for secret scrubbing (8+ character substrings)
    - Ensure Configuration_Error message names variable but contains no secret substrings
    - _Requirements: R2.16, R3.16, R4.10_

  - [~] 2.4 Create startup report module
    - Create `src/lib/config/startup-report.ts`
    - Implement message formatting for Configuration_Problems
    - Include APP_SECRET generation command in messages when needed
    - Include Demo_Mode suggestion for Production_Server without Supabase
    - _Requirements: R3.7, R3.8, R3.9_

  - [~] 2.5 Update .env.example
    - Add all Config_Schema variables with comments stating format rule, default, required modes, and Secret_Variable status
    - Use empty values or Env_Example_Placeholders for Production_Variables
    - Use defaults for other variables
    - _Requirements: R2.18, R2.22_

  - [~] 2.6 Create .env.example validation test
    - Test that .env.example lists every Config_Schema variable exactly once
    - Test that values match R2.22 rules (empty/placeholder for secrets, defaults for others)
    - Test that no unlisted variables appear without "not checked by validator" comment
    - Test that Secret_Variables don't have valid values
    - _Requirements: R2.19_

- [ ] 3. Implement Config_Accessor and Runtime_Mode detection (C3)
  - [-] 3.1 Create Runtime_Mode detection
    - Create `src/lib/config/accessor.ts` starting with `import 'server-only'`
    - Implement Runtime_Mode detection from NODE_ENV, NEXT_RUNTIME, NEXT_PHASE, and test marker
    - Unbundled processes without test marker count as Production_Server
    - _Requirements: R3.17, R4.6_

  - [~] 3.2 Implement Config_Accessor core
    - Read all Config_Schema variables from process.env into one globalThis snapshot
    - Expose functions to read validated values by variable name
    - Return Config_Schema defaults when validator treats variable as unset
    - Support test-only value overrides with test-scoped isolation
    - _Requirements: R4.1-R4.5, R4.7, R4.9_

  - [~] 3.3 Add Config_Accessor error handling
    - Raise Configuration_Error in Production_Server for missing/invalid required variables
    - Return defaults in Development/Test/Production_Build for invalid variables
    - Raise Configuration_Error when non-test code supplies values
    - _Requirements: R4.4, R4.5, R4.11_

  - [~] 3.4 Create process.env usage static scan
    - Add test that scans .ts/.tsx/.js/.jsx/.mjs/.cjs files under src/
    - Fail test if any file except Config_Accessor and test files uses process.env inappropriately
    - Report file and line for violations
    - _Requirements: R4.8_

- [ ] 4. Implement Startup_Guard and update signing (C4)
  - [~] 4.1 Create Startup_Guard
    - Create `src/lib/config/startup-guard.ts`
    - Run Config_Validator on process start in Development and Production_Server
    - Production_Server: exit with code 1 if problems found, write message to stderr naming all problems
    - Development: write warnings to stderr, continue server start
    - Write status line to stdout when validation passes
    - _Requirements: R3.1-R3.14, R3.17-R3.19_

  - [~] 4.2 Wire Startup_Guard to instrumentation hook
    - Create `src/instrumentation.ts` with register() function
    - Call runStartupGuard() from register()
    - Enable experimental.instrumentationHook in next.config.js
    - _Requirements: R3.1_

  - [~] 4.3 Update signing module to use Config_Accessor
    - Modify `src/lib/security/signing.ts` to read APP_SECRET through Config_Accessor
    - Raise Configuration_Error in Production_Server/Production_Build when APP_SECRET invalid
    - Use random key in Development/Test when APP_SECRET invalid
    - Keep secret substrings out of error messages
    - _Requirements: R5.1-R5.3, R5.9_

  - [~] 4.4 Remove APP_SECRET check from next.config.js
    - Remove the 32-character check that throws during next start
    - The Startup_Guard now handles this check and reports all problems together
    - _Requirements: R3.15, Behavior change BC15_

  - [~] 4.5 Update runtime.ts for new Secure cookie logic
    - Change secureSessionCookies() to check runtimeMode() === 'Production_Server'
    - Remove isProductionRuntime() function (no longer used)
    - Update cookie base constants in session files to use new secureSessionCookies()
    - _Requirements: R20.2, R23.9, Behavior change BC12_

  - [~] 4.6 Update platform bootstrap to use Config_Accessor
    - Modify `src/lib/platform/bootstrap.ts` to read PLATFORM_BOOTSTRAP_EMAIL and PLATFORM_BOOTSTRAP_PASSWORD through Config_Accessor
    - Remove computed process.env access
    - _Requirements: R4.13, Behavior change BC14_

  - [~] 4.7 Update dashboard login and admin layout for Data_Source check
    - Modify dashboard login page to read NEXT_PUBLIC_DATA_SOURCE through Config_Accessor
    - Modify admin console layout to read NEXT_PUBLIC_DATA_SOURCE through Config_Accessor
    - Show demo content when Data_Source is 'mock' (including unset, empty, whitespace)
    - _Requirements: R4.12, Behavior change BC13_

  - [~] 4.8 Rewrite src/lib/security/__tests__/runtime.test.ts
    - Update test to pin new mechanism (Runtime_Mode, Config_Accessor, Startup_Guard)
    - Replace old mechanism pins (NODE_ENV/VERCEL_ENV/VERCEL decisions, next.config.js check)
    - Keep test passing with new implementation
    - _Requirements: R15.9_

  - [~] 4.9 Create signing fail-closed validation test
    - Test that every exported Signing_Module function raises Configuration_Error in Production_Server/Production_Build when APP_SECRET invalid
    - Test random key generation in Development/Test
    - _Requirements: R5.10_

- [ ] 5. Create request ID service (C5)
  - [~] 5.1 Implement Request_ID_Service
    - Create `src/lib/http/request-context.ts`
    - Implement AsyncLocalStorage-based request context
    - Reuse well-formed inbound x-request-id headers (1-128 chars, allowed chars only)
    - Generate v4 UUIDs for missing/malformed headers
    - Ensure no duplicate IDs across requests or restarts
    - _Requirements: R6.1-R6.4, R6.7-R6.9_

  - [~] 5.2 Create Request_ID_Service tests
    - Test reuse of valid inbound x-request-id
    - Test generation for missing/malformed headers
    - Test uniqueness across concurrent requests
    - Test that generated IDs are RFC 9562 v4 UUIDs
    - _Requirements: R6.1-R6.4_

- [ ] 6. Build Error_Code_Catalog and envelope builders (C6)
  - [~] 6.1 Create Error_Code_Catalog
    - Create `src/lib/http/error-codes.ts`
    - Define catalog with 20 codes, each mapped to one HTTP status and meaning
    - Include codes: invalid_request, validation_failed, invalid_credentials, session, forbidden_origin, password_change_required, forbidden, not_found, conflict, duplicate, payload_too_large, unsupported_media_type, rate_limited, internal_error, storage_full, support_read_only, tenant_inactive, plan_limit, stale_revision, unavailable
    - Document extra properties per code (key for plan_limit, errors for validation_failed, status and database for unavailable)
    - _Requirements: R7.4, R7.5, D13_

  - [~] 6.2 Create envelope builders
    - Create `src/lib/http/envelope.ts`
    - Implement coded error builders that construct Error_Envelopes
    - Each builder takes message, request_id, optional field, and code-specific properties
    - Ensure flat structure: error, code, request_id, field (optional), extra properties per catalog
    - _Requirements: R7.1-R7.3, R7.6, D3_

  - [~] 6.3 Update README with error code list
    - Add section listing all Error_Code_Catalog codes with HTTP status and meaning
    - Keep list synchronized with catalog
    - _Requirements: R7.14_

  - [~] 6.4 Create unknown-code validation test
    - Test that fails if route returns code not in Error_Code_Catalog
    - Test that fails if README list differs from catalog
    - _Requirements: R7.18_

- [ ] 7. Implement withApiRoute wrapper (C7)
  - [~] 7.1 Create withApiRoute wrapper
    - Create `src/lib/http/route.ts`
    - Wrap handler function to establish request context with Request_ID
    - Add x-request-id header to every response
    - Catch Unexpected_Errors and return 500 envelope (JSON) or 500 plain text (files route)
    - Write Error_Log_Entry for every 4xx-5xx response
    - Map uncoded JSON errors to catch-all codes by status
    - _Requirements: R6.5-R6.6, R7.8-R7.9, R7.15, R8.1-R8.4, R9.1-R9.2_

  - [~] 7.2 Implement Error_Log_Entry writing
    - Write structured JSON log entries (one line per entry, no internal newlines)
    - Include: timestamp (ISO 8601 UTC with ms), severity (warning for 4xx, error for 5xx), request_id, method, path, status, code, field (when present)
    - For Unexpected_Errors: include error name, message, and stack trace (each ≤4000 chars)
    - _Requirements: R9.1-R9.4_

  - [~] 7.3 Implement log redaction
    - Redact 8+ character substrings of Secret_Variable values
    - Redact 43+ character runs of signing signature chars (A-Za-z0-9-_)
    - Redact 14+ digit runs (ASCII digits, Arabic-Indic, Extended Arabic-Indic)
    - Apply to request path, error name, message, and stack trace
    - _Requirements: R8.5, R9.5_

  - [~] 7.4 Create route wrapper static scan
    - Add test that scans all Route_Files
    - Fail if any exported handler is not wrapped by withApiRoute
    - Report file and line for violations
    - _Requirements: R6.5, R11.8_

- [ ] 8. Create safe body readers (C8)
  - [~] 8.1 Implement JSON body reader
    - Create safe JSON reader in `src/lib/http/body-readers.ts`
    - Return Unreadable_Body result (not exception) for: empty body, invalid JSON, non-object top-level value
    - Return parsed object for valid JSON object
    - _Requirements: R11.1-R11.3_

  - [~] 8.2 Implement multipart body reader
    - Create safe multipart reader in `src/lib/http/body-readers.ts`
    - Check Content-Type header for multipart/form-data (case-insensitive)
    - Return Unreadable_Body result (not exception) for: missing/wrong content-type, invalid multipart format
    - Return parsed FormData for valid multipart
    - _Requirements: R11.4_

  - [~] 8.3 Create body reading static scan
    - Add test that scans all Route_Files
    - Fail if any file reads body via json(), formData(), text(), arrayBuffer(), or blob() directly
    - Allow only reads through src/lib/http/ modules
    - Report file and line for violations
    - _Requirements: R11.8_

- [ ] 9. Update Session_Guards to use coded envelopes (C9)
  - [~] 9.1 Update Staff_Guard (requireStaff, requireStaffApplicant)
    - Modify `src/lib/staff/session.ts`
    - Use coded envelope builders for all refusals
    - Use forbidden_origin for non-same-origin (403, طلب غير مسموح)
    - Use session for missing/invalid session (401, سجّل الدخول أولًا)
    - Use password_change_required for must-change flag (403, غيّر كلمة المرور المؤقتة أولًا)
    - Use forbidden for missing permission (403, ليس لديك صلاحية لهذا الإجراء)
    - Return 404 for wrong-vendor applicant (requireStaffApplicant)
    - _Requirements: R7.9, R7.12, R7.16, R7.17, R10.6, R23.2-R23.5_

  - [~] 9.2 Update Operator_Guard (requireAdmin, requireAdminTenant)
    - Modify `src/lib/platform/session.ts`
    - Use coded envelope builders for all refusals
    - Same code mapping as Staff_Guard (forbidden_origin, session, password_change_required, forbidden)
    - Return 404 for unknown tenant (requireAdminTenant)
    - _Requirements: R7.9, R7.12, R7.16, R7.17, R10.6_

  - [~] 9.3 Update Support_Session handling
    - Ensure Staff_Guard identifies Support_Sessions correctly
    - Use support_read_only code for non-GET/HEAD refusals of Support_Sessions
    - _Requirements: R7.19_

- [ ] 10. Migrate all Route_Handlers to coded envelopes (C10)
  - [~] 10.1 Migrate Pinned_Route_Handlers (24 routes)
    - Wrap each handler with withApiRoute
    - Use safe body readers for JSON_Body_Handlers and Multipart_Handlers
    - Replace manual error responses with coded envelope builders
    - Map existing errors to catalog codes: invalid_request (400 Unreadable_Body), validation_failed (400 missing/invalid input), invalid_credentials (401 sign-in), session (401 session), forbidden_origin (403 origin), not_found (404), duplicate (409 POST /api/applicants), conflict (409 other), payload_too_large (413), unsupported_media_type (415), rate_limited (429), internal_error (500), storage_full (507), tenant_inactive (403 non-operating), plan_limit (403 entitlement), unavailable (503)
    - Keep HTTP statuses, error messages, and field values unchanged per Baseline_Response (except BC1-BC18 changes)
    - Routes: POST /api/applicants, POST /api/track, POST /api/track/documents, GET /api/files/[fileId], 8 under /api/applicants/[id]/, 6 under /api/portal/, 6 under /api/payroll/
    - _Requirements: R7.1-R7.3, R7.7-R7.11, R7.15-R7.17, R7.19-R7.21, R10.1-R10.7, R11.1-R11.7, D4_

  - [~] 10.2 Migrate Generic_Route_Handlers (74 routes at baseline)
    - Wrap each handler with withApiRoute
    - Use safe body readers where applicable
    - Replace manual error responses with coded envelope builders
    - Routes under: /api/admin/, /api/branches/, /api/health, /api/projects, /api/services, /api/site/, /api/staff/, /api/supervisors, /api/vendors/, /api/zones
    - _Requirements: R7.1-R7.3, R7.7, R7.15-R7.17, R7.21, R10.1-R10.7, D4_

  - [~] 10.3 Apply specific behavior changes from requirements
    - BC5: Update PATCH /api/applicants/[id]/supervisor and PATCH /api/applicants/[id]/work to return 400 invalid_request for Unreadable_Body (was 200 with side effects or 500)
    - BC5: Update POST /api/track to return 400 invalid_request for Unreadable_Body including null (was 500 or 400)
    - BC5: Update POST /api/track to return 400 for non-string code/phone values (was 500)
    - BC16: Update GET /api/health to return 503 unavailable with message الخدمة غير متاحة حاليًا plus status and database properties (was plain error)
    - BC17: Update POST /api/applicants to send tenant_inactive code with 403 for non-operating vendor (matching POST /api/track and POST /api/portal/login)
    - _Requirements: R7.21, R11.1-R11.6, Behavior changes BC5, BC16, BC17_

- [ ] 11. Create npm scripts and CI infrastructure (C11)
  - [~] 11.1 Create/update npm scripts
    - Update existing scripts: lint (fail on warnings), typecheck, test, build
    - Add new scripts: test:unit, test:integration, test:security, test:payroll, check:production-start, verify
    - lint: run ESLint with --max-warnings 0
    - typecheck: run tsc --noEmit on all TypeScript (including tests)
    - test: run all Test_Files, exit with non-zero if 0 tests ran
    - test:unit, test:integration, test:security: run respective category, exit non-zero if 0 tests
    - test:payroll: run Test_Files under src/lib/payroll/ and src/lib/__tests__/, exit non-zero if 0 tests
    - verify: run lint, typecheck, test, build, check:production-start in sequence
    - _Requirements: R13.1-R13.9, R13.13, Behavior change BC10, BC11, BC18_

  - [~] 11.2 Create test category validation
    - Add test that verifies each Test_File runs under exactly one of test:unit, test:integration, test:security
    - Assign files to first matching category: security → integration → unit
    - _Requirements: R13.5-R13.6_

  - [~] 11.3 Create .github/workflows/ci.yml
    - Create CI_Pipeline workflow separate from Deploy_Workflow
    - Run on: pull requests (no merge conflicts), pushes to Default_Branch
    - Stages: install (npm ci), lint, type-check, test, build, production-start-check
    - Run on Node.js version from .nvmrc (Linux runner, specific OS version)
    - Use no secrets except GITHUB_TOKEN (read-only contents, no other permissions)
    - Reference external actions by full 40-char commit SHA
    - Timeout: 20 minutes
    - Exit with failure if any stage exits non-zero
    - Set no Config_Schema variables or NODE_ENV in environment
    - _Requirements: R12.1-R12.20, D1_

  - [~] 11.4 Update README with CI documentation
    - Document CI_Status_Check name
    - Document branch protection settings (require CI pass, branch up-to-date)
    - Document that CI uses no secrets and can run on fork PRs
    - _Requirements: R12.17_

- [ ] 12. Implement Production_Start_Check (C12)
  - [~] 12.1 Create Production_Start_Check script
    - Create script as npm script: check:production-start
    - Run 6 Start_Cases with synthetic Config_Schema values
    - Cases: (1) all unset via npm start, (2) all unset via next start, (3) all unset via next start with NODE_ENV=development, (4) only APP_SECRET set via npm start, (5) all Production_Variables + mock Data_Source + ECOURIER_DEMO_MODE=false via npm start, (6) only APP_SECRET + ECOURIER_DEMO_MODE=true via npm start
    - Generate new random values for Production_Variables on each run (meet format rules)
    - Launch server processes with empty values for unset Config_Schema variables, no NODE_ENV (except case 3)
    - _Requirements: R14.1-R14.6, R14.9_

  - [~] 12.2 Implement Start_Case validation
    - Case 1-3: require exit code 1 within 60s, no HTTP response, Case_Output names every Production_Variable
    - Case 4: require exit code 1 within 60s, no HTTP response, Case_Output names every Supabase_Variable
    - Case 5-6: require HTTP 200 response to GET / within 60s, Case_Output has startup status line and memory warning
    - Send probes to 127.0.0.1 at intervals ≤1s until response/exit/60s
    - _Requirements: R14.1-R14.4, R14.10_

  - [~] 12.3 Implement secret leak detection
    - Check Case_Output for Secret_Variable values or 8+ character substrings
    - Fail Start_Case if found
    - _Requirements: R14.7_

  - [~] 12.4 Implement process cleanup
    - Stop all launched processes (including children) within 10s on pass/fail/Ctrl+C
    - Clean up before next Start_Case or exit
    - _Requirements: R14.8_

  - [~] 12.5 Implement failure reporting
    - Run all 6 cases even if some fail
    - Report: start command, set Config_Schema variables, failed expectations, Case_Output for each failure
    - Exit with code 1 if any case fails
    - _Requirements: R14.11_

- [ ] 13. Create test harness infrastructure (C13)
  - [~] 13.1 Create Node.js test runner preload
    - Create preload module for --import flag
    - Resolve @/ path alias (tsconfig.json mapping)
    - Resolve extensionless imports (.ts, .tsx, .js, .jsx)
    - Resolve next/* subpaths from node_modules/next/dist/
    - Map server-only to empty module
    - Map react to next/dist/compiled/react (exports cache for React 18.3.1)
    - _Requirements: R15.1, R15.9_

  - [~] 13.2 Implement test environment setup
    - Delete all Config_Schema variables and NEXT_PUBLIC_* from process.env in preload
    - Set Runtime_Mode to Test
    - Keep Data_Source as mock (R15.13)
    - Fix date/time at default instant (Africa/Cairo) or test-specified instant
    - Allow test-local time override without affecting other tests
    - _Requirements: R15.5, R15.13_

  - [~] 13.3 Create network guard
    - Refuse all connections and lookups except: localhost, 127.0.0.0/8, ::1
    - Fail test with message naming the host
    - _Requirements: R15.14_

  - [~] 13.4 Implement Route_Inventory discovery
    - Parse Route_Files at test run time to build Route_Inventory
    - Discover exported HTTP method handlers
    - Make available to Route_Tests
    - _Requirements: R15.2_

  - [~] 13.5 Implement test isolation and seeding
    - Give each test clean in-memory state: Repository with Seeded_Demo_Data, no files, no Failure_Limiter counts
    - Implement seeded random generator (seed from env var or default seed)
    - Make generator available to Property_Tests
    - Ensure deterministic results for same seed across runs
    - _Requirements: R15.4, R15.7, R15.11_

  - [~] 13.6 Implement Property_Test runner
    - Create property test runner (no package installation allowed)
    - Generate at least 100 inputs per property (or 20 for slow properties)
    - Report seed and failing input in failure messages
    - _Requirements: R15.7, R15.8, R15.12_

  - [~] 13.7 Create test determinism infrastructure
    - Fix random values (IDs, codes, salts, OTPs, Request_IDs) per seed
    - Remove 120ms Repository delay in Test mode
    - Ensure same results on Windows and Linux, different time zones, different env vars/Env_Files
    - _Requirements: R15.4, R15.10, D10_

- [ ] 14. Implement characterization tests for stable modules (C14)
  - [~] 14.1 Create Payroll_Engine characterization tests
    - Test reference case returns gross 469,800, deduction total 5,000, net 464,800, no exceptions (R16.8)
    - Test net = gross - deduction total for all Valid_Week_Inputs (R16.1)
    - Test gross = sum of earning lines, deduction total = sum of deduction lines (R16.2)
    - Test 7 days in ascending order with correct day/night orders (R16.3)
    - Test worked days = days with orders ≥1 (R16.4)
    - Test all amounts are safe integers (R16.5)
    - Test results identical for same input regardless of day entry order (R16.6)
    - Test RangeError for invalid inputs (R16.7)
    - Test day totals, gross, and deduction calculations (R16.13-R16.14)
    - Test Payslip_Exception order and conditions (R16.15)
    - _Requirements: R16.1-R16.15_

  - [~] 14.2 Create Money_Module characterization tests
    - Test parseEgpToPiasters roundtrip with piastersToInput for 1 to 10^12 piasters (R16.9)
    - Test parseEgpToPiasters roundtrip with formatPiastersFigure for 0 to 10^12 (R16.10)
    - Test piastersToInput returns empty string for 0 (R16.11)
    - Test parseEgpToPiasters returns null for invalid inputs (R16.12)
    - _Requirements: R16.9-R16.12_

  - [~] 14.3 Create Password_Module characterization tests
    - Test hashPassword produces Stored_Hash with cost 32768, 22-char salt, 43-char hash (R18.5)
    - **CRITICAL BC6**: Test verifyPassword accepts costs 1024-32768 and rejects 65536-1048576 (scrypt memory limit)
    - Test verifyPassword returns true for correct password (R18.1)
    - Test verifyPassword returns false for different passwords (case-sensitive) (R18.2)
    - Test verifyPassword returns true for NFKC-equivalent strings (R18.3)
    - Test verifyPassword returns false for malformed Stored_Hash (R18.4)
    - Test portal password rule: 8-64 UTF-16 code units, ≥1 digit, ≥1 other (R18.6)
    - Test portal username rule and normalization (R18.7-R18.8)
    - Test one-time password generation: 10 chars, no 0/1/i/I/l/L/o/O, ≥1 letter, ≥1 digit, unique (R18.9)
    - Test verifyPassword against reference Stored_Hash from baseline (R18.13)
    - Test Password_Samples from multiple ranges (ASCII, Arabic letters, Arabic-Indic digits, full-width Latin, Arabic presentation forms)
    - _Requirements: R18.1-R18.9, R18.13, Behavior change BC6_

  - [~] 14.4 Create Signing_Module characterization tests
    - Test creation and verification of all 6 Signed_Value_Kinds before Expiry_Time (R5.5)
    - Test rejection of altered, wrong-key, wrong-kind, expired, and wrong-password-hash tokens (R5.6-R5.8)
    - Test backward compatibility: values from baseline still verify (R5.4)
    - Use reference signed values recorded from Signing_Module at baseline
    - _Requirements: R5.4-R5.8_

  - [~] 14.5 Create Request_Guard characterization tests
    - Test same-origin check with Origin header: parse as URL, compare Origin_Host to Host/X-Forwarded-Host (R18.10)
    - Test same-origin check without Origin: check Sec-Fetch-Site = 'same-origin' (R18.14)
    - Test size-limited body readers reject Content-Length > limit and stream > limit bytes (R18.11)
    - _Requirements: R18.10-R18.11, R18.14_

  - [~] 14.6 Create Failure_Limiter characterization tests
    - Test key reported as blocked when open window has ≥failure limit failures (R18.12)
    - Test window opens on first failure, closes after window length
    - Test reset discards open window for that key only (R18.15)
    - Test Data_Source mock behavior (process memory counters)
    - _Requirements: R18.12, R18.15_

  - [~] 14.7 Create Effective_Week_Rule characterization tests
    - Test current Week_Start = Week_Start containing Cairo_Date of current instant (R21.1)
    - Test effective week = current Week_Start when no Payslip or draft Payslip (R21.2)
    - Test effective week = next Week_Start when current week Payslip is published/paid (R21.3)
    - Test across Saturday 23:59:59 → Sunday 00:00:00 boundary
    - _Requirements: R21.1-R21.3_

- [ ] 15. Implement comprehensive Route_Tests (C15)
  - [~] 15.1 Create Bare_Request smoke tests
    - Send Bare_Request to every Route_Handler in Route_Inventory
    - Assert status 200-499 (except GET /api/health → 503)
    - Assert exactly one x-request-id header
    - For JSON_API_Routes with 4xx: assert Error_Envelope with catalog code
    - Fail test naming Route_Handler if any assertion fails
    - _Requirements: R22.2_

  - [~] 15.2 Create Session_Guard refusal tests
    - Send Bare_Request to every Session_Guarded_Handler
    - Assert not 2xx
    - Assert Repository data and stored files unchanged
    - Fail test naming Route_Handler if any assertion fails
    - _Requirements: R22.3_

  - [~] 15.3 Create Pinned_Route_Handler success coverage test
    - Fail test if any Pinned_Route_Handler answered no request with 200-299 during npm test
    - Report Route_Handler name
    - _Requirements: R22.1_

  - [~] 15.4 Create applications and tracking characterization tests
    - Test POST /api/applicants: criterion-by-criterion rule checks (R19.1-R19.17)
    - Test POST /api/track: matching logic, response shape, session token, rate limiting (R19.18-R19.23)
    - Test POST /api/track/documents: session check, type/date/file rules, note addition (R19.24-R19.27)
    - Test PATCH /api/applicants/[id]/status: status transitions, not-found (R19.28-R19.30)
    - Test POST /api/applicants/[id]/portal-account: username rules, OTP generation, notes (R19.31-R19.34)
    - Send requests with Unrestricted_Vendor Staff_Session (supervisor_full role)
    - _Requirements: R19.1-R19.35_

  - [~] 15.5 Create courier portal characterization tests
    - Test POST /api/portal/login: success response, cookie attributes, rate limiting (R20.1-R20.7)
    - Test POST /api/portal/password: password change, session update, rate limiting (R20.8-R20.14)
    - Test PATCH /api/portal/payout-method: payout details update, validation (R20.15-R20.16)
    - Test POST /api/portal/logout: cookie clearing (R20.17)
    - Test same-origin enforcement (R20.18)
    - Verify Secure attribute in Production_Server mode (R20.2)
    - _Requirements: R20.1-R20.18_

  - [~] 15.6 Create payroll lifecycle characterization tests
    - Test PATCH /api/payroll/payslips/[id]/status actions: publish, unpublish, pay, reopen (R17.1-R17.11)
    - Test action validation and 404/409 responses (R17.12-R17.15)
    - Test note addition for status changes (R17.16)
    - Test PUT /api/payroll/payslips: create, recalculate, refresh_terms (R17.17-R17.23)
    - Test service fee deduction lines (R17.24)
    - Test GET /api/payroll/weeks/[weekStart]/payout-sheet with/without status=all (R17.25-R17.26)
    - Test Portal_Data_Module filters draft Payslips (R17.28-R17.29)
    - Test rollback on 4xx responses (R17.27)
    - Send requests with Unrestricted_Vendor Staff_Session (supervisor_full role)
    - _Requirements: R17.1-R17.30_

  - [~] 15.7 Create subscriptions characterization tests
    - Test GET /api/portal/subscriptions: response structure, effective week (R21.4)
    - Test POST /api/portal/subscriptions subscribe: creates subscription, adds note (R21.5)
    - Test POST /api/portal/subscriptions cancel: sets end week or removes subscription (R21.6-R21.7)
    - Test validation errors and 404/409 responses (R21.8-R21.14)
    - Test rollback on 4xx responses (R21.15)
    - _Requirements: R21.4-R21.15_

  - [~] 15.8 Create Staff_Guard characterization tests
    - Test same-origin requirement for non-GET/HEAD (R23.2)
    - Test session requirement (R23.3)
    - Test password-change-required refusal (R23.4)
    - Test permission requirement (R23.5)
    - Test activations-only constraint on PATCH /api/applicants/[id]/status (R23.6)
    - Test vendor isolation (R23.7-R23.8)
    - Test Secure attribute in Production_Server (R23.9-R23.10)
    - Test each of 14 Pinned_Staff_Handlers with correct/missing permission
    - _Requirements: R23.1-R23.10_

  - [~] 15.9 Create tenant state and plan enforcement characterization tests
    - Test POST /api/applicants with non-Operating_Vendor (R24.1)
    - Test POST /api/track with non-Operating_Vendor (R24.2)
    - Test POST /api/portal/login with non-Operating_Vendor or missing courier_portal entitlement (R24.3-R24.4)
    - Test portal routes reject sessions of non-operating/missing-entitlement vendors (R24.5-R24.6)
    - Test Staff_Handlers reject sessions of non-Operating_Vendors (R24.7)
    - Test staff routes enforce feature entitlements (payroll, payroll_export, courier_portal) (R24.8)
    - Test PATCH /api/applicants/[id]/status enforces max_active_couriers limit (R24.9)
    - Test session revival when vendor becomes Operating_Vendor again (R24.10)
    - Test Support_Session bypasses tenant/plan checks for GET requests (R24.11)
    - Test with suspended and expired trial vendors, entitlement overrides
    - _Requirements: R24.1-R24.12_

  - [~] 15.10 Create Property_Tests for malformed bodies
    - Generate bodies for each JSON_Body_Handler that is Pinned_Route_Handler
    - Include: non-JSON, JSON non-object (array/string/number/boolean/null), objects with wrong-type properties
    - Assert 400-499 status (R11.1-R11.3)
    - Send one valid body per handler to confirm no false positives (R22.6)
    - Generate at least 20 bodies per handler: ≥5 non-JSON, ≥1 per non-object type, ≥5 wrong-type properties
    - _Requirements: R11.1-R11.3, R22.5-R22.6_

  - [~] 15.11 Create Known_Weak_Behavior labeling
    - Add `KNOWN-WEAK(Task <n>)` or `KNOWN-WEAK(unplanned)` to test names pinning weak behaviors
    - Keep tests non-skipped, non-todo
    - _Requirements: R22.7_

  - [~] 15.12 Create comprehensive test assertions
    - Assert status, error, code, field (or absence) for every Pinned_Route_Handler 4xx-5xx response
    - Assert request_id equals x-request-id header
    - Assert Repository/file rollback on 4xx
    - _Requirements: R22.4_

- [ ] 16. Final integration and documentation (Checkpoint)
  - [~] 16.1 Run full verification suite
    - Execute `npm run verify` (lint, typecheck, test, build, check:production-start)
    - Ensure all 21 existing tests pass (only runtime.test.ts rewritten)
    - Ensure all new characterization tests pass
    - Confirm 0 TypeScript errors, 0 ESLint warnings
    - Confirm all 6 Start_Cases pass
    - _Requirements: All_

  - [~] 16.2 Update README with complete documentation
    - Document Runtime_Mode and Config_Schema
    - Document required variables per mode and Demo_Mode effect
    - Document Browser_Exposed_Variable build-time copying
    - Document test seed environment variable
    - Document verify script reproduces CI
    - Document error code catalog and meanings
    - Already done: toolchain, CI branch protection
    - _Requirements: R2.20, R3.5_

  - [~] 16.3 Verify behavior change checklist
    - BC1: Production_Server refuses to start when config missing/invalid ✓
    - BC2: HMAC signing fails closed in production (no random keys) ✓
    - BC3: API error bodies have code and request_id, responses have x-request-id ✓
    - BC4: Unexpected_Errors return 500 envelope (not empty 500) ✓
    - BC5: Malformed bodies get 4xx (not crash or 200 with side effects) ✓
    - BC6: verifyPassword returns false for costs 65536-1048576 (was exception) ✓
    - BC7: npm ci/install stop on unsupported Node.js/npm version ✓
    - BC8: APP_SECRET format rule rejects certain 32+ char values ✓
    - BC9: API writes Error_Log_Entry for every 4xx-5xx response ✓
    - BC10: npm run lint fails on ESLint warnings ✓
    - BC11: npm run test:payroll runs only payroll and money tests ✓
    - BC12: Session_Cookies get Secure in Production_Server (not by NODE_ENV) ✓
    - BC13: Dashboard/admin show demo content for empty/whitespace/mock (case-insensitive) ✓
    - BC14: Platform bootstrap reads variables through Config_Accessor ✓
    - BC15: next.config.js no longer throws on short APP_SECRET ✓
    - BC16: GET /api/health returns 503 unavailable code ✓
    - BC17: POST /api/applicants sends tenant_inactive code ✓
    - BC18: npm run verify runs all 5 stages in order ✓
    - _Requirements: Behavior changes section_

  - [~] 16.4 Verify no regressions in Existing_UI_Consumers
    - Confirm existing client components work without changes (except others' changes)
    - Test that staffErrorMessage and adminErrorMessage redirect on 401 status
    - Test that website editor reads errors object from validation_failed responses
    - _Requirements: R10.8-R10.9_

  - [~] 16.5 Confirm Route_Inventory coverage
    - Verify all 98 Route_Handlers (24 Pinned + 74 Generic at baseline) wrapped with withApiRoute
    - Verify all pass Bare_Request smoke test
    - Verify all Session_Guarded_Handlers refuse Bare_Requests
    - Verify all Pinned_Route_Handlers have at least one 200-299 success test
    - _Requirements: R22.1-R22.3_

## Notes

- **Breaking Change BC6 requires careful handling**: The Password_Module now rejects stored hashes with costs 65,536 to 1,048,576 (which break scrypt's 64 MiB memory limit) by returning false instead of throwing. Test this transition carefully in 14.3.
- **Runtime_Mode drives all environment-dependent behavior**: Production_Server, Development, Test, and Production_Build each have specific config requirements and signing behavior. The Config_Accessor and Startup_Guard coordinate this.
- **Baseline_Commit 888d1e5**: All characterization tests pin behavior at this commit. If facts changed after 888d1e5 but before implementation starts, tests pin the Baseline_Commit behavior and the report lists differences (D15).
- **Route migration (Task 10) is comprehensive**: Every Route_Handler gets withApiRoute wrapper and coded envelopes. This is the largest migration surface (98 handlers at baseline).
- **Test isolation is critical**: Each test starts from clean Seeded_Demo_Data with fixed date/time. No test affects another. Seeds make Property_Tests reproducible.
- **Known_Weak_Behaviors are labeled, not fixed**: Tests pin current behavior even when weak, marked `KNOWN-WEAK(Task <n>)` for later tasks to address.
- **CI runs with no secrets**: The CI_Pipeline uses only the read-only GITHUB_TOKEN, so it can check pull requests from forks.
- **Secure cookies by Runtime_Mode**: Session_Cookies get Secure attribute exactly in Production_Server, whatever NODE_ENV says (BC12).
- Tasks marked with `*` are optional. Optional tasks can be skipped for faster MVP iteration.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1"] },
    { "id": 1, "tasks": ["1.2", "2.2", "2.3", "3.1"] },
    { "id": 2, "tasks": ["1.3", "2.4", "3.2"] },
    { "id": 3, "tasks": ["2.5", "3.3"] },
    { "id": 4, "tasks": ["2.6", "3.4", "4.1", "5.1", "6.1"] },
    { "id": 5, "tasks": ["4.2", "4.3", "5.2", "6.2"] },
    { "id": 6, "tasks": ["4.4", "4.5", "4.6", "4.7", "6.3", "7.1"] },
    { "id": 7, "tasks": ["4.8", "4.9", "6.4", "7.2", "7.3", "8.1"] },
    { "id": 8, "tasks": ["7.4", "8.2"] },
    { "id": 9, "tasks": ["8.3", "9.1", "9.2", "13.1"] },
    { "id": 10, "tasks": ["9.3", "13.2", "13.3"] },
    { "id": 11, "tasks": ["10.1", "13.4"] },
    { "id": 12, "tasks": ["10.2", "13.5", "13.6", "14.1"] },
    { "id": 13, "tasks": ["10.3", "13.7", "14.2", "14.3"] },
    { "id": 14, "tasks": ["11.1", "14.4", "14.5", "14.6", "14.7"] },
    { "id": 15, "tasks": ["11.2", "11.3", "12.1"] },
    { "id": 16, "tasks": ["11.4", "12.2", "15.1"] },
    { "id": 17, "tasks": ["12.3", "12.4", "15.2", "15.3", "15.4"] },
    { "id": 18, "tasks": ["12.5", "15.5", "15.6"] },
    { "id": 19, "tasks": ["15.7", "15.8", "15.9"] },
    { "id": 20, "tasks": ["15.10", "15.11", "15.12"] },
    { "id": 21, "tasks": ["16.1"] },
    { "id": 22, "tasks": ["16.2", "16.3", "16.4", "16.5"] }
  ]
}
```
