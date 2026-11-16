# Tasks: Salary Breakdown View

The tasks below implement only the salary presentation specified in `requirements.md` and `design.md`. Brand-foundation work is tracked separately. Do not install packages, modify payroll business logic, or connect to Supabase or production.

- [ ] 1. Add pure payroll presentation behavior
  - [ ] 1.1 Create `src/lib/payroll/presentation.ts` with the canonical Arabic labels and notes, `bonusAndTipsPiasters()`, `salarySummaryValues()`, `salaryDaysHeading()`, and `classifyDayOrders()` contracts from the design.
  - [ ] 1.2 Sum only `tips_piasters`, `client_bonus_piasters`, and `company_bonus_piasters`; require safe non-negative integer piasters and a safe sum. Validate `net_piasters` as a safe integer while allowing zero and negative values, then map that same validated value to both net fields. Fail with `RangeError` before formatting on a violated invariant.
  - [ ] 1.3 Classify combined day/night orders with worked days only and the strict integer comparison `orders * workedDays * 2 < totalOrders`; do not divide or round.
  - [ ] 1.4 Preserve input date order and handle empty/all-zero inputs without division or fabricated worked days.
  - _Requirements: SAL-FR-01, SAL-FR-02, SAL-FR-05, SAL-FR-06, SAL-NFR-01, SAL-NFR-04; AC-01–AC-03, AC-06–AC-12_

- [ ] 2. Add focused Node tests for the presentation module
  - [ ] 2.1 Create `src/lib/payroll/__tests__/presentation.test.ts` with `node:test` and `node:assert/strict`; add no test dependency.
  - [ ] 2.2 Cover the exact aggregate and exclusions, safe-integer failures, exact Arabic labels/notes, and same-month/cross-month/cross-year headings. Cover `salarySummaryValues()` with valid zero and negative nets plus fractional, `NaN`, both infinities, and positive/negative unsafe integers.
  - [ ] 2.3 Cover worked-day-only population, combined day/night counts, representative zero/low/normal states, the strict 50% equality boundary, empty/all-zero weeks, and stable date order.
  - [ ] 2.4 Confirm `src/lib/payroll/__tests__/engine.test.ts` remains byte-unchanged.
  - _Requirements: SAL-FR-01, SAL-FR-02, SAL-FR-05, SAL-FR-06, SAL-FR-08, SAL-NFR-01, SAL-NFR-04; AC-01–AC-03, AC-06–AC-13, AC-16, AC-17_

- [ ] 3. Build the neutral shared salary presentation
  - [ ] 3.1 Add `src/components/payroll/SalaryBreakdown.tsx` without a client boundary, exporting `SalaryBreakdownSummary` and `DayOrderStateBadge` with the exact typed APIs in the design.
  - [ ] 3.2 Call `salarySummaryValues()` once, render its aggregate and intentional validated `net_piasters` duplicate, and emphasize the final-net row as a semantic section and definition list. Format only helper output with `formatPiasters()` and isolate amounts with `<bdi dir="ltr">`.
  - [ ] 3.3 Render the full visible Arabic duplicate explanation and distinguish the final row by text, structure, weight, and border rather than color alone.
  - [ ] 3.4 Render visible and accessible zero/low/normal wording with light and navy-surface styles that meet WCAG 2.1 AA.
  - _Requirements: SAL-FR-01–SAL-FR-03, SAL-FR-06, SAL-NFR-01–SAL-NFR-03; AC-01, AC-03, AC-04, AC-06, AC-09, AC-18_

- [ ] 4. Integrate the portal payslip detail
  - [ ] 4.1 In `src/app/v/[slug]/portal/earnings/[id]/page.tsx`, change the day heading to `تفصيل الأيام ${weekDatesLabel(...)}` through the pure helper and show the exact day-value explanation below the table.
  - [ ] 4.2 In `src/components/portal/PayslipCards.tsx`, classify `payslip.result.days` once and add the shared badge without replacing any day/night column, amount, row, or Sunday-to-Saturday order.
  - [ ] 4.3 Render the shared summary from the paired persisted `payslip.extras` and `payslip.result` immediately before the existing `PayslipLines`.
  - [ ] 4.4 Keep `PayslipLines` with `explain` and verify separate `TIPS`, `CLIENT_BONUS`, and `COMPANY_BONUS` lines remain after the aggregate.
  - _Requirements: SAL-FR-03–SAL-FR-07, SAL-NFR-02, SAL-NFR-03; AC-04–AC-07, AC-09, AC-11–AC-13, AC-18_

- [ ] 5. Integrate the staff live preview without changing form semantics
  - [ ] 5.1 In `src/components/payroll/WeekEntrySheet.tsx`, retain the validated `read.value.extras` in the same memo result as the `PayslipResult` calculated from it; set both to `null` on invalid input or calculation failure.
  - [ ] 5.2 Replace the generic day-section label with the complete date-range heading and add the exact day-value explanation.
  - [ ] 5.3 Add view-only badges from valid `preview.result.days` in the existing first grid column. Do not add a grid column or alter input values, labels, handlers, widths, disabled state, or parsing.
  - [ ] 5.4 When preview input is invalid, render no badges or stale summary and use `—` for unavailable calculated day values while preserving the existing Arabic validation feedback.
  - [ ] 5.5 Render the dark-surface shared summary from `preview.extras` and `preview.result` immediately before the existing `PayslipLines`; retain the current preview headline, exceptions, and detailed lines.
  - _Requirements: SAL-FR-03–SAL-FR-07, SAL-NFR-01–SAL-NFR-03; AC-04–AC-07, AC-09, AC-13–AC-15, AC-18_

- [ ] 6. Prove immutable behavior and accessibility
  - [ ] 6.1 Start a fresh process-memory mock server with Supabase variables cleared. Through the existing staff flow, assign `a-014` to `br-001` if needed, refresh the published week's terms, and enter day/night pairs `[0/0, 0/1, 8/2, 10/2, 8/0, 0/0, 12/3]` plus tips/client/company bonus inputs `10/20/30` EGP. Record the redacted request and verify the design's expected `6_000` aggregate, `302_000` gross, `5_000` service-fee deductions, `297_000` net, all three retained bonus lines, and zero/low/normal states in both staff and portal captures.
  - [ ] 6.2 Stop and restart the mock process after capture; prove the seed-5 client bonus/order vector is restored and no fixture source or sensitive artifact remains. At 390px and desktop widths, verify RTL reading order, negative-sign bidi isolation, wrapping, no horizontal page overflow, visible focus, preserved headers/input labels, and non-color state identification.
  - [ ] 6.3 Verify editing the day/night inputs yields the same validation and save request body as before; badge updates issue no request; paid rows and all status actions retain their behavior.
  - [ ] 6.4 Inspect the final diff to confirm no change to `engine.ts`, `engine.test.ts`, `payout-sheet.ts`, payroll types, APIs, repository, migrations, auth, identity stripping, CSV, or PDF behavior.
  - [ ] 6.5 Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`; then run the three smoke scripts against a local mock server when prerequisites permit. Record exact results, existing warnings, and justified skips.
  - _Requirements: SAL-FR-04, SAL-FR-07, SAL-FR-08, SAL-NFR-02–SAL-NFR-04; AC-05, AC-13–AC-18_
