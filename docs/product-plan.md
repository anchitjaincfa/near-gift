# NearGift product plan

Status: reviewed build plan for a non-production demo. No live payments, messages, couriers, or merchant commitments.

## Product thesis

NearGift helps a remote or time-poor sender arrange a thoughtful local gift for same-day delivery without guessing what is actually available. The sender supplies recipient traits, occasion (`birthday`, `thank-you`, or `get-well`), budget, delivery address, and latest acceptable delivery time. NearGift asks eligible local shops; up to three respond from versioned, ready-to-pack templates with a current photo, exact price, rationale, and ETA. The sender chooses one, the merchant confirms and packs it, the sender approves the packed photo, and a courier completes delivery.

The initial wedge is deliberately narrow: remote/busy senders, a small service area, the three occasions above, ready templates rather than arbitrary custom sourcing, and assisted operations when automation cannot safely recover.

## Promise and non-goals

The promise is: “three credible local choices quickly, with the exact packed gift visible before it leaves.” Same-day is conditional on service area, merchant calendar, stock, cutoff, and courier feasibility; it is never represented as unconditional.

V1 does not include nationwide coverage, open-ended chat-based concierge sourcing, merchant catalog scraping, recipient profiles, subscriptions, live bidding, multi-drop routing, scheduled recurring gifting, alcohol, controlled goods, perishable food without an approved safety policy, medical advice, hospital-room access guarantees, or autonomous refunds outside encoded policy.

## Users and jobs

- Sender: describe the moment once, compare concrete choices, pay predictably, see progress, and recover fairly.
- Merchant staff: answer an actionable ask from a reusable template, reserve stock, pack to an accepted promise, and get a clean payout record.
- Operator/concierge: resolve no-match, lateness, substitution, moderation, address, courier, and payment exceptions with an audit trail.
- Courier: receive only the minimum pickup/drop-off data needed and record custody and delivery evidence.
- Recipient: receive a safe, respectful gift with privacy controls, refusal rights, and no pressure to disclose personal information.

## Commercial model

- Sender curation fee: USD 9 per completed order, displayed before selection/authorization.
- Delivery: USD 12 flat in the demo/service-zone model; pilot economics must validate this price.
- Merchant commission: 12% of merchandise subtotal; first three completed merchant orders are commission-waived.
- Taxes, processor fees, tips, refunds, chargebacks, courier overages, and merchant payouts are separate ledger lines.
- Demo mode uses a deterministic fake ledger. It does not move money or imply settlement.

## End-to-end journey

1. Sender starts an order in a demo workspace and gives occasion, recipient traits, budget, address, latest time, note, and consent.
2. Policy checks validate service area, cutoff, risky content/items, address completeness, hospital constraints, and fraud signals.
3. Eligibility selects a small merchant set using business calendars, stock-check freshness, distance, capability, and workload.
4. `MerchantAsk`s go to eligible shops. A shop answers from a `TemplateVersion`, creating an immutable `PriceQuote`, rationale, ETA, and expiring stock reservation.
5. The sender sees at most three comparable proposals. Declines, expiry, stock races, and auto-substitution rules are explicit.
6. Selection prompts merchant confirmation. The fake payment flow models setup/payment-method readiness, authorization, later capture, failure, release, and refund.
7. The merchant packs the selected version and uploads a packed photo. Material substitutions require explicit re-approval.
8. Sender approves, or the configured timer auto-approves only when policy permits. Approval and merchant actions use compare-and-swap state transitions.
9. Courier pickup transfers custody; successful pickup triggers capture in the proposed sequence. Delivery records evidence without exposing it broadly.
10. Recovery handles late, damaged, refused, blocked, wrong-address, no-remedy, and payment/webhook anomalies. The ledger stays balanced and auditable.
11. Retention keeps occasion type for sender convenience only with consent; recipient traits, address, notes, photos, and courier evidence expire on stricter schedules.

## Functional scope

### Sender experience

- Guided request form, clear availability disclaimer, address validation, service-zone and latest-time checks.
- Proposal comparison showing merchant, versioned photo, included items, rationale, merchandise price, USD 9 curation, USD 12 delivery, tax placeholder, total, reservation expiry, and ETA.
- Accessible status timeline, packed-photo review, approve/request-remedy controls, cancellation explanation, masked support view, and receipts.
- Optional sender-account occasion retention; no recipient profile by default.

### Merchant experience

- Onboarding, service radius, business calendar, cutoff, capacity/pause controls, staff RBAC, safe-item attestations, and daily stock check.
- Ready-template authoring/versioning, exact component list, allergen/food flag, price, lead time, inventory, photo, substitution rules, and moderation state.
- Ask inbox, accept/decline, quote preview, stock reservation, confirm, ready-by clock, packed-photo upload, and handoff confirmation.
- Waiver counter and projected settlement view backed by ledger entries.

### Operations console

- Workspace-scoped search; queues for no-match, expiring reservation, late confirm, packed-photo exception, missed ready-by, courier late, webhook anomaly, refund/recovery, fraud, moderation, privacy, and recipient refusal/block.
- Policy-driven action menu, required reason codes, dual control for sensitive overrides, immutable audit records, and role-scoped PII reveal.
- Business-calendar editor, fake clock, event replay, scenario reset, provider simulators, and analytics with no raw recipient traits or address.

### Platform capabilities

- AuthN, RBAC/ABAC, workspace isolation, idempotency keys, optimistic concurrency/CAS, transactional outbox, append-only inbound events, webhook signature/replay model, rate limits, audit logs, consent records, retention jobs, and seeded scenario fixtures.
- Query/read paths are side-effect free. Commands own transitions and emit events transactionally.
- Deterministic fake providers model payments, SMS/email, merchants, and couriers.

## Quality attributes

- Correctness: every state change validates prior state, version, actor, workspace, policy, and idempotency key.
- Privacy: data minimization, purpose limitation, masked displays, short retention, recipient block/refusal handling, export/delete workflow.
- Reliability: outbox delivery, retry with jitter, dead-letter queue, reconciliation, monotonic clocks for durations, and explicit recovery states.
- Security: deny-by-default RBAC, tenant keys in every lookup, secrets outside source, dependency scanning, signed inbound events, and immutable audit trail.
- Accessibility: WCAG 2.2 AA target, keyboard operation, semantic status changes, alt text, contrast, and no color-only urgency.
- Observability: trace/order correlation IDs, structured events, SLO dashboards, privacy-filtered logs, and scenario-specific assertions.

## Delivery phases

### Phase 0 — specification and harness

Freeze state machines, refund table, event schemas, fake clock/provider contracts, workspace boundaries, threat model, and the 26 acceptance scenarios. Establish lint/type/test/security/preview gates.

### Phase 1 — request to proposal

Build sender request, business calendars, service/cutoff policy, template/version workflow, daily stock freshness, merchant selection, asks, quotes/reservations, three-proposal comparison, no-match and house-pick recovery.

### Phase 2 — fulfillment loop

Build selection, merchant confirmation, fake authorize/capture/release/refund ledger, pack flow, packed photo, approval/auto-approval, courier assignment/pickup/delivery, notifications, timeline, and operator queues.

### Phase 3 — resilience and privacy

Exercise races, duplicate actions, webhook disorder, fraud, moderation, block/refusal, address errors, damage, lateness, pause/stale stock, retention, export/delete, RBAC, cross-workspace probes, and reconciliation.

### Phase 4 — reviewed demo

Seed isolated workspaces, run all scenarios at deterministic timestamps including Friday/cutoff/DST, publish preview, conduct security and accessibility passes, and capture a demo evidence report. Demo release may proceed when all scenario assertions pass.

### Phase 5 — pilot preparation (not automatically authorized)

Only after legal/tax counsel resolves merchant-of-record and marketplace obligations, and after 10DLC/messaging, courier contracts/SLA, insurance, fraud operations, food/hospital safety, privacy notices, refunds, and incident processes are approved. Replace fake providers behind stable interfaces and complete sandbox certification before any live charge or message.

## Four-review decision record

1. Review 1 narrowed the wedge to remote/busy senders, constrained supply to ready templates, made the packed photo a trust checkpoint, chose setup/readiness → authorization → capture, and retained only sender occasion data with consent.
2. Review 2 reduced supply launch to five anchor merchants plus ten curated prospects, required a daily stock check, made recipient/fraud/food/hospital safety first-class, and established fill rate, on-time rate, concierge burden, and contribution margin as gates.
3. Review 3 introduced immutable `TemplateVersion` and `PriceQuote`, `MerchantAsk`, stock reservations, business calendars, a ledger and recovery model, inbound event/consent records, transactional CAS transitions and outbox, privacy/RBAC tests, and explicit scope cuts.
4. Review 4 required neutral full-refund outcomes for recipient block/refusal, encoded preparation/refund rules, prohibited query-side writes, isolated demo workspaces/fake clocks, approved BUILD for demo, and gated any live pilot on counsel, tax, 10DLC, couriers, fraud, and insurance.

## Prioritized backlog

P0: workspace isolation; identities/RBAC; request validation; service/cutoff calendar; template versions; asks/quotes/reservations; proposal comparison; transaction-safe state machines; fake ledger; packed-photo approval; courier states; refund policy; outbox/inbox idempotency; audit; 26 scenarios; privacy deletion; operator recovery.

P1: merchant onboarding/capacity, moderation, fraud rules, dashboards, accessibility, notification preferences, recipient block/refusal, support exports, performance budgets, reconciliation and runbooks.

P2 after measured demand: richer preferences, scheduled delivery, merchant analytics, courier optimization, additional occasions and zones. Explicitly defer personalization derived from recipient data.

## Open decisions

- Merchant-of-record and sales-tax roles (ADR-001; counsel required).
- Exact authorization/capture timing and card-network constraints with the selected processor.
- Courier custody, insurance, proof-of-delivery, and prohibited-item terms.
- Local rules for food, allergens, hospital delivery, consumer notices, refunds, messaging, and data residency.
- Pilot geography, merchant contracts, hours, order caps, and support coverage.
