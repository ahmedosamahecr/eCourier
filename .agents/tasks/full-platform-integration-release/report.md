# Full-platform integration release report

Date: 2026-11-10

## Release

- Live URL: https://ecourier.vercel.app
- Final Production commit: `888d1e59bab610a195692801302a97d50ff3bded`
- Main integration commit: `59d62a1c07d305bb11e8552187b1176b883e0ecc`
- Follow-up release fixes:
  - `ea158629d54b00fea57bc83d5ae8b64ed4a064da`: tenant logo on portal login and fresh branding reads
  - `44d239ffeb1fb45aa309ef9e6bafbd776632434a`: explicit manifest data-cache bypass
  - `888d1e59bab610a195692801302a97d50ff3bded`: fresh tenant state before tracking metadata and portal access
- Git author identity matched the identity on previously deployed commit `8540e9c`; no identity value was printed. This is secondary evidence only. The required direct comparison with authenticated Vercel account metadata was not captured, so the primary author-identity gate remains unproven.
- The original release contained exactly 56 reviewed files, 1,155 insertions, and 232 deletions. Protected local files and directories were absent from the integration commit.
- Migration dry run passed and reported the remote database up to date, including migration 0015.
- Staged secret scans passed. No env, key, backup, local secret value, service-role key, token, JWT, or private-key material was committed.

## Local release gates

- Node.js: 24.19.0, matching the deployment workflow's Node 24 major.
- TypeScript: passed with zero errors.
- ESLint: exited successfully with zero project rule findings. The installed ESLint parser emitted its existing TypeScript-version compatibility notice, so the stricter literal zero-warning gate was not met.
- Unit tests: 153/153 passed, 58 suites, zero failures, skips, cancellations, or TODOs.
- Production build: passed. The Windows runner required `NODE_OPTIONS=--max-old-space-size=4096` after a default-memory build process exhausted local memory; the GitHub Linux build passed without this local override.
- The original pre-commit record named `git diff --check`, not `git diff --cached --check`. No retained sanitized artifact proves that the cached form ran against the frozen release index, so this pre-commit gate remains unproven. Running it after release cannot recreate that evidence.

## Deployment

- Final GitHub Actions run: `42728402525`
- Run URL: https://github.com/aohijazi/eCourier/actions/runs/42728402525
- Workflow: `Verify and deploy`
- Result: success for the exact final head SHA.
- Successful steps: checkout, Node 24 setup, `npm ci`, type-check, lint, unit tests, pinned Vercel CLI installation, Production pull/build, prebuilt deployment, Ready inspection, HTTP checks, and promotion.
- Final deployment URL reported by the workflow: https://ecourier-9vylz1nhh-e-courier.vercel.app
- Vercel Ready evidence was present in the successful workflow log. The live alias returned HTTP 200 after promotion.
- Deployed-commit proof is the successful workflow run at the exact final SHA: it checked out that SHA, built it, deployed the prebuilt output, waited for Ready, checked the deployment URL, and promoted it in one job.

## Release-control deviations

- The initial integration commit `59d62a1` was fast-forwarded from `audit/full-platform-integration` to `main`.
- The three Production follow-up fixes were committed directly on `main` instead of returning to the release branch and fast-forwarding `main` after each fix. Published history was left intact.
- Local `main`, `origin/main`, and `HEAD` equal the final SHA, and the history is linear. No retained sanitized command transcript proves that every push used exactly `git push origin main:main` without force, so the required no-force push evidence remains unproven.
- These are historical process/evidence deviations. No source or published-history rewrite was attempted during review remediation.

## Production verification

All Production checks used a guarded harness restricted to `https://ecourier.vercel.app` and Supabase project `rxfsihfddvjyzzmbjupg`. It emitted only pass counts and non-sensitive status evidence.

- Baseline invariants: 8/8.
- Health and authentication: 12/12.
  - `/api/health` returned 200 with `no-store` and a small response with no sensitive configuration or row data.
  - Admin, tenant owner, applicant tracking, and courier portal authentication succeeded without printing credentials or cookies.
  - Cookie security and session-scope isolation checks passed.
  - A protected Route Handler returned 401 without a session, independently of middleware.
- Selective admin smoke: 21/21.
- Selective RBAC smoke: 52/52.
- Selective website smoke: 22/22.
- Pricing checks: 4/4.
  - Growth remained `149900` integer piasters.
  - Growth trial remained 14 days.
  - The public pricing page rendered 1,499 EGP and the 14-day trial from live data.
- Tenant propagation: 19/19.
  - Controlled theme, calculator, landing content, and synthetic logo changes propagated across separate requests to dashboard, tenant landing, tracking, portal login, and the web manifest.
  - Tracking and portal login rendered the uploaded tenant logo.
  - The web manifest returned `Cache-Control: no-store` and reflected the controlled theme change.
  - Every touched field was compared before restoration and restored exactly.
- Suspension and expiry enforcement: 18/18.
  - Suspension blocked new and existing staff operations, tenant landing and tracking content, tracking API, new and existing courier portal access, and new applications.
  - Read-only support access remained available; its write attempt returned `403 support_read_only`.
  - Effective expiry blocked staff, landing, tracking, and portal access.
  - Original subscription fields were restored exactly after compare-before-restore checks.
- Plan and atomic-limit checks: 28/28.
  - Route Handler denials returned `403` with `code=plan_limit` for payroll, payout export, courier portal login/account creation, optional services, tenant landing CMS, and custom branding.
  - Concurrent active-staff, service-zone, active-project, and active-courier races each produced exactly one successful creation and one `403 plan_limit` response.
  - All overrides were restored, and only the isolated synthetic tenant subtree was removed.
- Route crawl: 36/36 routes and 109/109 assertions.
  - Coverage included 14 admin pages, four dashboard pages, nine platform website pages, tenant application/tracking pages, and seven courier portal pages.
  - Every route met its expected status, Arabic RTL metadata, application-error checks, and sensitive-field checks.
- Final invariants: 14/14.

No HTTP check found an unexpected 5xx, application-error page, password hash, service secret, or other forbidden credential field. Applicant/staff response sanitization, cross-tenant 404 behavior, session-derived tenant access, and Route Handler authorization were exercised directly rather than inferred from navigation or middleware.

## Canonical smoke substitutions and skipped checks

The checked-in Production-unsafe scripts were not run unchanged. Their safe assertions were copied into an isolated harness and counted separately:

- `smoke-admin.mjs`: canonical 151/151 was not claimed. The safe Production subset passed 21/21. Temporary operator lifecycle checks were skipped because append-only audit references would prevent clean operator deletion. Demo-tenant and Growth mutations were replaced with an isolated synthetic tenant plus exact v-001 restore checks.
- `smoke-rbac.mjs`: canonical 108/108 was not claimed. The safe Production subset passed 52/52. Note creation on a legitimate applicant was skipped. Temporary staff lifecycle and limit behavior were tested on the isolated tenant instead.
- `smoke-site.mjs`: canonical 86/86 was not claimed. The safe Production subset passed 22/22. Publish/restore/version mutations were skipped to avoid overwriting a concurrent draft or live lineage. Support-role editor mutations were skipped to avoid retaining an operator referenced by append-only audit data.

These substitutions preserved legitimate Production state while retaining direct coverage of authentication, permissions, sanitization, editor validation, public rendering, contact lead visibility, storage headers, feature denials, and concurrent limits.

## Cleanup and preservation proof

- Final vendors: 4.
- Final staff: 5.
- Final applicants: 18.
- Growth monthly price: 149900 integer piasters.
- Growth trial: 14 days.
- The pre-existing non-smoke contact lead remained present and unchanged by hash.
- v-001 landing content, profile, logo, calculator, and subscription fields matched the captured pre-test values exactly.
- Demo owner login succeeded after cleanup.
- Site versions remained unchanged.
- Run-created leads, media, rate-limit rows, tenant logos/private files, overrides, staff, zones, projects, applicants, and sandbox tenants were removed selectively by recorded ownership and unique run markers.
- Private storage matched its baseline object set; zero run-created private test files remained.
- Marketing media and rate-limit rows matched their baseline sets.
- Append-only audit events were preserved.
- No whole repository snapshot was restored.
- The temporary verification harness and attempted screenshots were removed. The browser automation service and local Chrome launch were blocked by host policy, so no browser process remained to stop.
- Protected unstaged changes remain untouched: `.kiro/specs/production-guardrails/design.md` and `.kiro/specs/production-guardrails/requirements.md`.
- Protected untracked locations remain untouched: `.worktrees/` and `Brand Idenitity/`.
- Review remediation unstaged only the task artifacts and protected locations, without changing their contents. Fresh status evidence shows an empty index; the two protected documents remain modified and unstaged, while the task directory, `.worktrees/`, and `Brand Idenitity/` remain untracked.

## Backups

- Before Production mutation: `backups/ecourier-2026-11-09T22-25-31-657Z`
- After final cleanup: `backups/ecourier-2026-11-10T00-36-02-430Z`

Both backup paths are ignored by Git. Their contents were not printed.

## Limitations

- Connected Playwright could not start Chrome (`spawn UNKNOWN`), and direct headless Chrome was denied by host application policy. The authenticated/public HTTP crawl covered all 36 routes and RTL/error markers, but this run could not independently complete screenshot-based desktop/390px overflow inspection or collect a browser console/network trace. No visual pass claim is made.
- A separate local Vercel token was intentionally not requested. Vercel deployment/server logs beyond the successful GitHub Actions deployment output were therefore unavailable. The workflow's deployment checks and Production HTTP checks found no unexpected 5xx; no independent Vercel runtime-log completeness claim is made.
- The direct generated deployment URL could not be independently correlated through private Vercel API metadata. The exact-SHA GitHub workflow, successful prebuilt deploy/Ready checks/promotion, and healthy live alias provide the deployment evidence recorded here.
- Next.js 14.2.5 remains unsupported and predates the middleware bypass fix. The implemented protections run in Route Handlers and Server Components; a Next.js 16/React 19 upgrade remains pending.
- Operator TOTP is not implemented.
- The tenant editor still uses arrows for ordering and has no exact unsaved renderer preview.
- Platform-side oversight of tenant landing content is not implemented.
- The previously exposed bootstrap password must be rotated through `/admin/change-password`. This report does not reproduce it.

This evidence reduces release uncertainty but does not claim absolute certainty.
