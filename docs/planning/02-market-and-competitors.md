# eCourier: competitor map and the gap

Second of six planning documents, 9 December 2026.

Egypt, December 2026. Prepared for Ahmed. Every claim carries its source URL. `[V]` = read on the source page. `[I]` = my inference from those sources.

## Bottom line

Nobody in Egypt sells what eCourier is: a system where a fleet company onboards a courier, tracks his papers, assigns him across projects and branches, and closes a **weekly** payroll with deductions and incentives. What exists splits in two: Egyptian shipping/courier systems that own the parcel and the cash (Shipping Eyes, FlowShip, Mirsal, Smart Return, Traseallo) and Egyptian HR systems that own attendance and monthly salary (Mawared HR, ZenHR). The first group stops at shipment commissions and cash custody. The second group has never seen a delivery order and closes monthly. The one product that matches eCourier feature for feature, Dou, sells in Saudi at 499 SAR/month for up to 10 drivers [V]. Egypt's buyer pool is countable and small: roughly 150-250 companies that run 25+ couriers, of which about 50 are Talabat's authorized agents and about 25 are Amazon Now distribution points [V/I]. That is a real business at the right price and a poor fit for per-courier pricing copied from global tools.

---

## Map A: who sells this in Egypt today

| Product | Company | Covers | Weekly payroll closing | Per-courier docs | Deductions/incentives | Courier across projects & branches | Published price |
|---|---|---|---|---|---|---|---|
| Shipping Eyes | MENA, Egypt-first (Paymob/Fawry integrations; 100+ shipping companies since 2020 in 4 countries, USD pricing) | Parcel ops + double-entry accounting + courier cash custody | No (monthly statements, per-shipment ledger) | No | Commission per delivered shipment; no incentive scheme | Branch/courier custody + per-courier credit limit; no project allocation | Yes: from $100/mo, $250/mo, $2,500/yr, lifetime option |
| FlowShip OS | Egyptian | Parcel ops, COD, double-entry, Arabic address parsing, Android driver app | No | No | Not stated | Branches only | Not published |
| Mirsal (ex-ME Shipping) | Egyptian (single-vendor product) | 4 portals, 7 roles, 3 ledgers (courier custody, merchant payable, branch cash), RTO, AWB | No | No | Per-route pricing, no courier pay rules | Branches only; courier portal is a mobile web page, not an app | Not published |
| Smart Return (العائد الذكي) | Egyptian software house, 24+ systems | 3PL courier ops, VRP routing, merchant portal, COD | No | Claims courier files + **vehicle documents** | Claims "commissions and incentives per successful shipment" | Branches/hubs | Not published |
| Traseallo | Trasealla Solutions, Abu Dhabi + Riyadh; runs an Egypt-specific page | Dispatch, live tracking, Arabic-first, WhatsApp tracking, COD settlement per driver | No | No | Daily earnings display only | Zones, not projects | Yes: $140/$240/$460 per month by volume, unlimited drivers |
| eWORX ERP | Egyptian (Giza), founded 2012 | ERP for shipping companies; defines couriers and a per-courier percentage | No | No | Per-courier percentage | Not stated | Not published |
| Mawared HR | Egyptian/MENA HRMS, 1,350+ businesses, logos include **Breadfast and Talabat** | GPS + face attendance, shift scheduling, penalties, monthly payroll, multi-site | No (monthly payroll) | "Documents" inside the employee file | Auto penalties, deductions, loans | Multi-site sign-in; no project allocation or delivery data | No rate card |
| ZenHR | MENA HR/payroll, localized in 11 countries incl. Egypt | GPS attendance, multi-branch payroll, employee self-service | No | Employee file | Payroll rules | Multi-branch, not multi-project | Custom quote per employee count |
| Hunt ERP "Plan on the Go" | Egyptian ERP vendor | Field-rep tracking, routes, collections with supervisor approval, day settlement, targets and commissions | Daily settlement, not weekly payroll | No | Targets + commissions | Routes, not branches | One-time licence, "half the price of SalesBuzz" |
| Dou (Fleet OS) | **Saudi** | Attendance and shifts without devices, salary + bonus + advances + deductions from one source, AR/EN driver app, dashboards, locked months, shortage alerts before shift, rider hours sold to restaurants (Flex) | Monthly, but with locked closed months and per-contract settlement | No | Yes | Yes: same riders across branches/cities, separate settlement per contract | **499 SAR/month up to 10 drivers** |

Sources: [shippingeyes.com](https://shippingeyes.com/) and [pricing](https://shippingeyes.com/pricing) and [FAQ](https://shippingeyes.com/faq) · [flowship.site](https://www.flowship.site/) · [mostafaelwan.com/shipping-system](https://mostafaelwan.com/shipping-system) · [smartreturn.com.eg/products/shipping-courier](https://smartreturn.com.eg/products/shipping-courier) · [traseallo.com/pricing](https://traseallo.com/pricing), [about](https://traseallo.com/about), [Egypt page](https://traseallo.com/solutions/delivery-software-egypt) · [eWORX post](https://ae.linkedin.com/posts/eworks-it-solutions_e-erp%D9%84%D9%84%D8%B4%D8%AD%D9%86-%D8%A5%D8%AF%D8%A7%D8%B1%D8%A9%D8%A7%D9%84%D8%AA%D9%88%D8%B5%D9%8A%D9%84-activity-7424128353600880640-AdUV) · [mawaredhr.com](https://mawaredhr.com/), [pricing](https://mawaredhr.com/pricing) · [zenhr.com/ar/zenhr-pricing](https://www.zenhr.com/ar/zenhr-pricing) · [hunt-eg.com Plan on the Go](https://hunt-eg.com/ar/modules/plan-on-the-go) · [dou.delivery](https://dou.delivery/)

Three things in that table matter more than the rest.

**Traseallo is a warning, not a threat.** It has an Egypt page in Arabic with exactly the pitch a fleet owner responds to (COD settlement per driver, WhatsApp tracking, "mandoub app") and it charges $140 a month for unlimited drivers at the 1,000-delivery tier [V]. Its own about page says the product is Gulf-built with 2M+ deliveries and offices in Abu Dhabi and Riyadh [V]. It is selling Egypt as a landing page, not as a market it understands. What it proves is the price ceiling: a delivery company in Egypt expects to pay $100-460 a month, not per courier [I].

**Mawared HR already sits inside the exact buyer.** Its client wall shows Breadfast and Talabat logos [V], and its own marketing describes rider scenarios line by line: "rider shifts go out as a photo of a spreadsheet every Thursday", "the first orders go out before dispatch knows which riders came in", "riders sign in at the hub and dispatch sees it live", "penalty added to payroll" [V]. That is attendance and monthly salary, sold to delivery-adjacent companies, with no delivery data and no weekly close. If Ahmed sells "attendance and payroll for couriers", he is selling into Mawared HR's installed base with a weaker HR product. If he sells "weekly courier payroll close", he is selling something Mawared HR cannot produce because it never sees the orders.

**Dou is eCourier, one country over.** "برنامج إدارة شركة لوجستية وأساطيل التوصيل": attendance and shifts with no extra hardware, salary, bonus, advances and deductions from one source, AR/EN driver app, operational dashboards, shortage alerts before a shift starts, closed months that cannot be changed retroactively, and the same riders split across branches and cities with a separate settlement per contract, priced at 499 SAR/month for up to 10 couriers [V]. It also claims its delivery companies work with HungerStation, Ninja, ToYou, Amazon and noon [V, vendor claim]. Its weakness is the one thing eCourier should exploit: it closes **monthly** and its unit of work is a restaurant seat, not a platform project [I].

---

## Map B: the global products, grouped by what they actually are

**1. Last-mile delivery management.** Onfleet: $1,349/mo for 5,000 completed deliveries, enterprise "typically starts at $3,099/mo", unlimited users [V](https://onfleet.com/pricing). Shipday: $99/mo for 300 orders, $0.20 per extra order [V](https://www.shipday.com/pricing). Detrack: $29 per driver per month, unlimited web users [V](https://www.detrack.com/pricing/). Track-POD: $49-59 per driver/vehicle per month, minimum 3 drivers [V](https://www.track-pod.com/pricing-delivery-app/). Shipsy and FarEye: custom enterprise quotes, no published tiers [V](https://fareye.com/resources/blogs/shipsy-pricing-guide); Shipsy names Egypt among its Middle East customer markets alongside Dubai, Saudi and Kuwait [V](https://www.cbnme.com/interviews/simplifying-logistics/). Onfleet is used by 3 companies in the UAE according to technology-install data [V](https://theirstack.com/en/technology/onfleet/ae).
Only Onfleet treats driver pay as a product: custom pay rules by task, distance and time, per-driver overrides, and export to a payroll provider [V](https://onfleet.com/payroll). That is pay *calculation*. It is not a weekly close with advances, penalties, document eligibility and per-project recharge, and Onfleet has no attendance or document tracking [I].

**2. Field workforce management.** Connecteam: free up to 10 users, per-user tiers above that, time clock and scheduling [V](https://connecteam.com/pricing/). Deputy: $5 per user per month on Lite [V](https://www.deputy.com/pricing). Homebase: free for one location up to 10 employees [V](https://www.joinhomebase.com/pricing). These solve shifts and clock-in properly and are cheap, but they know nothing about orders, so they cannot compute per-order pay, COD custody, or a courier's split across two clients [I].

**3. Gig worker payroll and payouts.** Wingspan: $10 per active contractor per month, $20 per W-2 employee, with US 1099 filing [V](https://www.wingspan.app/pricing). Tipalti: AP plans from $99/mo, mass payments priced per transaction on top [V](https://tipalti.com/pricing/). Payoneer mass payouts: 190+ countries, 70+ currencies [V](https://www.payoneer.com/mass-payouts/). All three move money well and none of them knows what a courier earned; they assume something else computed the amount [I].

**4. Driver and rider compliance.** Fleetio: $4-10 per asset per month, the only commercial rate card in its category [V](https://www.fleetio.com/alternatives/samsara). Samsara: roughly $27-33 per vehicle, estimated from public procurement records; Motive and others are quote-only [V](https://operationsworld.com/fleet-ops/fms-pricing-snapshot-november-2026/). Regionally, Saphyroo's Drive360 in the UAE tracks driver licences, professional credentials, vehicle registration, inspections and expiries [V](https://saphyroo.com/ae/products/drive360/compliance-management/). This is the only global category that takes per-courier documents seriously, and it is vehicle-centric, Gulf-priced and has no payroll [I].

**What this means for pricing.** Global per-driver pricing is unusable here: 300 couriers on Detrack is $8,700 a month, on Track-POD $14,700, on Onfleet an enterprise quote above $3,099 [V, arithmetic from published rates]. Egyptian products charge per company or per shipment instead: $100-250 (Shipping Eyes), $140-460 (Traseallo), 499 SAR for 10 drivers (Dou) [V]. The local norm for a 300-courier operation is therefore low four figures of Egyptian pounds per month, not per courier [I].

---

## The gap, stated for his first customer

First customer: 300 couriers on Amazon Now, four branches, two accounting systems, Excel and WhatsApp. Check each column of Map A against that shape.

**Weekly payroll closing.** No Egyptian product advertises a weekly run. Shipping Eyes and Mirsal close per shipment and per month; Mawared HR and ZenHR run monthly payroll cycles; Dou locks months [V on each]. But Egyptian couriers are paid weekly: only 17% of surveyed couriers get a weekly salary and 77% are paid per order [V, ARIJ]. So the close the customer actually performs every week has no product behind it. This is the strongest single wedge, and it is the thing Dou proves people pay for.

**Per-courier documents.** Only Smart Return mentions vehicle documents, and only inside a parcel system [V]. Nobody connects a missing criminal record, an expired motorbike licence or a signed promissory note to whether a courier can be activated or paid this week. The promissory note is not a detail: agencies require notes of EGP 10,000-50,000 and deduct uniforms, boots and helmets from wages [V, ARIJ]. Those deductions are exactly what a payroll close has to record.

**Deductions and incentives.** Present as shipment commissions (Shipping Eyes, Smart Return) or as HR penalties (Mawared HR). Nobody holds a courier's incentive scheme per project, per week, against the platform's own targets, and then produces one number the courier can dispute or accept.

**Assignment across projects and branches.** The Egyptian systems assign a courier to shipments and branches. Dou is the only product I found that assigns the same rider across branches and cities with a separate settlement per contract [V]. For a Talabat agent that also supplies Amazon Now and noon, that is the daily question, and in Egypt it is answered in a spreadsheet.

**Two accounting systems.** Here the local products are actively wrong for him: Shipping Eyes, Mirsal and FlowShip *are* the accounting system, double-entry ledger included [V]. A company that already runs two accounting systems does not want a third ledger; it wants a payroll file that posts into the two it has [I].

**Cash on delivery.** Shipping Eyes, Mirsal and Traseallo lead with COD custody [V]. Amazon Now couriers do not collect cash. Leading with COD would sell the customer a problem he does not have.

---

## How big the segment is

Verified anchors: Talabat Egypt had about 25,000 registered couriers across 25 cities by late 2024 [V, ARIJ quoting the CEO], 28,000+ delivery drivers in April 2025 [V, Talabat–Tafweela release], and around 30,000 delivery personnel in November 2024 [V, Talabat GM]. That same release says Tafweela coordinated with "the largest 50 authorized agents of Talabat" [V] — a countable layer of about 50 agent companies for one platform. Mrsool Egypt claims around 100,000 couriers and 28% market share [V, ARIJ quoting its GM; company claim, treat as inflated]. Amazon Now launched in July 2026 in Cairo, Giza, Alexandria and the North Coast with 25 small distribution centres and a 20-minute target [V, Al Mal]. Amazon's Egyptian DSP programme expects each partner to hire and manage 30-100 staff at a single station [V, logistics.amazon.eg FAQ], and Amazon began recruiting motorbike delivery companies into its Egyptian network in September 2025 [V, Amazon Sr. BDM on LinkedIn]. Breadfast's workforce is 8,430 today, heading to about 16,000, with delivery associates and pickers making up almost half [V, IFC ESRS]. Top Delivery alone manages 5,000+ riders, 3,000 active, 40,000+ daily orders, and is Amazon Now's self-declared #1 partner with 400+ riders [V]. Egypt Post's public list of licensed parcel-shipping companies runs past 60 entries with licence numbers up to 93 [V, egyptpost.gov.eg]. Total delivery workers: trade unionists say no more than 900,000, the Ministry of Labour says "millions", and there is no official count [V, ARIJ].

Derived, and labelled as estimate [I]: the buyer is not the 900,000 couriers, it is the company layer. Talabat's ~50 agents, Amazon Now's 25 distribution points at one to two fleets each, noon minutes, Breadfast and Mrsool outsourced fleets, the e-commerce couriers (Bosta, Mylerz, ShipBlu, Rabbit, Jumia, Aramex, Egypt Post), and 60-90 licensed parcel companies give a defensible **150-250 companies running 25 or more couriers**, and 600-1,000 if you count shops with 5-24. At an average of 80-150 couriers per organized fleet that is 12,000-45,000 couriers inside companies rather than directly on platforms. Priced at EGP 10-20 per courier per month that is a total market of roughly EGP 0.5-2.7M a month; priced per branch or per company at EGP 5,000-15,000 it is EGP 1-3M a month. Either way Egypt alone is a business that works at 30-60 customers and does not become large. The growth market is the same product in Saudi, where Dou already sells it.

---

## Do the platforms already give their vendors this tooling

Partly, and only on the delivery side. Talabat's rider app lets riders book shifts themselves and shows "transparent earnings and payments" plus incentives [V, App Store and Google Play listings] — so for riders on Talabat's platform, the shift and the earning number already live in Talabat's app. Amazon gives DSPs its own delivery app, routing, mapping and safety technology [V, aboutamazon.com on the DSP programme], and Amazon Now runs its own 25 micro-fulfilment points [V]. What none of them gives a vendor: the vendor's own employment layer — who is activated, whose papers expired, what the vendor owes the courier after advances, penalties and its own top-up above platform pay, and how that cost splits across the two or three platforms the same rider serves [I]. Breadfast's own disclosure shows the seam: delivery associates are "independent service providers" paid "through the Company's payroll system based on hours worked", with performance incentives, and they are "responsible for the validity of their licenses" [V, IFC ESRS]. The platform supplies the order and the rider app; the company supplies the payroll and the document risk. That is the gap, and it is not shrinking.

---

## What companies and couriers say in public

Rider side, and it is the raw material of the payroll problem. ARIJ's survey of 130 couriers: 80% have no employment contract, 77% are paid per order, 17% weekly, 6% monthly, 97% not registered with social insurance, 63% injured on the job, 2% compensated [V](https://en.arij.net/investigation/slave-labor-contracts-delivery-workers-rights-in-egypt-are-being-crushed-beneath-the-profit-driven-wheels-of-delivery-companies/). Intermediary agencies register couriers on their apps for a cut, require promissory notes of EGP 10,000-50,000, and deduct uniform, boots and helmet from wages [V, same]. One rider describes EGP 28 per delivery; a Talabat courier describes five years of monthly health-insurance deductions and then a refusal to cover his accident [V, same]. Talabat's April 2022 strike over wages ended with temporary weekly bonuses of EGP 250/400/600 by hours worked [V, same]. Talabat's own public response to complaints about excessive deductions and missing health insurance is on record from 2022 [V](https://techrevieweg.com/talbat/). Reddit threads on Talabat rider pay and heat conditions run to hundreds of comments [V](https://www.reddit.com/r/Egypt/comments/1lyzvfb/), [V](https://www.reddit.com/r/Egypt/comments/1egprnh/how_much_does_talabat_pay_its_drivers/).

Operator side, where the evidence is thinner but consistent. A Cairo job ad for a courier supervisor asks for "خبرة فالوورد والاكسل والسيطرة علي المناديب" — Word, Excel, and control of the couriers [V](https://wazaf.net/app/GK7xQn). A free Egyptian Excel template computes courier dues as per-order pay + kilometre allowance + target + bonus, minus documented penalties and advances, for 30 couriers at a time, and its own instructions warn that manual monthly calculation causes errors and complaints and tell the user to "copy the numbers from the tracking system" [V](https://www.aam-web.com/post/1078/). That template is the product eCourier is replacing, and it is being distributed as a helpful freebie in October 2026 [V]. Vendors describe the same scene in their marketing: Mawared HR's "rider shifts go out as a photo of a spreadsheet every Thursday" [V], Dou's "the driver has one number and the accountant has another, so you get complaints and a late close" [V], Shipping Eyes' "know where each shipment's money is before you ask the courier" [V]. Treat vendor lines as marketing, but three vendors independently choosing the same pain is itself evidence.

---

## The three findings that most change the plan

**1. Build the weekly close first, and sell to the agent layer, not to "delivery companies".** The buyer is countable and already identified: about 50 Talabat agents, 25 Amazon Now distribution points with one or two fleets each, and companies like Top Delivery at 3,000-5,000 riders [V]. Their weekly obligation is paying people, and no Egyptian product does a weekly courier close while 77% of couriers are paid per order [V]. Dispatch, routing and live tracking are the crowded, cheap part of the market; Ahmed's first customer already gets dispatch from Amazon. *What would overturn this:* evidence that agents' weekly pay run is already handled inside an ERP or a Mawared HR deployment at scale, or that platforms pay agents monthly in arrears so the weekly cycle is internal bookkeeping only.

**2. Price per company or per branch, and do not copy global per-driver pricing.** Local products sell at $100-460 a month flat or per shipment, with unlimited users and unlimited drivers [V]. Per-driver pricing from Detrack, Track-POD or Onfleet would cost a 300-courier customer $8,700-14,700 a month and would never be signed [V, arithmetic]. The product also has to post into the customer's existing accounting systems rather than replace them, because the local competitors' double-entry ledger is a reason to reject them, not a feature [I]. *What would overturn this:* a signed Egyptian customer accepting per-courier pricing above roughly EGP 20 per courier per month, or a competitor bundling the ledger and winning on it.

**3. Egypt is the pilot; Saudi is the volume market, and Dou is the proof and the benchmark.** Dou sells the identical product — attendance, shifts, salary, bonus, advances, deductions, driver app, closed months, riders split across branches — at 499 SAR/month for 10 drivers, and says its customers serve HungerStation, Ninja, ToYou, Amazon and noon [V]. That is both validation that fleets pay for this and a map of where the same agent model is larger. Egypt's organized fleet layer is roughly 150-250 accounts, which caps the business well below what a Saudi expansion would open [I]. *What would overturn this:* finding an Egyptian vendor already past 100 fleet-partner accounts, or Saudi localization (ZATCA invoicing, iqama and wage-protection rules, an Arabic-native sales motion) proving more expensive to enter than the Egyptian market is to win.

---

## Source list

Egypt Post licensed parcel companies: https://egyptpost.gov.eg/ar-eg/home/information-services/شركات-نقل-وشحن-الطرود/
ARIJ investigation (EN): https://en.arij.net/investigation/slave-labor-contracts-delivery-workers-rights-in-egypt-are-being-crushed-beneath-the-profit-driven-wheels-of-delivery-companies/
ARIJ investigation (AR): https://arij.net/investigations/delivery-workers-rights-egypt/
Talabat–Tafweela release (28,000 drivers, 50 agents): https://www.zawya.com/ar/بيانا-صحفية/اخبار-الشركات/طلبات-مصر-توقع-شراكة-استراتيجية-مع-تفويلة-لدعم-التحول-الرقمي-في-خدمات-التوصيل-1191707
Talabat GM on 30,000 delivery personnel: https://csregypt.com/en/talabat-manager-company-seeks-improving-conditions-of-its-delivery-staff-under-csr/
Talabat response on deductions: https://techrevieweg.com/talbat/
Talabat rider app: https://apps.apple.com/eg/app/talabat-rider/id1610333074 , https://play.google.com/store/apps/details?id=com.logistics.rider.talabat
Amazon Now Egypt (25 distribution centres): https://almalnews.com/2123478/
Amazon DSP programme Egypt FAQ: https://logistics.amazon.eg/marketing/faq
Amazon opening bike fleets in Egypt: https://www.linkedin.com/posts/sherine-alaa-morsy-9086b382_for-the-first-time-amazon-is-opening-activity-7374062717537681409-qJ6H
Amazon DSP technology: https://www.aboutamazon.com/news/transportation/amazon-dsp-program-investment-2026
Breadfast IFC disclosure: https://disclosures.ifc.org/project-detail/ESRS/52184/breadfast-inc
Top Delivery: https://topdeliveryeg.com/en/ , https://topdeliveryeg.com/en/partners/
Speedo (delivery staffing, Egypt): https://speedo.com.eg/about
Mrsool Egypt growth: https://www.zawya.com/en/press-release/companies-news/mrsool-achieves-30-growth-in-couriers-number-hlpuco2g
Egypt CEP market size: https://www.mordorintelligence.com/industry-reports/egypt-courier-express-and-parcel-cep-market
Ken Research Egypt last mile: https://www.kenresearch.com/egypt-digital-logistics-and-last-mile-delivery-market
Courier supervisor job ad (Excel): https://wazaf.net/app/GK7xQn
Courier dues Excel template: https://www.aam-web.com/post/1078/
Reddit rider pay: https://www.reddit.com/r/Egypt/comments/1egprnh/how_much_does_talabat_pay_its_drivers/ , https://www.reddit.com/r/Egypt/comments/1lyzvfb/
