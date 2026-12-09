# 04 - Data model

Fourth of seven planning documents. Draft, 9 December 2026.

Status: the v1 cut in document 03 was accepted by Ahmed on 9 December 2026. This document turns that cut into the records everything else sits on. The facts in it are his. Where the model needs a decision only he can make, it is written as an open question instead of being chosen here. Anything that is a proposal rather than a fact is labelled.

## What the model has to hold

- One company running couriers across projects and branches. Today that is the first customer; the product is sold to more companies later, so the company is the root of every record.
- Roughly 300 couriers on Amazon Now alone, with the total across projects believed under 500.
- Four Amazon Now branches, with two different accounting systems across them, so pay rules differ by branch and by project.
- One source of weekly work data today: Amazon's courier invoice, an Excel attachment by email, with the courier code, worked amount, orders, dues, allowances, bonus and the vendor profit percentage per courier.
- Courier documents with expiry dates.
- Deductions, commitments and incentives as rules per project and per branch.
- A weekly close that produces one net figure per courier.

## The records

**Company.** The tenant. Every other record belongs to one company. Fields: name, status. Links to projects, couriers, users.

**Project.** A platform engagement: Amazon Now, Talabat, Breadfast, noon minutes. A company can run several at once. Fields: name, platform, status. Links to branches, assignments, rules, invoice imports.

**Branch.** Belongs to a project. The four Amazon Now branches sit here, and because two accounting systems run across them, the branch is where pay and accounting differences attach. Fields: name, project, accounting system reference. Links to assignments, rules. This is an assumption with the alternative named: if the four are the company's own branches rather than the platform's, then the branch hangs off the company instead, and the project link moves to the assignment.

**Courier.** The person. One row per courier as the company knows them, with the platform codes that identify them on each platform. Fields: name, national ID and phone as the company records them, status (applicant, active, stopped), company. Links to documents, assignments, invoice lines, close lines.

**Courier document.** One paper per courier: type, number, issue and expiry dates, the uploaded file, verification state. Expiry is a first-class field because the close depends on who is active and whose papers are valid.

**Supervisor.** A person who distributes work to couriers. Fields: name, company, status. Links to assignments.

**Assignment.** The join between a courier and where they work: courier, project, branch, supervisor, shift, and the period it holds for. This is the record that answers "which courier is on which project, branch and shift, under which supervisor".

**Week.** The payroll period for a company and project. Fields: company, project, start date, end date, state (open, imported, closed). Every activity line and every close line belongs to exactly one week.

**Invoice import.** One uploaded Amazon file. Fields: company, project, week, the file, who uploaded it, when, the column mapping used, and its state (uploaded, mapped, reviewed, posted). The mapping lives here as settings, so a change in the invoice layout is a new mapping, not a code change.

**Invoice line.** One courier's row from one invoice import: the platform courier code, worked amount, orders, dues, allowances, bonus, vendor profit percentage, plus the raw values as they arrived. This is the courier activity record for the week, and it is the evidence behind every number in the close.

**Rule.** A deduction, a commitment or an incentive, scoped to a company and optionally to a project and a branch, with an effective date and a value or formula. Rules are settings, so the four branches can differ without code changes.

**Vendor charge.** An amount the company puts against a courier for one week, and the thing that moves that week's net. Two kinds, both entered by a supervisor by hand: a one-off deduction, charged to the week it belongs to, and an advance installment, which belongs to the advance it came from. Fields: type, amount, courier, week, who entered it, when, an optional note, and for an installment the advance it belongs to. Vendor charges are separate records, never edits to the invoice.

**Advance.** Money the company paid a courier ahead of the week it is earned in. Fields: courier, total amount, number of installments, start week, and the schedule the supervisor chose. An advance generates one installment charge per week, each landing on the week it belongs to, so the weeks it covers carry part of it and the weeks after it carry nothing.

**Close line.** One courier's week, closed: the invoice amounts (dues, allowances, bonus) plus and minus the vendor charges for that week, giving net for that courier, with the vendor percentage carried through. Every close line points back to the invoice line it came from and to the vendor charges that changed it.

**Payout record.** The payment against a close line: amount, method, reference, date, state. Actual money transfer is out of v1, but the record of what was paid is what makes reconciliation possible, so the model has the slot now.

## How the records relate

```
Company
  ├── Project (Amazon Now, Talabat, Breadfast, noon minutes)
  │     ├── Branch (four on Amazon Now)
  │     │     └── Rule (deduction / commitment / incentive)
  │     ├── Week
  │     │     ├── Invoice import (file + column mapping)
  │     │     │     └── Invoice line (one per courier)
  │     │     ├── Vendor charge (one-off deduction, or an advance installment)
  │     │     └── Close line (one per courier)
  │     │           ├── points to its invoice line
  │     │           ├── points to the rules that applied
  │     │           └── Payout record
  │     └── Assignment (courier + branch + supervisor + shift)
  ├── Courier
  │     ├── Courier document (with expiry)
  │     ├── platform codes
  │     └── Advance (total, installments, start week; generates one charge per week)
  └── Supervisor
```

Read the other way: a close line belongs to one courier and one week; that week belongs to one project; the branch comes from the assignment that was in force that week.

## Where the weekly numbers come from

Decided by Ahmed on 9 December 2026: part of the weekly figures comes computed from Amazon, and part comes from the company itself. His supervisors enter the second part by hand, the way they enter deductions or advances (سلف) today.

So every week has two sources:

1. The Amazon invoice: worked amount, orders, dues, allowances, bonus and the vendor percentage. It is read as it arrives and never edited.
2. Vendor charges: a one-off deduction charged to its own week, or an advance installment, both typed by a supervisor.

Net per courier for the week is the invoice amounts plus and minus the vendor charges that land in that week. The invoice line stays immutable and traceable to the imported file; vendor charges are separate records that say who entered them and when.

On advances, Ahmed decided on 9 December 2026 that an advance is charged according to its type and the supervisor's choice: a single installment next week, or more than one payment. The supervisor picks the schedule, so the model stores the schedule rather than assuming one.

## How the invoice import fits

1. Someone uploads the weekly Amazon file against a company, project and week.
2. On the first upload the columns are mapped by hand; the mapping is saved as settings for that company and source.
3. Every upload after that parses on its own and produces invoice lines.
4. Each invoice line is matched to a courier by platform code. Lines that do not match are surfaced for a person to resolve, never dropped.
5. The close reads the invoice lines, adds the vendor charges that land in that week, and writes close lines.
6. The first real import is reviewed by eye before the close is treated as trusted, as Ahmed decided.

## Proposals, to be agreed

- Keep the raw imported values on every invoice line, so a disputed week can be traced to the file that produced it.
- Store the close as a snapshot. Reopening a closed week creates a new version instead of changing the old numbers.
- Give every rule an effective date, so changing a rate in March does not rewrite February.
- Match couriers by platform code plus company, never by name.

## Open questions, not decided here

- Is a courier one record across all platforms, or one record per platform with its own code? The invoice carries Amazon's code; the other three platforms will carry their own.
- Is a branch the company's own branch, or the platform's branch? "Four Amazon Now branches" reads like the platform's distribution points, but the company may also think in its own branches.
- Does the vendor profit percentage belong to the invoice, the project, or the branch? The invoice carries it per courier; whether it varies by branch is unknown.
- Does a courier ever work two projects in the same week? The model allows it through assignments; whether it happens in practice is unconfirmed.
- Which day does the week start, and which day does it close?
- Are deductions ever derived from documents, for example an expired paper, or do they only come from rules?
- Is a shift something the system schedules, or a value that arrives with the invoice and is only recorded?

## Assumptions made to draw the model

Each one names the alternative it could be swapped for, so it can be corrected rather than discovered later.

- The company is the root record and the product is multi-tenant from the first day. Alternative: single-company records now, tenancy added later.
- A branch belongs to a project. Alternative: branches are the company's own, in which case branch hangs off the company and the project link moves to the assignment.
- Amounts are stored in the currency they arrive in, with the Amazon invoice assumed to be in EGP. Alternative: one company currency, converted at import.
- One week record per company and project, because the invoice is per project. Alternative: one company week across all projects, with the projects as splits inside it.
- A courier is one record with per-platform codes. Alternative: one record per platform.
- A payout record slot exists even though transfers are out of v1, because reconciliation needs the record of what was paid.
- The vendor percentage is carried on the invoice line and through the close, since the invoice carries it per courier.

The model does not compute dues, allowances or bonus from worked amount and orders. Those arrive from Amazon. What the company adds, it adds as vendor charges, and an advance's installments land one per week by the schedule the supervisor set.

One detail is not stated and does not block the model: whether an advance splits evenly across its installments or the supervisor sets each amount. The model stores the amount on each installment, so both fit.

This is a living document. It changes as planning continues.
