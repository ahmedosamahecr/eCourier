# Task for Kiro: Daily Salary Breakdown (Bonuses + Days Table) in the Courier Portal and the Payroll Closing Screen

> This is an expanded task written in a format compatible with Kiro's methodology. Paste this whole file into a new conversation, or save it as `.kiro/specs/salary-breakdown-view/requirements.md`.

## Context and Reference

The user attached a screenshot from a reference platform (the "Tayar" app) showing the desired layout for a courier's weekly salary breakdown. I reviewed the current codebase and found that **most of the underlying data already exists**, and what's needed is a reorganized/added display of it in two places — not a system built from scratch:

1. **Already exists** (`src/lib/payroll/engine.ts`): the fields `tips_piasters`, `client_bonus_piasters`, `company_bonus_piasters` are part of `WeeklyExtras`, and are rendered as line items (`TIPS`, `CLIENT_BONUS`, `COMPANY_BONUS`) inside `PayslipLine[]` via `PayslipLines.tsx`.
2. **Already exists**: a table of the week's days with order counts and daily amount — in the courier portal (`PayslipDaysTable` in `src/components/portal/PayslipCards.tsx`) and in the team's week-entry screen (`WeekEntrySheet.tsx`, around lines 312-328).
3. **Does not exist / needs adjustment**: the specific layout in the reference screenshot — a standalone summary card for "Total Bonuses and Tips" followed by "Salary After Bonuses" as a clear intermediate step, a colored badge for the order count next to each day, a heading showing the full date range (`25-31 Oct 2026`), and an explanatory note about the calculation formula below the table — these **presentational** details don't currently match the screenshot in `PayslipDaysTable` or `WeekEntrySheet`.

---

## Requirement 1: Standalone "Total Bonuses and Tips" summary card on the payslip detail page (courier portal)

**WHEN** the courier opens a weekly payslip's detail page (`/v/[slug]/portal/earnings/[id]`) **THEN**, before the existing "Calculation Details" section (`PayslipLines`), a summary card with two rows must appear:

- First row: "Total Bonuses and Tips" = the sum of `tips_piasters + client_bonus_piasters + company_bonus_piasters` from `payslip.result`.
- Second row: "Salary After Adding Bonuses" = the same current `net_piasters` value (since bonuses and tips are already factored into `net_piasters` by the engine, this row is explanatory, not a new calculation).
- A small explanatory note below both rows (matching the reference screenshot's tone): "Salary after adding bonuses and tips, and after deductions and advances. The order count shown is for illustration only; the correct amount is the [company/client name] bonus."

**Design note**: no new database field is needed — this is a computed view derived from the existing `PayslipResult` in `src/lib/payroll/engine.ts`. Implement it as a new `BonusSummaryCard` component inside `src/components/portal/PayslipCards.tsx` (or a standalone file), called from `src/app/v/[slug]/portal/earnings/[id]/page.tsx` before `PayslipLines`.

## Requirement 2: Visually highlight the "Net Total" as a distinct row

**WHEN** the summary card from Requirement 1 is displayed **THEN** the "Net Total" (`net_piasters`) must appear in a separate row with a distinctive background (light blue, or the vendor's own brand color `vendor.theme_color`) beneath the card, visually distinguishing it from the two bonus rows — exactly as in the reference screenshot. The existing header style (`bg-navy text-white`) already used at the top of the payslip detail page can be reused, or a new row can be added in the same visual language.

## Requirement 3: Improve the "Days Breakdown" table to match the reference layout

**WHEN** the week's days table is rendered — in the courier portal (`PayslipDaysTable`) and in the team's week-entry screen (`WeekEntrySheet`) **THEN**:

1. The table must carry a heading showing the week's full date range (e.g. "Days Breakdown 25-31 Oct 2026") — the `weekDatesLabel` function already exists in `src/lib/payroll/engine.ts` and can be used directly in the heading (confirm it's actually used in both places, not only in the main payslip header).
2. The order count must be shown inside a colored badge instead of plain text: light green for normal days, orange/light yellow for days with a notably low order count (below a threshold the team defines, e.g. less than 50% of the week's average), and a red badge reading "No Orders" for days with zero orders entirely (instead of the current plain "—" or "day off" text for a non-worked day).
3. A fixed explanatory note must be added below the table (in both locations) matching the actual calculation formula in `engine.ts`: "A day's order value = number of orders × the order rate, before bonuses, tips, and deductions."

**Design note**: no change to the underlying data — `day.day_orders`, `day.night_orders`, `day.total_piasters` from `PayslipResult.days` already exist and are sufficient; what's needed is purely a styling redesign plus the colored badges and the note.

## Requirement 4: The same display elements in the admin's payroll closing screen

**WHEN** a team member opens the week-entry/closing screen for a given courier (`WeekEntrySheet.tsx`, used from `/dashboard/payroll`) **THEN** the same "Total Bonuses and Tips" + "Net Total" summary card (Requirements 1-2) must appear **in the existing preview area** (`preview.result`, already rendered via `PayslipLines` in `dark` mode), in addition to applying the same days-table improvements from Requirement 3 to the current input rows (`form.days.map(...)`, around lines 312-328) — so the team can review exactly the same layout the courier will see, before publishing.

**Why this matters (explicit user request)**: "and it should also exist in the payroll closing screen on the admin dashboard" — meaning the display must match between both sides, not just be added to one side, to avoid any discrepancy between what the team sees while closing the week and what the courier sees after publishing.

## Requirement 5: Preserve the existing breakdown between client and company bonuses

**WHEN** "Total Bonuses and Tips" is calculated **THEN** the existing distinction between `TIPS` (tips), `CLIENT_BONUS` (client bonus, e.g. Amazon's) and `COMPANY_BONUS` (company bonus) must remain visible in detail in the existing "Calculation Details" section (`PayslipLines`) exactly as it is today, and the new card from Requirement 1 is **an additional summary on top of it, not a replacement** — to ensure no existing accounting transparency is lost.

---

## Mandatory constraints (from `.kiro/steering/`)

1. **All calculations in integer piasters only** — do not introduce any new floating-point operation; the new card only sums existing `*_piasters` values and formats them with `formatPiasters()`.
2. **Do not create new database fields** for this task — all required data is already derived from the existing `PayslipResult`; any schema change proposed outside this scope requires a separate review.
3. **Do not alter the `net_piasters` calculation logic in **`engine.ts` — this task is presentation-only, not a change to the financial calculation logic itself. Any test in `engine.test.ts` must remain passing without modification.
4. **Language and RTL consistency** — any new text (the explanatory note, badge labels) must be in Arabic and consistent with the project's current full RTL direction.

## Out of scope

- Changing how bonuses are calculated, or adding new bonus types.
- Exporting/printing the salary breakdown in the new layout (PDF) — the existing export (`payout-sheet.ts`) stays as-is unless updating it is requested in a separate task.
- Per-vendor customization of the "low orders" badge threshold — a single fixed global threshold is used in this first release.

## Suggested steps for Kiro

1. Write a `design.md` covering: the new `BonusSummaryCard` component and where it's called from in both the courier portal page and the admin closing screen, and the threshold for the "low orders" badge.
2. Write a `tasks.md` ordered as: (1) the shared summary component, (2) update `PayslipDaysTable` (courier portal), (3) update `WeekEntrySheet` (admin dashboard) to use the same components, (4) visual test on both cases (a day with no orders, a day with low orders, a normal week).

