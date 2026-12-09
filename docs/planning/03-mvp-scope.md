# 03 - MVP scope

Third of seven planning documents. 9 December 2026.

Status: accepted by Ahmed on 9 December 2026. The six items below were put to him in chat and he was asked to add to them or cut from them; he replied "تمام", so this is the agreed v1 cut. The facts are his. The questions at the end are still open.

## What the MVP has to do

From document 01: his pains, in his own order, are weekly payroll closing, a database of every courier's papers and documents, recording deductions, commitments and incentives against each courier, and distributing work between supervisors and couriers. Weekly payroll closing is the pain he ranked first.

The close depends on one input: Amazon's weekly courier invoice, which arrives by email as an Excel attachment carrying the courier code, how much each courier worked, the number of orders, dues, allowances, bonus and the vendor profit percentage. No sample exists yet, so the import is a column-mapping screen bound at onboarding and automatic after that.

From document 02: no Egyptian product sells a weekly courier close. That is the wedge this MVP is built on.

## The agreed v1 cut

Agreed by Ahmed on 9 December 2026.

1. Weekly Amazon invoice upload plus column mapping. The first upload binds the columns; every upload after that parses on its own. The mapping is settings, not code.
2. Courier registry with documents and expiry dates. Each courier's papers in one place, with expiry tracked, because the close depends on who is active and whose papers are valid.
3. Weekly close. Worked amount plus orders, dues, allowances and bonus, minus deductions, gives net per courier, with the vendor percentage carried through. One number per courier per week that can be checked.
4. Deduction, commitment and incentive rules as settings. Rules live in configuration per project and per branch, because the four Amazon Now branches do not share one payment or accounting model.
5. Distributing couriers across supervisors and projects. Which courier is on which project, branch and shift, and under which supervisor.
6. Dashboard by courier, project and branch. The numbers from the close, the differences, and each courier's state.

## Explicitly out of v1

- Money transfer. Payout records and reconciliation come first, actual transfers after.
- The client-facing site, meaning the per-tenant application page each client buys.
- Subscriptions and billing for eCourier itself.
- A courier mobile app.

## How the cut follows his ranking

- Weekly payroll closing, his first pain: items 1, 3 and 4.
- The courier documents database, his second: item 2.
- Deductions, commitments and incentives, his third: item 4.
- Work distribution, his fourth: item 5.
- The dashboard: item 6. It comes from his stated vision for the MVP, not from the pains list.

Nothing in the cut sits outside his four pains, except the dashboard.

## Open questions for him

Asked now, three only, because he answers by number:

- Which of the six stays, which goes, and what is missing.
- For documents: is storing the papers with expiry dates enough for v1, or does it need reminders and a block when a paper has expired?
- Who uploads the invoice each week: a supervisor, the owner, or whoever closes payroll?

Held back until the phase each one belongs to:

- Is the dashboard part of v1, or does it come after the close works?
- For distribution: is assigning couriers to projects, branches and supervisors enough, or does it need shift scheduling too?
- His ordering decision in document 01 puts his own company site first, then the product. Does the site get built before this v1, or in parallel? The site is not in this cut.

## What is still not true

- The customer has not seen anything.
- No invoice sample exists.
- The courier count on Talabat, Breadfast and noon minutes is still unknown.

This is a living document. It changes as planning continues, and the questions above close one at a time as Ahmed answers them.
