# ADR-001: Merchant of record and funds flow remain pending counsel

- Status: Proposed / blocking for live pilot
- Date: 2026-10-17
- Owners: Product, legal, finance, engineering
- Decision scope: contracting seller, checkout disclosures, tax, payment flow, payouts, refunds, chargebacks, and accounting

## Context

NearGift connects a sender, local merchant, and courier; presents a combined checkout; proposes a USD 9 curation fee, USD 12 delivery fee, and 12% merchant commission with the first three merchant orders waived; and intends to authorize before fulfillment, record `PICKUP_VERIFIED` while custody stays with the merchant, capture, and only after capture success transfer custody to `PICKED_UP`. These product facts do not themselves determine which party is the merchant of record (MoR), marketplace facilitator, payment facilitator, agent, reseller, or contracting seller. Labels in code or UI cannot decide the legal and tax result.

The decision affects seller identification, receipts and card descriptors, sales-tax registration/collection/remittance, refund and cancellation obligations, merchant underwriting/KYC, restricted products, disputes/chargebacks, payout timing and reserves, unclaimed property, insurance, terms/privacy notices, and the feasibility of separate merchant/courier/platform ledger balances.

## Decision

Do not select a production MoR model yet. Build the reviewed demo behind a fake payment/ledger adapter and use neutral terms (`merchant`, `platform fee`, `delivery fee`, `authorization`, `capture`) without representing live settlement. Treat the live-pilot gate as closed until qualified counsel and tax/accounting advisors approve a documented model for the selected jurisdictions and payment provider confirms it can support that model.

The domain model will keep money roles configurable and explicit:

- immutable price and fee snapshots;
- separate platform, merchant, courier, tax, refund, processor-clearing, promo-waiver, and loss accounts;
- authorization, durable release/capture/refund-pending order states, and provider commands through a port;
- contractual/legal role fields that are not inferred from transaction flow;
- receipt/disclosure templates selected by an approved policy version;
- reconciliation and audit links between provider objects and balanced ledger entries.

This preserves options without pretending the design is legally neutral.

## Options to evaluate

### A. Local merchant is seller/MoR; NearGift acts as marketplace/agent

Potential advantages: aligns seller with the goods and merchant product responsibility. Risks/questions: marketplace-facilitator tax may still attach to NearGift; one checkout may include platform and courier services; processor connected-account/KYC requirements; refunds/chargebacks and customer support allocation; clear agency authority and disclosures.

### B. NearGift is seller/MoR/reseller

Potential advantages: one sender-facing seller and centralized service recovery. Risks/questions: product and tax nexus exposure, merchant purchase/resale treatment, licensing/restricted goods, inventory/title/risk of loss, chargebacks, working capital, consumer obligations, and insurance.

### C. Split/parallel charges or disclosed multi-seller arrangement

Potential advantages: more explicit economic roles. Risks/questions: fragmented checkout/receipt and refund UX, partial authorization/capture failures, tax complexity, card-network/provider constraints, and increased reconciliation burden.

No option is preferred until evidence is gathered.

## Required counsel/provider questions

1. Who is the contracting seller of goods and of each service in every pilot jurisdiction?
2. When do title and risk of loss transfer among merchant, courier, platform, sender, and recipient?
3. Does marketplace-facilitator law apply, and who calculates, collects, files, and remits each tax/fee?
4. Can the intended processor account type lawfully perform the proposed authorization, pickup capture, split allocation, waiver, refund, reserve, and payout sequence?
5. Are NearGift’s services money transmission/payment facilitation, and what KYC/AML/underwriting obligations apply?
6. What disclosures, cancellation rights, receipt fields, refund timing, gift-recipient protections, and card descriptor are required?
7. How are chargebacks, fraud loss, negative balances, merchant insolvency, tips, coupons, tax reversals, and partial refunds allocated?
8. What merchant/courier contracts, insurance, indemnities, worker classification, and prohibited-product controls are required?
9. What accounting revenue presentation (gross/net), commission-waiver treatment, and unclaimed-property rules apply?
10. Do food, allergen, hospital, privacy, messaging/10DLC, accessibility, or local delivery rules narrow the pilot?

## Evidence package before decision

- Pilot jurisdictions and precise goods/services list.
- User journey, funds-flow diagram, authorization/capture/refund timing, payout schedule, and failure/recovery paths.
- Proposed merchant/courier agreements and sender terms/disclosures.
- Payment-provider written confirmation and sandbox proof; before the ADR decision, sandbox work is feasibility-only and creates no basis to enable live money, messaging, or courier dispatch.
- Tax nexus/facilitator memo and accounting treatment memo.
- Refund matrix, privacy/threat model, fraud/chargeback policy, insurance certificates, and incident process.
- Unit economics including processor fees, taxes, refunds, courier overage, support burden, waiver expense, and loss reserves.

## Engineering constraints until resolved

- No live payment credentials or real charge endpoints in demo/preview. Before this ADR is resolved, staging may use only a payment-provider sandbox to prove setup, authorize-at-selection, release, pickup-capture, refund, event and reconciliation feasibility.
- No copy claiming NearGift, a merchant, or a provider is the legal seller unless approved.
- No production migrations or analytics that collapse separate economic roles.
- No assumption that “capture at pickup” is valid; keep timing policy-controlled and provider-tested.
- No merchant payout promise in UI beyond clearly labeled simulation.
- No real SMS/email to recipients and no real courier request/dispatch before this ADR and the corresponding messaging/courier gates are resolved; those adapters remain fake even when payment-sandbox feasibility is tested.
- Live feature flags and a live deployment project do not exist; the stable Vercel Production target runs `APP_MODE=demo` and fails closed.

## Decision gate and owners

Legal owns the role/contract/disclosure opinion; tax advisor owns registration and remittance position; finance owns accounting and reconciliation; risk owns fraud/chargeback/reserve policy; engineering validates provider feasibility and encodes the approved version; product owns comprehensible checkout and recovery UX. Approval must record jurisdictions, providers, effective date, policy version, and re-review triggers.

Revisit when geography, goods category, provider, checkout structure, capture timing, delivery/custody terms, fee model, or applicable law changes.

## Consequences

Positive: the demo can validate workflow and trust without unsafe legal assumptions; immutable pricing and ledger separation reduce future migration cost. Negative: live money, final receipts/terms, and production payout implementation remain blocked; provider selection may force workflow changes. This is intentional.
