# eCourier full-platform integration release evidence

The release history contains the frozen 56-file integration change and three narrow tenant-state fixes. The report records guarded Production verification, selective cleanup, both backups, and exact final invariants while separating passes from unavailable evidence. The prior index contamination is resolved, and all protected work remains outside the index. Watch for: **confirmed, accepted risk** the run did not retain proof of the cached whitespace check, direct Vercel-account identity comparison, literal zero-warning lint output, or exact non-force push command; **confirmed, accepted risk** follow-up fixes were committed directly on `main`; **confirmed, accepted risk** browser visual diagnostics, independent Vercel logs, and direct deployment-metadata correlation were safely skipped and are not claimed as passes.

**Verdict**: APPROVED

## High-level view

Git history is linear from the recorded base through the integration commit and three focused fixes. The integration commit matches the frozen 56-file, 1,155-insertion, 232-deletion manifest; the follow-ups touch only five portal, tracking, manifest, and session files. `HEAD`, local `main`, and `origin/main` equal the reported final SHA.

Current status has an empty index. The two protected guardrail documents remain modified but unstaged, while the task directory, nested worktree location, and brand assets remain untracked, matching the initial setup record.

TypeScript, 153 tests, the release build, the value-free secret scan, and migration dry run are reported as passing. The cached whitespace check, primary Vercel identity comparison, literal zero-warning lint criterion, direct-on-main fixes, and no-force transcript are explicitly marked unproven or deviant rather than presented as successful.

The final Actions run is reported successful at the exact final SHA through checkout, verification, prebuilt deployment, Ready inspection, HTTP checks, and promotion. Direct Vercel API correlation was unavailable, so the report preserves that stronger evidence gap as an accepted limitation.

Production evidence gives concrete totals for health/authentication, selective smokes, pricing, propagation, suspension and expiry, feature denials, atomic races, and the 36-route crawl. Host policy prevented screenshots, viewport checks, browser diagnostics, and independent Vercel log collection; the report makes no pass claim for them.

Cleanup used exact capture, compare-before-restore checks, ownership-based deletion, and no snapshot rollback. Final evidence records 4 vendors, 5 staff, 18 applicants, Growth at 149900 integer piasters with trial 14, the preserved legitimate lead hash, restored v-001 landing/profile/subscription fields, working demo owner access, zero run-created private files, and the final ignored backup path.

<details>
<summary>Issues (0)</summary>

No blocking findings remain. The historical evidence gaps and safe skips are explicit accepted risks, not upgraded pass claims.

</details>

<details>
<summary>Details</summary>

## Frozen scope and protected work

The integration manifest is limited to tenant access and entitlements, atomic limits, tenant landing and branding propagation, related tests/smokes, documentation, and migration 0015. The later patches only bypass stale page/manifest reads, render the tenant brand on portal login, and refresh tenant state before tracking metadata and portal-session access.

The setup artifact and current status place the same four protected locations outside the index. None appears in the committed release range, and the task artifacts also remain untracked.

## Explicitly bounded preflight and release controls

The report contains no secret, cookie, e-mail address, personal record, raw row, national ID, or bootstrap password value. It records no staged secret file or local secret match.

The historical pre-commit record names `git diff --check`, not `git diff --cached --check`. The identity comparison reached the previous deployed Git identity, not authenticated Vercel account metadata. Lint had zero project findings but emitted a parser compatibility notice. No sanitized transcript proves the exact non-force push command. The report now labels each point unproven or unmet instead of reconstructing evidence after release.

The initial integration reached `main` through a recorded fast-forward. Reflog shows the three corrective commits were created directly on `main`, contrary to the planned release-branch contingency. Published history remains linear and untouched, and the report discloses the deviation.

## Exact-SHA deployment evidence

The report identifies Actions run `42728402525`, the final head SHA, generated deployment URL, Ready result, HTTP checks, and promotion. Its single-job chain checked out the final SHA and promoted the prebuilt output produced by that checkout; current `origin/main` equals the same SHA.

Direct Vercel API deployment metadata and independent runtime logs were unavailable. The report treats them as accepted evidence limits and does not claim the independent correlation required by the original plan.

## Production mutation, restoration, and cleanup

The report claims only Production-safe subsets: admin 21/21, RBAC 52/52, and website 22/22. It lists operator lifecycle, legitimate-applicant note, and site publish/version checks as skipped because append-only references or concurrent lineage would make exact cleanup unsafe.

Propagation and suspension/expiry tests captured original fields, required expected-current matches, and restored only touched values. Atomic limit races used an isolated tenant and produced one creation plus one `403 plan_limit` for staff, zones, projects, and couriers before ownership-based cleanup.

Initial and final backup paths are recorded. Final reconciliation preserves the legitimate lead and append-only audits while reporting no run leads, media, limits, overrides, sandbox children, or private test files.

## HTTP coverage and retained product risks

The 36-route crawl establishes status, Arabic RTL metadata, application-error markers, and sensitive-field checks. It does not establish desktop or 390px overflow, clipped controls, browser hydration behavior, network traces, or complete runtime logs because browser startup was blocked by host policy.

The report also retains unsupported Next.js 14.2.5, missing operator TOTP, arrow-only editor ordering, no exact unsaved preview, no platform-side tenant landing oversight, and required bootstrap-password rotation without reproducing the credential. It closes with bounded confidence rather than absolute certainty.

</details>

<details>
<summary>File map</summary>

- `.kiro/specs/vendor-cms-and-rbac/tasks.md`, `.kiro/steering/{product,security,structure}.md`, `README.md` — document tenant CMS, access, and security behavior.
- `package.json`, `scripts/smoke-admin.mjs`, `scripts/smoke-rbac.mjs` — extend verification and smoke coverage.
- `src/app/api/**` integration routes — enforce tenant status, permissions, entitlements, isolation, and atomic limits.
- `src/app/dashboard/(app)/**`, `src/app/v/[slug]/**`, and tenant-facing components — connect current branding, content, tracking, and portal state across RTL surfaces.
- `src/lib/landing/**`, tenant access/session/repository modules, mock data, and shared types — provide validation, effective access, fresh reads, and transactional persistence.
- `supabase/migrations/0015_vendor_landing_content.sql` — adds normalized landing-content and logo-reference columns.
- Portal login, manifest, tracking, `PortalLoginForm`, and portal-session follow-ups — bypass stale tenant reads and propagate current tenant state.

Full diff: `git diff 8540e9c7ed4c607376043493a6dca3c31fa9b3f3..888d1e59bab610a195692801302a97d50ff3bded`

</details>
