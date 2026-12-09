# 05 - Users, roles and permissions

Fifth of seven planning documents. 9 December 2026.

Status: the five roles are agreed. They were put to Ahmed on 9 December 2026, and he answered that all five are complete: nothing missing, nothing to split or merge. The permission table below is proposed against those roles and is not yet agreed. Everything else is built on what is already settled in documents 03 and 04. Where a permission can only be decided by him, it is written as an open question and nothing is chosen in its place.

## What the permissions have to hold

From 04: the company is the root record, a project sits under it, a branch sits under a project, and a week belongs to a company and a project. Vendor charges are entered by a supervisor, advances carry installments and the supervisor picks the schedule, the imported invoice is never edited, and the four Amazon Now branches run on two different accounting systems.

So a permission has two halves, and both are scoped: what a person may do, and what a person may see. The scope is always the same three steps, company, then project, then branch. A role without a scope is not a permission yet.

## Two records this adds to the data model

04 links the company to its users but does not define them. This document needs two records:

**User.** A person who signs in: name, how they sign in, company, status. A user belongs to one company.

**Role assignment.** The join between a user and a role, with its scope: company, or a project, or a branch. Fields: user, role, scope, who granted it, when.

Everything below is a role assignment, not a user. The same person can hold two roles in two scopes.

## The five roles, agreed

Agreed by Ahmed on 9 December 2026: all five are complete, nothing missing, nothing to split or merge.

1. **Owner.** Everything, plus branch and rate settings.
2. **Project or branch manager.** Only their own project and branch.
3. **Supervisor.** Enters deductions and advances, distributes couriers.
4. **Accountant.** Uploads the invoice, closes the week, approves payout.
5. **Courier (المندوب).** Sees only their own statement and dues.

The courier is المندوب, plural مناديب, in the words he uses. The documents use the English word in prose and keep his word wherever the records are named.

## The permission table, proposed

The roles are settled; the cells are not. `own` means the role's scope only, so a branch manager on one branch, or a supervisor on their own couriers. `open` means the permission is undecidable without Ahmed and is listed under open questions below.

| Action | Owner | Branch manager | Supervisor | Accountant | Courier |
| --- | --- | --- | --- | --- | --- |
| Company settings, users, role grants | yes | no | no | no | no |
| Create projects and branches | yes | no | no | no | no |
| Rules and rates: deductions, commitments, incentives | yes | open | no | no | no |
| Create and edit a courier record | yes | own | open | no | no |
| Upload a courier document, set expiry | yes | own | open | no | no |
| Assign a courier to project, branch, supervisor, shift | yes | own | own | no | no |
| Upload the weekly invoice and bind its mapping | yes | no | open | yes | no |
| Edit an imported invoice | no | no | no | no | no |
| Enter a vendor charge, one-off deduction | yes | open | own | no | no |
| Create an advance and choose its installments | yes | open | open | no | no |
| Close the week | yes | no | no | yes | no |
| Reopen a closed week | open | no | no | no | no |
| Approve payout | open | no | no | yes | no |
| Dashboard and close numbers | all | own | own | all | no |
| Own statement and dues | yes | yes | yes | yes | own |

The two rows that are fully settled by 04 are the invoice and the vendor charges. The invoice row is `no` for every role, including the owner, because 04 records it as read-only once imported. The vendor charge row has the supervisor as the writer because 04 records that the supervisor enters it by hand, and the record keeps who entered it and when.

## What the settled facts already fix

- **The invoice is read-only once imported.** No role edits it. A wrong import is corrected by importing again or by a vendor charge, never by an edit. This is a permission, not just a data rule.
- **Vendor charges are entered by a supervisor.** Supervisor write access to vendor charges follows from 04. Whether anyone approves the charge afterwards is not settled.
- **An advance carries installments and the supervisor picks the schedule.** Choosing the schedule is therefore a supervisor action. Whether the supervisor also opens the advance is not settled, and it is money, so it stays open.
- **Rates attach to a branch**, because the four branches run on two accounting systems. Whatever role holds rate permission has to be able to hold it at branch level. Who that role is, is the open question.
- **The company is the root record.** A role grant never reaches across companies, and no role sees another company's data.

## Where the courier role sits in v1

The courier role is defined here because the records need it: a close line belongs to one courier, and a statement has an owner. But the courier mobile app is out of v1, per 03, so there is no surface for this role yet.

That means the courier role exists in the permission model and stays switched off until a surface exists. Whether a courier gets any login in v1 at all is an open question, and it does not block the build.

## Open questions, not decided here

1. **Rates.** Does the owner alone change rates, or can a branch manager change rates for their own branch? Two accounting systems across four branches make this live.
2. **Courier records and documents.** Who creates a courier record, and who verifies a document? 01 has supervisors distributing work, which points at the supervisor; papers and expiry may belong higher.
3. **Approval of vendor charges.** Does a vendor charge land in the close directly, or does the accountant or owner approve it first? 04 says the supervisor enters it and does not say anyone checks it.
4. **Who opens an advance.** The supervisor picks the installments, but an advance is money paid out before the week it is earned in, so opening it may belong with the accountant.
5. **Reopening a closed week.** Can a closed week be reopened, and by whom? 04 proposes a new version instead of changing the old numbers, which needs a permission behind it.
6. **Payout approval.** Does the accountant's approval release the payout on its own, or does the owner also approve, or approve above an amount?
7. **Courier login in v1.** Is there a courier sign-in in v1, or does the statement stay a printed or exported page until the app exists?
8. **Who uploads the invoice.** This is 03's question, not a new one. It is repeated here only because it draws the accountant's boundary, and it should be asked once, from 03.

## Assumptions made to draw this

Each one names the alternative it could be swapped for.

- One user can hold more than one role. Alternative: one role per user, with separate logins.
- A supervisor sees only the couriers assigned to them. Alternative: every supervisor sees every courier in the branch.
- A user belongs to one company. Alternative: one login usable across companies for a person who serves several.
- A role grant is always scoped, so there is no company-wide grant that silently covers every branch. Alternative: grants at company level with branch filters applied later.
- Role changes take effect immediately and the record keeps who granted them. Alternative: effective-dated role assignments.

## What this document does not cover

- Field-level visibility, for example whether a supervisor sees a courier's national ID or their net pay. Not needed to build the role set.
- Audit detail beyond who entered or changed a record and when.
- Sign-in mechanics: passwords, two-factor, single sign-on.

## What this means for the build

The role names and the two new records can go into the schema now, and the permission table can be enforced as written wherever a row is not `open`. The `open` rows stay unbuilt until he answers, so nothing has to be unpicked later.

This is a living document. It changes as planning continues.
