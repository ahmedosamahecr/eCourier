# 01 - Vision and Customer

First of seven planning documents. Written 9 December 2026, updated 9 December 2026.

Every fact in this document comes from Ahmed on 9 December 2026. Nothing here is taken from the customer directly, because the customer has not seen the product yet. Anything that is a proposal or a stated intention rather than a fact is labelled as such.

## What the product is

eCourier is a system for delivery service companies (DSPs) in Egypt to run their courier operation end to end.

The repository already holds a build of this product. That build is background for planning, not the subject of this document. This document records what we intend to build, starting from the first customer and how they work.

## The business model

eCourier is a SaaS product that Ahmed sells to companies that employ couriers. He is not a recruitment business.

Two websites exist here, and they are not the same thing:

- His own site, B2B only. It presents the system being built and its features, captures leads and contact requests from companies, shows previous work, client testimonials and partners. Nothing on it is aimed at recruiting couriers, and it says plainly that it is not a courier recruitment site, so couriers do not apply there.
- The per-tenant site: the application page each client gets. It is part of what the client buys, not part of Ahmed's own site.

Settled: his own site exists to acquire client companies, not couriers. That question is closed and is not carried in the open questions below.

His ordering decision, stated as decided rather than as a proposal: his own company site comes first, then the product.

## The target segment

Companies that employ or supply couriers, ranging from mid-size operators to established staffing firms.

Two examples Ahmed named, checked on 9 December 2026:

- speedo.com.eg, titled "سبيدو مصر | وظائف دليفري وتوصيل وتقسيط موتوسيكلات". Its own description calls it a delivery recruitment platform: rider jobs with Talabat, noon and Amazon, plus motorcycle and e-bike instalments and rentals.
- fullspeedlogistics.com, titled "Full Speed | Riders, Couriers & Staffing in Egypt & Dubai". Its own copy says delivery riders, shipping couriers, operations, cleaning and security staff for leading brands, with a 2,700+ workforce every month across Egypt and Dubai.

His reading, given as his view and not as a fact: the first ten customers are likely shaped like his first customer, roughly 100 to 500 couriers still running on Excel and WhatsApp, with the large established firms coming later.

Our observation, not his: Speedo's public site is itself a courier application funnel, because Speedo sells recruitment. eCourier sells software to companies like Speedo. That is the contrast that decides what his own site must not be: not a courier application funnel.

His positioning instruction, given on 9 December 2026: the product should not read as specialised. In his words: «مش عايزة متخصص اوى كدا عايزة عام». This is positioning, not a change to what gets built: the capability stays as documents 03 and 04 describe it, and the way it is described to the market stays general enough for any company that employs couriers. It is recorded here and kept out of the functional documents on purpose.

## Where the audience goes later, stated by Ahmed

Stated direction, not v1 scope. In his words: «وبعدين انا بعدين السيستم دا هيبقى متاح لاى حد عندة مناديب سواء بقى صيدلية او سوبر ماركت وعايز يديرهم».

The direction is that the system later serves any company that owns couriers and wants to run them, not only delivery service companies. A pharmacy or a supermarket with its own riders is the example he gave. He used the word بعدين, later, so this is where the product goes, not what document 03's v1 cut covers. The v1 cut is unchanged.

Where it would touch the model, in document 04's terms:

- The company stays the root record. A pharmacy or a supermarket is a company like the first customer, so the shape of the model admits one without a new root record.
- A project stops meaning a delivery platform and means one operation the company runs, with branches under it. A supermarket with five stores is one company, one project and five branches, which is the same shape as four Amazon Now branches under one Amazon Now project.
- What breaks is the assumption that every project has a platform sending work data. A pharmacy has no Amazon invoice, so the weekly import surface would have to take a file the company makes itself, or take the same figures typed in. That is a change inside the import surface, not a new record.
- Rules that assume a platform vendor, such as the vendor profit percentage carried on the invoice, become settings that some companies simply do not use.

Nothing here is built, and nothing in the v1 cut changes because of it.

## The first customer

One company that runs a group of delivery couriers working across four platforms: Amazon Now, Talabat, Breadfast and noon minutes.

Ahmed chose this company because they want a system to manage their whole operation.

What we know about their size:

- About 300 couriers on Amazon Now alone.
- The exact count on the other projects is not known.
- Ahmed believes the total across the projects does not exceed 500 couriers.

## The commercial structure

The company is a vendor to Amazon Now. It supplies couriers to Amazon Now branches, and it has about four such branches.

The four branches do not share one payment or accounting model, because Amazon Now itself runs two different accounting systems.

The direct implication for the product: pay rules have to be configurable per project and per branch. A single formula written into the software will not fit this company, and it will not fit the next one either.

## Go-to-market

Decided by Ahmed, stated as decided on 9 December 2026, in his order: he will sell to the first customer, the one with 300 couriers on Amazon Now, and stay with them developing the system until it is right, then take it public with a marketing plan, as an independent project.

In short: one design-partner customer first, then public launch.

Our observation, not his instruction, reframed after he pushed back on an earlier version of this note: the risk with a single design partner is not custom software instead of generic software. For vertical SaaS the first customer's requirements are the segment's requirements, so building them is building the product.

The line that matters is capability versus value:

- The capability is payroll closing, documents, deductions and incentives, distribution and analytics. It is built once and shared by every customer.
- The value is commission rates, per-branch rules, shifts, deduction limits and payment cycles. These differ between companies even inside the same segment, so they are settings.

The test for falling into the trap: to run a new customer, do you need to change code, or do you need to change settings? That is also why per-branch and per-project pay rules have to be configuration and not hardcoded logic.

## How they work today

Excel and WhatsApp. Nothing else.

There is no system holding the operation, no shared database, and no dedicated tool for payroll, documents or work distribution.

The one input that arrives from outside is Amazon's weekly courier invoice, an Excel attachment sent by email. It is covered in its own section below.

## The weekly data source

The weekly work data arrives by email from Amazon, as an Excel attachment holding the courier invoice (فاتورة المناديب). That invoice is the input the weekly payroll close depends on.

Per courier, it carries the courier code, how much each courier worked, the number of orders, dues (المستحقات), allowances (البدلات), bonus (البونص), plus the vendor profit percentage.

Ahmed does not have a copy right now, so there is no sample to design against today.

How the import works, decided by Ahmed and recorded as decided:

- Build the foundations first. The invoice structure gets pinned at client onboarding: we ask the customer for a copy of their own Amazon courier invoice, dummy data acceptable, and build the structure against it.
- The system includes a weekly file upload surface. The first upload is where the column mapping is bound, and every upload after that parses automatically.
- The first real import is supervised and reviewed by eye. Once it matches, later imports run automatically.
- The mapping is settings, not code, so a change in the invoice layout does not need a code change.

That is an MVP requirement for the data and import phase. The same upload and mapping surface has to take Talabat, Breadfast and noon minutes when they come.

## Their pains, in the order Ahmed ranked them

1. Weekly payroll closing.
2. A database of every courier's papers and documents.
3. Recording deductions, commitments and incentives against each courier.
4. Distributing work between their supervisors and the couriers.

Ahmed confirmed one hypothesis about why the operation is hard: because four platforms run in parallel, the hard part is money per courier per platform, reconciling what the platform paid against what the company paid out, and knowing which courier is on which shift on which platform.

## What the customer has and has not confirmed

Confirmed by the customer: nothing. They have not seen the product, and no part of it is validated by them.

Held by Ahmed but not yet tested with the customer: the four pains and their order, the size estimate, the branch and accounting structure above, the target segment and the reading about the first ten customers, the weekly data source and the fields it carries, and the reconciliation hypothesis.

## What success would look like for this first customer

This is our reading, drawn from the pains above. It is not the customer's own definition of success, and it is not a commitment. It needs to be checked with them.

- Weekly payroll closes from eCourier instead of Excel.
- Every courier's papers and documents sit in one database the company can search.
- Deductions, commitments and incentives are recorded per courier and are usable at payroll time.
- Work is distributed between supervisors and couriers through the system instead of WhatsApp.
- Money per courier per platform can be reconciled: what the platform paid against what the company paid out, and who is on which shift on which platform.

## Ahmed's stated vision for the MVP

This is his stated vision, given as a story, in this order. It is not an agreed scope.

1. A website that presents the company and its image, and receives inbound contact from new projects or companies that want to work with it. This is his own site as described above: companies only, no courier applications.
2. Then a system that runs the whole chain: a courier applies, uploads their papers, gets them back, is activated, is distributed across projects, then payroll is closed, paid, and transferred through the system. He described it as ERP plus CRM plus payroll plus accounting. The courier applies on the per-tenant application page that each client buys, not on his own site.
3. A strong dashboard showing all his analytics, his numbers and his data.

## What this implies for the MVP

Proposal only. This is a proposal to be agreed in the next planning step, not a decision, a scope or a commitment.

- Payroll closing is the core of the MVP, because it is the pain he ranked first and the thing that will make the first customer pay and stay. The courier documents database comes with it, since payroll cannot close cleanly while papers sit in Excel and WhatsApp.
- The website ships first, by his decision, and it is small and fast to build compared with the operation. Payroll closing is still the core of the product: the site brings client companies in, payroll is what makes a client stay. The order is a sequencing choice, not a statement about where the value sits.
- Pay rules must be configurable per project and per branch, not one formula in the software, because the four Amazon Now branches do not share a payment or accounting model.
- Model money per courier per platform from the start, with four platforms in parallel. Reconciliation cannot be added later onto a single-platform payroll model without rebuilding it.
- Record deductions, commitments and incentives against the courier as their own records, not as free text on a payslip, so payroll and reconciliation can both use them.
- Treat Excel and WhatsApp as the current system of record. Where the MVP covers a workflow, it replaces both for that workflow rather than running beside them.
- Real money transfer through the system comes last. Payout records and reconciliation come first, actual transfers after, because a mistake there is someone's wages and it needs a payment provider.
- Put the product in front of this customer early and often. Nothing is validated yet, and every point above rests on Ahmed's account of the operation, not on the customer's.

## Open questions for the next planning step

- Which company is it, who is the contact, and who decides.
- Exact courier counts per project: Amazon Now, Talabat, Breadfast, noon minutes.
- Which of the four Amazon Now branches sit on which of the two accounting systems, and how each branch pays the company.
- What "the whole operation" covers for them, beyond the four pains they named.
- How weekly payroll closing works today: what goes in, which day of the week it closes, and who signs off.
- Which documents they keep per courier, and what they need to check on them.
- What deductions, commitments and incentives mean in their words, and how they are calculated today.
- How work is distributed today between supervisors and couriers.
- What Talabat, Breadfast and noon minutes send as work data, in what form and how often. Amazon is known: a weekly courier invoice by email.
- The customer's own Amazon invoice, dummy data acceptable, at onboarding, to pin the column set.
- Whether and when the customer will look at the current build.
- What the customer themselves would count as success.

This is a living document. It changes as planning continues.
