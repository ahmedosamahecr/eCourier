# Requirements: Salary Breakdown View

## Summary

This change adds a clearer salary breakdown to the courier's published payslip detail and the staff payroll sheet's live preview. It is a presentation-only change over the existing payroll model. The implementation must reuse the existing `WeeklyExtras`, `PayslipResult`, `PayslipLines`, `PayslipDaysTable`, `WeekEntrySheet` preview, `weekDatesLabel()`, and integer-piaster money helpers. It must not create an intermediate salary value or change any calculation, persisted data, API contract, or editing workflow.

The following assumptions are requirements for this scope:

- The portal source is the existing `Payslip.extras` paired with the same `Payslip.result`.
- The staff preview source is the validated `readPayslipWeekInput(...).value.extras` paired with the `PayslipResult` calculated from that validated input. Raw form strings are not financial values.
- A day's order count is `day_orders + night_orders`.
- The low-order reference population contains worked days only. In the existing engine, a worked day is a result day whose combined order count is greater than zero.
- A payslip result contains all seven Sunday-to-Saturday days. Zero-order days remain visible but do not lower the worked-day average.
- There is no dedicated advance field. Arabic explanatory copy may mention an advance only conditionally, when it has been recorded as a deduction.
- The repository has no TSX component-test renderer. New automated coverage therefore uses the existing Node test runner against pure presentation logic, with rendered behavior covered by local integration and accessibility QA.

## Functional Requirements

### SAL-FR-01: Existing data mapping

1. `إجمالي البونص والإكراميات` shall equal the integer sum of exactly:
   - `Payslip.extras.tips_piasters`
   - `Payslip.extras.client_bonus_piasters`
   - `Payslip.extras.company_bonus_piasters`
2. The total shall not include `distance_piasters`, `other_earning_piasters`, daily pay, order commission, service fees, or deductions.
3. `الراتب بعد إضافة البونص` shall display the existing `PayslipResult.net_piasters` exactly, as explicitly requested. It is not an intermediate gross or pre-deduction amount.
4. `صافي الإجمالي` shall be a distinct row that displays the same existing `PayslipResult.net_piasters` exactly.
5. Every displayed amount shall use `formatPiasters`; all inputs to new financial helpers and summary presentation shall be integer piasters. Existing editable amount fields may continue to hold pound-denominated text only until `readPayslipWeekInput` validates and converts it to integer piasters.

### SAL-FR-02: Transparent duplicate-net presentation

1. The two net rows shall remain separately labelled and shall not be merged, even though their values are identical.
2. `صافي الإجمالي` shall receive stronger semantic and visual emphasis than `الراتب بعد إضافة البونص`. The distinction shall not depend on color alone.
3. The summary shall explain the intentional duplication in visible Arabic copy. The copy shall communicate this meaning without claiming a separate advance field:

   `يعرض «الراتب بعد إضافة البونص» و«صافي الإجمالي» القيمة نفسها لأنها صافي التقفيلة النهائي بعد إضافة البونص والإكراميات وبعد تطبيق كل الخصومات المسجلة، ومنها السلف إذا سُجلت كخصم. عدد الطلبات الظاهر للتوضيح فقط؛ والقيمة المعتمدة هي بونص الشركة أو العميل.`

4. Assistive-technology users shall encounter the two unique labels, both values, and the explanation in a logical reading order.

### SAL-FR-03: Shared salary summary

1. One payroll-owned, context-neutral summary presentation shall be shared by the portal detail and the staff live preview. The financial mapping, labels, and explanatory copy shall have one source rather than separate portal and dashboard implementations.
2. The portal detail shall render the summary immediately before its existing `PayslipLines` detail.
3. A valid `WeekEntrySheet` `preview.result` shall render the same summary immediately before its existing `PayslipLines` detail, using the validated extras that produced that result.
4. The shared presentation shall support the portal's light surface and the staff preview's dark surface without changing its values or wording.
5. When the staff input is invalid and `preview.result` is unavailable, the UI shall not display a stale or fabricated summary. Existing field/preview error behavior and the current unavailable-net treatment shall remain intact.

### SAL-FR-04: Existing line-item detail

1. `PayslipLines` shall remain present after the new summary in both surfaces.
2. Existing nonzero `TIPS`, `CLIENT_BONUS`, and `COMPANY_BONUS` lines shall remain separate; they shall not be removed, merged, renamed, or replaced by the aggregate row.
3. Existing earnings, deductions, quantity × rate explanations, gross, deductions, and net detail shall remain behaviorally unchanged.

### SAL-FR-05: Complete week heading and day amount explanation

1. Both day breakdowns shall have a visible heading in the form `تفصيل الأيام ${weekDatesLabel(weekStart)}`. The portal shall use `payslip.week_start`; the staff sheet shall use its selected `weekStart`.
2. The heading shall preserve the complete same-month, cross-month, or cross-year Arabic range returned by `weekDatesLabel()`; it shall not abbreviate the range to a week number or a generic `أيام الأسبوع`/`طلبات الأسبوع` label.
3. Both day breakdowns shall display the following accurate explanation of the existing engine result:

   `قيمة اليوم = الأجر اليومي المستحق إن وُجد + عدد الطلبات النهارية × سعرها + عدد الطلبات الليلية × سعرها، قبل البونص والإكراميات والخصومات.`

4. The displayed day amount shall continue to be the existing `PayslipDay.total_piasters`. The explanation shall not replace or recalculate that amount.

### SAL-FR-06: Deterministic order-state classification

1. Every result day shall receive exactly one presentation state based on `orders = day_orders + night_orders`:
   - `zero` when `orders === 0`; it shall use red/danger treatment and visible text `لا توجد طلبات`.
   - `low` when `orders > 0` and the day is strictly below 50% of the worked-day average; it shall use amber/warning treatment.
   - `normal` for every other nonzero day; it shall use green/success treatment.
2. The average population shall be all and only worked result days. Equivalently, `workedDays` is the count of result days with a nonzero combined order count, and `totalOrders` is the combined order count across those days.
3. Classification shall use the deterministic integer comparison `orders * workedDays * 2 < totalOrders`. It shall not divide, round, or use floating-point money or threshold arithmetic.
4. A nonzero day exactly at 50% of the worked-day average shall be `normal`, because the threshold is strictly below 50%.
5. If the week has no worked days, every day shall be `zero`; the implementation shall not divide by zero.
6. Each state shall be conveyed by visible or assistive text as well as color. The exact low/normal badge wording may be finalized in design, but it must be concise Arabic and must not change the classification rule.

### SAL-FR-07: Read-only day badges and editable semantics

1. The order-state badge shall supplement the existing day/night counts and amount. It shall not replace the separate day and night columns or inputs.
2. In `WeekEntrySheet`, classification shall update from the current valid live preview and shall perform no form write, save, publish, status transition, or API request.
3. Existing controlled input values, Arabic-digit handling, validation limits, field errors, dirty-state detection, paid-payslip locking, save, publish, unpublish, pay, reopen, delete, terms refresh, and service-fee behavior shall remain unchanged.
4. In `PayslipDaysTable`, all seven stored result days, their order columns, and their existing `total_piasters` values shall remain read-only and in Sunday-to-Saturday order.

### SAL-FR-08: Immutable financial and persistence behavior

The change shall not modify payroll formulas, `src/lib/payroll/engine.ts`, existing engine tests, `WeeklyExtras`, `PayslipResult`, line codes, bonus types, stored payslips, repository persistence, database schema or migrations, payroll Route Handler contracts, payroll authorization, identity stripping, payout CSV bytes/columns, or uploaded PDF handling.

## Non-Functional Requirements

### SAL-NFR-01: Financial correctness

- All new arithmetic shall accept and return safe integer piasters. No amount shall be converted to floating-point pounds for calculation.
- The aggregate and both net rows shall be derived from the same validated/persisted object pair for a render; values from different preview revisions shall not be mixed.

### SAL-NFR-02: Accessibility

- Summary labels and values shall use semantic name/value structure with a deterministic reading order.
- Zero, low, normal, negative, and final-net meaning shall not rely on color alone.
- Text and non-text status treatments shall meet WCAG 2.1 AA contrast on both light and dark target surfaces.
- Existing table headings, input labels, keyboard operation, focus visibility, and paid-state disabled semantics shall be preserved.

### SAL-NFR-03: RTL, responsive layout, and theme compatibility

- User-facing text shall remain Arabic and the presentation shall work in the existing RTL document without mirroring numeric content or changing date/order meaning.
- The portal presentation shall fit a 390px mobile viewport without horizontal page overflow or clipped labels/amounts.
- The staff sheet shall remain usable at mobile and desktop widths, including when day/night inputs are both enabled.
- The shared summary and state badges shall remain legible on their existing light and dark contexts.

### SAL-NFR-04: Testability and dependency control

- Bonus summation, title/copy generation, and zero/low/normal classification shall live behind pure, deterministic behavior that the existing `node --test` harness can exercise.
- No test framework or other package shall be installed for this change.
- Existing tests shall continue to pass unchanged; new tests shall be focused and independent of browser time, locale, network, database, and production data.

## Acceptance Criteria

1. **AC-01 — Exact aggregate:** Given tips `1_000`, client bonus `20_000`, and company bonus `10_000` piasters, the aggregate is `31_000` piasters and renders as `310 ج.م` through `formatPiasters`.
2. **AC-02 — Excluded fields:** Changing distance pay, other earnings, service fees, daily pay, order commission, or deductions while the three aggregate inputs stay fixed does not change `إجمالي البونص والإكراميات`.
3. **AC-03 — Intentional duplicate:** For any valid result, including zero or negative net, both `الراتب بعد إضافة البونص` and `صافي الإجمالي` render the identical formatted `net_piasters`; the latter is separately emphasized and the visible explanation states why the values match.
4. **AC-04 — Shared placement:** Source inspection and rendered QA show one shared payroll summary implementation used immediately before `PayslipLines` in the courier detail and valid staff preview.
5. **AC-05 — Retained details:** A fixture with all three nonzero extras still renders separate `TIPS`, `CLIENT_BONUS`, and `COMPANY_BONUS` lines after the summary in both contexts.
6. **AC-06 — Accurate Arabic note:** The rendered summary communicates the exact meaning stated in SAL-FR-02.3, including the conditional treatment of advances and the fact that order counts are explanatory rather than bonus values.
7. **AC-07 — Full range title:** A week beginning `2026-10-25` renders `تفصيل الأيام 25–31 أكتوبر 2026` above both day breakdowns. Existing cross-month and cross-year `weekDatesLabel()` output is preserved in the same title format.
8. **AC-08 — Verified population:** For seven result days with combined orders `[0, 2, 10, 0, 0, 0, 0]`, the `2`-order day is `low`, proving zero days were excluded from the average (`2 × 2 × 2 < 12`).
9. **AC-09 — Representative states:** For combined orders `[0, 1, 10, 12, 8, 0, 15]`, the two zero days are red and say `لا توجد طلبات`, the one-order day is amber/low, and the other four worked days are green/normal.
10. **AC-10 — Strict boundary:** For worked-day combined orders `[2, 6]`, the two-order day is `normal`, because it is exactly 50% of the worked-day average. No rounding or division changes that result.
11. **AC-11 — Day/night total:** Classification uses `day_orders + night_orders`; a day with zero day orders and one night order is not `zero`.
12. **AC-12 — Empty week:** A seven-day result with no orders renders seven `zero` states without an exception or divide-by-zero result.
13. **AC-13 — Accurate day explanation:** Both day views render the Arabic formula note from SAL-FR-05.3 and continue to display the engine-provided `total_piasters`, including daily pay and separate night-rate cases.
14. **AC-14 — Editing unchanged:** Keyboard entry in each day/night field produces the same form body and validation result as before; adding badges neither edits values nor triggers network requests. Paid rows remain disabled and valid edits continue to update the live preview.
15. **AC-15 — Invalid preview:** When current form input fails `readPayslipWeekInput`, no stale aggregate or duplicate net rows are presented as current, and the existing Arabic validation feedback remains available.
16. **AC-16 — Immutable contracts:** The final diff leaves `src/lib/payroll/engine.ts`, `src/lib/payroll/__tests__/engine.test.ts`, payroll API request/response shapes, shared payroll types, migrations, repository persistence, `src/lib/payroll/payout-sheet.ts`, and PDF handling behavior unchanged.
17. **AC-17 — Focused automated coverage:** A new pure Node test file covers exact bonus summation, excluded fields, title/copy labels, worked-day population, day/night addition, all-zero weeks, representative zero/low/normal states, and the strict 50% boundary. The pre-existing engine suite remains byte-unchanged and passes.
18. **AC-18 — Accessible responsive QA:** Manual or browser QA at 390px mobile and desktop widths confirms Arabic RTL order, no horizontal page overflow, visible focus, preserved table/input labels, non-color state identification, and WCAG AA contrast on portal-light and preview-dark surfaces.

## Out of Scope

- Any new payroll field, advance model, bonus type, formula, rounding rule, or recalculation of historical payslips.
- Changes to gross, deductions, net, daily pay, day/night rates, service fees, line generation, CSV/PDF output, or payout behavior.
- Database, migration, repository, Supabase, Route Handler, authentication, authorization, tenant-isolation, session, or middleware changes.
- Saving a derived aggregate or classification state; both are view-only presentation.
- Replacing the existing editable day/night inputs, changing the week to fewer than seven days, or changing Sunday-to-Saturday ordering.
- Installing a component-test framework or any other package.
- Brand-foundation, logo, metadata, manifest, PWA, or unrelated UI work, which is tracked separately in the cross-task traceability matrix.
