# Design: Salary Breakdown View

## Overview

This design adds a payroll-owned presentation layer to the courier payslip detail and the staff weekly-entry preview. It reads only existing, already calculated data: the three `WeeklyExtras` bonus/tip fields, `PayslipResult.net_piasters`, `PayslipResult.days`, `PayslipResult.lines`, and `weekDatesLabel()`. It does not recalculate gross, deductions, net pay, or daily pay. The same neutral summary and day-state presentation are used in the portal and dashboard, with a surface prop controlling contrast rather than separate financial mappings.

The locked stack remains Next.js 14.2.5 App Router, React 18.3.1, strict TypeScript 5.5.4, Tailwind CSS 3.4.7, and the existing Node `node:test` runner. No dependency or component test framework is added.

## Existing Data Flow and Immutable Boundaries

A published portal payslip already reaches `src/app/v/[slug]/portal/earnings/[id]/page.tsx` as one `Payslip`. Its `extras` and `result` were persisted together. The page will pass `payslip.extras` and `payslip.result` directly to the shared summary. It will continue to obtain the payslip through `portalPayslip()` after `requirePortalPage()` and will continue to pass only `toPortalApplicant(applicant)` to the client-facing shell. No route, repository, session, identity-stripping, or serialization behavior changes.

`src/components/payroll/WeekEntrySheet.tsx` currently builds a request-shaped object from controlled form strings, validates it with `readPayslipWeekInput()`, and sends the validated value to `calculatePayslip()`. The preview memo will retain both `read.value.extras` and the result produced from that same validated value. This guarantees that a summary never combines one form revision's extras with another revision's result. Raw pound-denominated form strings are never passed to the summary. If validation or calculation fails, both values are `null`, so no stale summary or order-state badges render.

The following files and contracts are immutable for this feature:

- `src/lib/payroll/engine.ts` and `src/lib/payroll/__tests__/engine.test.ts`
- `WeeklyExtras`, `PayslipResult`, `PayslipDay`, line codes, and shared payroll types
- `src/lib/payroll/payout-sheet.ts`, CSV bytes and columns, and uploaded PDF behavior
- payroll API handlers, repository persistence, migrations, authorization, tenant isolation, and identity stripping
- `PayslipLines` line filtering, labels, quantity × rate explanations, gross, deduction, and net calculations
- all `WeekEntrySheet` controlled values, validation limits, save/status request bodies, dirty-state checks, paid locking, service fees, terms refresh, and action handlers

The new classification threshold is presentation logic about order counts. It is not payroll business math. All displayed financial values remain outputs of the existing engine except the explicitly requested aggregate of three existing integer fields.

## Pure Payroll Presentation Module

Add `src/lib/payroll/presentation.ts`. It must use relative `.ts` imports where needed so the existing Node test runner can load it without a bundler. It may import `weekDatesLabel` and the relevant types from `./engine.ts`; it must not import React, browser APIs, repository code, or money formatting.

The module will export these contracts:

```ts
export type SalarySurface = 'light' | 'dark';
export type DayOrderState = 'zero' | 'low' | 'normal';

export const SALARY_COPY = {
  heading: 'ملخص الراتب',
  bonusAndTips: 'إجمالي البونص والإكراميات',
  afterBonus: 'الراتب بعد إضافة البونص',
  finalNet: 'صافي الإجمالي',
  duplicateExplanation:
    'يعرض «الراتب بعد إضافة البونص» و«صافي الإجمالي» القيمة نفسها لأنها صافي التقفيلة النهائي بعد إضافة البونص والإكراميات وبعد تطبيق كل الخصومات المسجلة، ومنها السلف إذا سُجلت كخصم. عدد الطلبات الظاهر للتوضيح فقط؛ والقيمة المعتمدة هي بونص الشركة أو العميل.',
  dayAmountExplanation:
    'قيمة اليوم = الأجر اليومي المستحق إن وُجد + عدد الطلبات النهارية × سعرها + عدد الطلبات الليلية × سعرها، قبل البونص والإكراميات والخصومات.',
  zeroOrders: 'لا توجد طلبات',
  lowOrders: 'أقل من نصف المتوسط',
  normalOrders: 'ضمن المعدل',
} as const;

export type BonusAndTipsInput = Pick<
  WeeklyExtras,
  'tips_piasters' | 'client_bonus_piasters' | 'company_bonus_piasters'
>;

export interface SalarySummaryValues {
  bonusAndTipsPiasters: number;
  afterBonusPiasters: number;
  finalNetPiasters: number;
}

export function bonusAndTipsPiasters(extras: BonusAndTipsInput): number;

export function salarySummaryValues(
  extras: BonusAndTipsInput,
  result: Pick<PayslipResult, 'net_piasters'>
): SalarySummaryValues;

export function salaryDaysHeading(weekStart: string): string;

export interface ClassifiedDayOrders {
  date: string;
  orders: number;
  state: DayOrderState;
}

export function classifyDayOrders(
  days: readonly Pick<PayslipDay, 'date' | 'day_orders' | 'night_orders'>[]
): ClassifiedDayOrders[];
```

`bonusAndTipsPiasters()` reads exactly `tips_piasters`, `client_bonus_piasters`, and `company_bonus_piasters`. It checks that each value and each intermediate/final sum are safe non-negative integers, then adds them with integer arithmetic. It never inspects `distance_piasters`, `other_earning_piasters`, earnings lines, daily pay, commissions, fees, or deductions.

`salarySummaryValues()` is the only mapping used by the summary component. It calls `bonusAndTipsPiasters()`, then requires `result.net_piasters` to satisfy `Number.isSafeInteger`. A valid net may be negative or zero. It returns the validated bonus aggregate and copies the same validated net into `afterBonusPiasters` and `finalNetPiasters`. This explicit duplicate is the user-required mapping, not a calculated intermediate. Fractional values, `NaN`, positive or negative infinity, and values outside the safe-integer range throw a `RangeError` before anything reaches `formatPiasters()`. The global formatter is deliberately unchanged because this feature owns validation at its presentation boundary.

A non-integer, negative bonus input, unsafe sum, or invalid net is corrupt payroll data. The helper throws without including the value in the error text; callers do not truncate, coerce, or replace it with a guessed amount. Valid staff input is already bounded by `readPayslipWeekInput()`, while persisted JSON is typed but is not runtime-revalidated on read, so the summary helper is the final fail-closed guard for both portal and preview mappings.

`salaryDaysHeading()` returns exactly ``تفصيل الأيام ${weekDatesLabel(weekStart)}``. `weekDatesLabel()` remains the sole owner of same-month, cross-month, and cross-year Arabic date formatting.

`classifyDayOrders()` first computes each day's `orders` as `day_orders + night_orders`, with safe non-negative integer checks. It computes `workedDays` as the number of nonzero totals and `totalOrders` as the sum over those days. A zero total always maps to `zero`. A nonzero total maps to `low` only when:

```ts
orders * workedDays * 2 < totalOrders
```

All multiplication results are checked with `Number.isSafeInteger`. There is no division, average rounding, or floating-point threshold. Equality is `normal`. If there are no worked days, every state is `zero`. The output preserves input order and date, so the existing Sunday-to-Saturday sequence remains authoritative.

## Shared Components

Add `src/components/payroll/SalaryBreakdown.tsx` as a server/client-neutral presentational module with no `'use client'` directive. It will export `SalaryBreakdownSummary` and `DayOrderStateBadge`.

### `SalaryBreakdownSummary`

```ts
interface SalaryBreakdownSummaryProps {
  extras: Pick<WeeklyExtras, 'tips_piasters' | 'client_bonus_piasters' | 'company_bonus_piasters'>;
  result: Pick<PayslipResult, 'net_piasters'>;
  surface?: SalarySurface;
  className?: string;
}
```

The component first calls `salarySummaryValues(extras, result)` and formats only that helper's validated output with `formatPiasters()` from `src/lib/money.ts`. It never passes `result.net_piasters` directly to the formatter. The mapping is exact:

| Visible row | Validated helper field | Existing source |
|---|---|---|
| `إجمالي البونص والإكراميات` | `bonusAndTipsPiasters` | `tips_piasters + client_bonus_piasters + company_bonus_piasters` |
| `الراتب بعد إضافة البونص` | `afterBonusPiasters` | `result.net_piasters` |
| `صافي الإجمالي` | `finalNetPiasters` | the same `result.net_piasters` |

The repeated net is intentional. No intermediate “after bonus” value exists in the model, so none will be derived from gross or deductions. The component renders a labelled `<section>`, an `<h3>`, and a `<dl>` in the order shown above. The first two rows use ordinary name/value styling. The final row is separated by a top border, uses `<strong>` on both label and value, and has a visible `صافي نهائي` text cue. This gives it stronger semantic and visual weight without relying on color. Each amount is wrapped in `<bdi dir="ltr">` with tabular numerals so a leading minus sign remains attached to a negative amount in RTL.

The exact `SALARY_COPY.duplicateExplanation` paragraph follows the definition list in normal DOM order. It explicitly states why both rows match, says advances count only when recorded as a deduction, and says order counts are contextual while recorded client/company bonuses are authoritative. `surface="light"` uses the regular card semantic tokens. `surface="dark"` uses the shared `on-navy` foreground/muted/line tokens suitable for the existing fixed navy preview. The prop changes only classes, never labels or values.

### `DayOrderStateBadge`

```ts
interface DayOrderStateBadgeProps {
  state: DayOrderState;
  orders: number;
  surface?: SalarySurface;
  className?: string;
}
```

The visible labels are `لا توجد طلبات`, `أقل من نصف المتوسط`, and `ضمن المعدل`. The combined count remains visible in the existing day/night columns rather than replacing those columns. The badge exposes an Arabic accessible name containing the combined count and state, for example `إجمالي طلبات اليوم 1، أقل من نصف المتوسط`. It includes a shape/dot and text, so red, amber, and green are never the only state indicators. Light styling uses danger/warning/success soft and strong tokens; dark styling uses high-contrast text plus a tinted border/background. `orders` is display context only and does not feed financial output.

## Portal Integration

Modify `src/app/v/[slug]/portal/earnings/[id]/page.tsx` and `src/components/portal/PayslipCards.tsx`.

The page's day heading becomes `salaryDaysHeading(payslip.week_start)`, yielding examples such as `تفصيل الأيام 25–31 أكتوبر 2026`. `PayslipDaysTable` continues to receive the same `Payslip`; no new data fetch or client boundary is introduced. The exact day-amount explanation from `SALARY_COPY.dayAmountExplanation` renders immediately below the table and is associated with the section through ordinary heading/content order.

`PayslipDaysTable` computes `classifyDayOrders(payslip.result.days)` once, maps the results by date, and places `DayOrderStateBadge` beneath the existing weekday/date content. It keeps all seven rows, separate day/night columns, existing engine-provided `total_piasters`, and Sunday-to-Saturday order. Zero rows retain their existing read-only zero-day amount semantics while gaining the required red `لا توجد طلبات` badge. No day amount is recomputed.

Inside the existing `تفاصيل الحساب` card, render `SalaryBreakdownSummary` first, followed by a visual divider and the existing `PayslipLines`. This is the required immediate placement before line detail. `PayslipLines` remains configured with `explain`, so `TIPS`, `CLIENT_BONUS`, `COMPANY_BONUS`, every other line, and quantity × rate detail remain visible.

## Staff Preview Integration

Modify only presentation portions of `src/components/payroll/WeekEntrySheet.tsx`.

The preview memo return type becomes the following conceptual union:

```ts
{ result: PayslipResult; extras: WeeklyExtras; error: null }
| { result: null; extras: null; error: FieldError | null }
```

After `readPayslipWeekInput()` succeeds, `extras` is `read.value.extras`, and `calculatePayslip()` receives that same object. A read failure returns both financial values as `null` with the existing field error. A caught engine failure returns both as `null` and preserves the current no-fabricated-result behavior. No raw form field is parsed a second time.

The day section heading becomes `salaryDaysHeading(weekStart)`. When `preview.result` exists, classify its seven result days and render a badge in each corresponding row while retaining both controlled inputs, their widths, labels, handlers, values, and disabled state. The row background may reflect the same state tokens, but the badge remains the non-color cue. The existing day amount remains `formatPiasters(day.total_piasters)`. The exact day-amount explanation renders after the grid.

When current input is invalid, no classification badges render and each unavailable calculated day amount renders `—`, not a zero/normal claim. The current Arabic validation message remains visible through the existing error paths. This change performs no form write and triggers no request.

In the valid `preview.result` branch, render `SalaryBreakdownSummary` with `preview.extras`, `preview.result`, and `surface="dark"` directly before the existing `PayslipLines`. The existing large `صافي الأسبوع` headline and worked-day/order context remain in place; they are preview context, not a replacement for the requested three-row summary. Existing exception messages remain after line details.

## Error Handling and Invariant Ownership

There are no new network or persistence operations.

- Invalid external staff input remains recoverable and is owned by `readPayslipWeekInput()`. The caller receives the existing Arabic field error; summary and state output are absent until corrected. Nothing new is logged.
- A calculation exception in the live preview remains recoverable as an unavailable preview. The component renders `—`; it does not guess values or log payroll data.
- Invalid persisted bonus integers, an unsafe bonus sum, or an invalid persisted/derived `net_piasters` violate the presentation contract. `salarySummaryValues()` throws `RangeError` before formatting; this includes fractional values, `NaN`, either infinity, and unsafe integers, while safe negative nets remain valid. The page fails through the existing App Router error boundary, and neither helper nor boundary logs the amount.
- Missing days do not occur in `PayslipResult`; the engine owns the seven-day output invariant. `classifyDayOrders()` nevertheless handles an empty array deterministically and returns an empty array.
- Duplicate dates are not resolved by presentation code. Engine/persistence owns date validity and ordering; badges are keyed by the already rendered result date.

## Accessibility, RTL, and Responsive Behavior

The summary uses section, heading, definition-list, term, and description semantics. The duplicate rows have unique labels and a visible explanation. Final-net emphasis uses structure, weight, border, and text rather than color alone. Badges expose state text and a complete accessible label. Existing table headers and input `aria-label` values are unchanged.

Long labels and values may wrap independently. Summary rows use a responsive two-column definition layout at `sm` and a stacked layout below 640px; values use `min-w-0`, `overflow-wrap:anywhere` only for labels, and `whitespace-nowrap` for amounts. `<bdi dir="ltr">` isolates Western digits, punctuation, currency, and negative signs. The portal table remains inside its existing clipped card and must not create page overflow at 390px. The staff input grid keeps its existing fixed input tracks; badges sit in the first column and do not add a grid column.

Keyboard focus, controlled field operation, and paid-state disabling are unchanged because badges and summary rows are not interactive. Semantic light/dark styles must meet WCAG 2.1 AA in both portal-light and navy-preview contexts.

## Tests

Add `src/lib/payroll/__tests__/presentation.test.ts` using `node:assert/strict` and `node:test`. Unit coverage includes:

- `1_000 + 20_000 + 10_000 = 31_000` piasters and `formatPiasters(31_000) === '310 ج.م'`
- distance, other earnings, service fees, daily pay, order commission, and deductions do not affect the aggregate
- unsafe, negative, and non-integer aggregate inputs fail closed
- `salarySummaryValues()` accepts a safe negative or zero net, maps it identically to both net rows, and rejects a fractional value, `NaN`, `Infinity`, `-Infinity`, `Number.MAX_SAFE_INTEGER + 1`, and `Number.MIN_SAFE_INTEGER - 1` before formatting
- the exact three labels, duplicate explanation, day explanation, and `تفصيل الأيام 25–31 أكتوبر 2026`
- existing same-month, cross-month, and cross-year range output through the title helper
- combined day/night orders, including zero day orders plus one night order
- `[0, 2, 10, 0, 0, 0, 0]`, proving worked-day-only population
- `[0, 1, 10, 12, 8, 0, 15]`, proving zero/low/normal output
- `[2, 6]`, proving equality at 50% is normal
- an all-zero week and an empty input without division or exception
- output order and dates remain unchanged

The Node harness cannot render TSX. Rendered placement, duplicate semantics, retained line items, contrast, keyboard behavior, and responsive layout are integration/manual browser checks. The required portal evidence uses a reversible process-memory fixture rather than an unsaved-only preview:

1. Start a fresh server bound to `127.0.0.1` with `NEXT_PUBLIC_DATA_SOURCE=mock`, all Supabase variables cleared, and only synthetic signing/bootstrap inputs. Record the initial published week `W` for applicant `a-014` and confirm its seeded `client_bonus_piasters` is zero.
2. Sign in through the existing mock owner account. Through the existing staff work-assignment flow, assign `a-014` to `br-001` if necessary. In the existing payroll sheet for `W`, use the existing “refresh terms” action so the persisted snapshot is the `br-001` terms: daily `10_000`, day-order `5_000`, and night-order `7_000` piasters.
3. Enter combined day totals `[0, 1, 10, 12, 8, 0, 15]` as day/night pairs `[0/0, 0/1, 8/2, 10/2, 8/0, 0/0, 12/3]`. Enter `10`, `20`, and `30` EGP in tips, client bonus, and company bonus, and zero/empty values for distance, other earning, and manual deductions. The assignment request is `PATCH /api/applicants/a-014/work` with `{ "branch_id": "br-001" }`. The existing refresh action first sends the current sheet body with `refresh_terms: true`; after it returns the `br-001` snapshot, the final normal `PUT /api/payroll/payslips` sends this exact shape, where `D(n)` means `addDays(W, n)` and zero rows are omitted by existing `bodyFromForm()`:

   ```ts
   {
     applicant_id: 'a-014',
     week_start: W,
     days: [
       { date: D(1), day_orders: 0, night_orders: '1' },
       { date: D(2), day_orders: '8', night_orders: '2' },
       { date: D(3), day_orders: '10', night_orders: '2' },
       { date: D(4), day_orders: '8', night_orders: 0 },
       { date: D(6), day_orders: '12', night_orders: '3' },
     ],
     extras: {
       tips_piasters: '10',
       distance_piasters: '',
       client_bonus_piasters: '20',
       company_bonus_piasters: '30',
       other_earning_piasters: '',
       other_earning_note: '',
       deductions: [],
     },
     refresh_terms: false,
   }
   ```

   These piaster-named API fields intentionally carry existing typed EGP strings and validate to `1_000`, `2_000`, and `3_000` piasters. The existing `5_000`-piaster health-service fee remains server-derived.
4. Record the redacted non-auth request bodies and expected result: five worked days, 46 orders, day totals `0`, `17_000`, `64_000`, `74_000`, `50_000`, `0`, `91_000`; `296_000` day earnings; `6_000` bonus/tips aggregate; `302_000` gross; `5_000` deductions; and `297_000` net. The one-order day is low because `1 × 5 × 2 < 46`; zero days are zero; every other worked day is normal.
5. Saving the already-published week through the existing flow keeps it visible to the portal. Capture the staff preview and the `amz1014` portal payslip, proving all three retained line codes and the same summary/day states. Do not record passwords, cookies, payout credentials, or applicant identity fields.
6. Stop the process and start a new mock process before the Cairo week boundary. Confirm the synthetic client bonus and exact order vector are gone and the seed-5 published payslip is restored. If the week changes during the run, discard the captures and repeat against one stable `W`. No fixture source file is edited or committed; final status and source hashes must contain no QA fixture.

If any existing route, validation, permission, or state transition prevents this exact flow, record the blocker and fix the QA procedure rather than adding a back door or editing repository data directly. The staff network log must also show no request caused by badge rendering, and save requests before and after presentation changes must have the same body for the same form input.

Before acceptance, run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`, then the local mock smoke suites when their prerequisites are available. Compare hashes or diffs to prove `engine.ts`, `engine.test.ts`, and `payout-sheet.ts` remain unchanged.

## File Changes

New files:

- `src/lib/payroll/presentation.ts`
- `src/lib/payroll/__tests__/presentation.test.ts`
- `src/components/payroll/SalaryBreakdown.tsx`

Modified files:

- `src/app/v/[slug]/portal/earnings/[id]/page.tsx`
- `src/components/portal/PayslipCards.tsx`
- `src/components/payroll/WeekEntrySheet.tsx`

`src/components/payroll/PayslipLines.tsx` should remain behaviorally and structurally unchanged. It may receive token-only class changes as part of the separately approved brand work, but the salary implementation must not merge or remove any line.

## Design Review Response

- **DR-02 — Addressed.** `salarySummaryValues()` now validates `net_piasters` as a finite safe integer (through `Number.isSafeInteger`), permits valid negative values, duplicates only the validated value, and is the only input to `formatPiasters()` for the two net rows. The test plan covers fractional, non-finite, unsafe, zero, and negative values without changing the engine or global formatter.
- **DR-06 — Addressed for salary evidence.** The browser plan now defines an exact reversible `a-014` process-memory workflow, request values, expected piaster math and states, portal publication path, privacy rules, restart reset proof, and a prohibition on committed fixture changes.
