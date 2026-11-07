# Creative Brief: Design a Professional SaaS-Grade Landing Page for a Courier Recruitment Platform

> This is an open creative brief, not a spec with prescribed visuals. You have full creative freedom over colors, layout, typography, components, sections, imagery, and animation style. Use your own design judgment to produce something that feels like a modern, premium SaaS product — not a generic template. The only hard constraints are the business facts and functional requirements below; everything about *how it looks* is yours to invent.

## What this page is for

This is the public landing page of a delivery company ("DSP" — delivery service partner) that recruits and onboards delivery couriers (motorcycle/scooter/bicycle riders) in Egypt. A prospective courier lands here from an ad or a shared link, and the page's single goal is to convert them into a submitted application. This is a recruitment/signup landing page, similar in purpose to Uber's or DoorDash's driver signup pages — not a general corporate website, not an e-commerce page, and not a dashboard.

## Who is landing here

Egyptian men and women (mostly young adults, 18–35) looking for flexible delivery work, often alongside another job or as their primary income. Many are comparing this opportunity against other delivery companies or gig platforms. They care most about: how much they can actually earn, how fast/easy the application is, and whether the company is trustworthy and legitimate (not a scam). Mobile-first — assume the vast majority browse on a phone.

## The business and its real differentiators (make these land, don't bury them)

1. **Radically transparent weekly payroll.** Unlike competitors who just promise "good income," this company's courier portal shows a full day-by-day breakdown of every week worked: number of orders per day, the earned amount per day, plus a clear separation between tips, the client's bonus (e.g. a retail partner's commitment bonus), and the company's own bonus. Couriers see exactly how every piaster was earned — not just a lump weekly number.
2. **A real installable web app (PWA) for couriers.** Couriers get their own portal — installable on their phone like a native app — where they track their weekly settlements, see payment status (pending/paid), and manage optional subscription services (things like equipment rental or insurance add-ons) themselves, anytime.
3. **Flexible scheduling and a dedicated point of contact** — a real human supervisor assigned to each courier, not just an app with no support.
4. **Multiple active service zones** with local relevance — the company operates in several areas, so it can speak to "a zone near you," not a single-city operation.

Make the page's content and structure foreground point 1 and 2 specifically — these are the real competitive edge and are usually invisible on competitor pages. Don't settle for generic gig-economy copy ("flexible hours," "be your own boss") as the main pitch; those are table stakes, not differentiators.

## Functional requirements (must exist; placement is your call)

- A hero area that states the core value proposition and has one unmistakable primary call-to-action leading to the application form. Avoid multiple competing navigation choices that pull attention away from applying — recruitment landing pages convert best with minimal navigation and a single focused path to the application.
- A concrete, visual representation of how pay actually breaks down — e.g. an example week's worth of earnings, shown with real-feeling numbers (currency: Egyptian Pound, "ج.م" or "EGP"), including the day-by-day order/earnings view described above. This should feel like a real product screenshot or data visualization, not an abstract promise.
- An interactive or at least dynamic way for a visitor to estimate their own potential earnings (inputs like days per week, orders per shift, etc., producing a computed result) — this existed on the current page as a slider-based calculator and should be preserved in some form, though you may reimagine its presentation entirely.
- A section or visual device showcasing the courier mobile portal/PWA (can be a phone mockup, an animated preview, an illustration — your choice).
- Real-feeling social proof: short courier testimonials/quotes (names can be first-name + initial for privacy, e.g. "Mahmoud S."), ideally with some visual distinction (avatar, rating, role/zone). Do not use a small, easily-dismissed headcount stat (e.g. "5 active couriers") as a trust signal — small absolute numbers undermine credibility; use a different kind of proof instead if real scale isn't large yet.
- A clear "how it works" / onboarding steps section reflecting the actual flow: provide national ID (used only for identity/legal eligibility verification — state this trust reassurance directly next to wherever the national ID is collected, not only buried in an FAQ), upload ID document photos, driving license and criminal record clearance (required after activation, not at application time), then receive portal access.
- A short application form (name, mobile number, national ID — 3 fields) with the trust microcopy from above placed directly at the national ID field.
- An FAQ section for remaining objections (e.g. payment timing, vehicle requirements).
- A footer with minimal, non-distracting secondary links (e.g. "track my application," "courier login") — these should not compete with the primary application CTA anywhere above the fold.

## Design quality bar

Build this as if it will ship as a real production page for a funded, modern SaaS company — not a prototype or a quick AI-generated template look. Specifically:
- Rich, considered visual hierarchy and spacing — not a flat stack of equally-weighted sections.
- Real motion: scroll-triggered reveals, hover/interaction micro-states, smooth transitions between states (e.g. the earnings calculator updating), and at least one moment of delight (an animated stat count-up, a subtle parallax/float effect, an animated illustration — your call).
- Original visual language: illustrations, iconography, or data-visualization elements that feel custom-made for this product, not generic stock-template icons.
- A color system, typography, and component style that you design and justify yourself — build something with a distinct, premium personality, not a default framework look.
- Fully responsive and mobile-first, since most traffic is on phones.
- Right-to-left (RTL) layout: all content is in Arabic (Egyptian dialect, natural and conversational — not formal/stiff MSA), and the entire layout, including icons and directional motion, must be built RTL-native, not an LTR layout with text swapped in.

## What you have creative ownership over (no constraints from me)

Color palette, typography, section order and structure, component design, imagery/illustration style, animation choices, copywriting tone and exact wording (within the Egyptian Arabic + RTL requirement), layout grid, and any additional sections or content you believe strengthen the page's conversion goal. Surprise me.

## Deliverable

A single, self-contained, polished HTML/CSS/JS page (or a small set of files) I can open and review directly, demonstrating the full design, content, and interactions described above.
