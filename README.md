# NearGift

NearGift is a reviewed demo of a same-day local gift curation marketplace for remote and time-poor senders. A sender shares recipient traits, occasion, budget, delivery location, and latest time; eligible local shops return up to three ready-to-pack proposals with a photo, exact price, rationale, and ETA. The selected shop confirms and packs the gift, the sender approves the packed photo, and a courier completes delivery.

> **Demo only:** this repository must not move money, send live messages, dispatch real couriers, or accept real recipient data. The stable URL may use Vercel’s Production hosting target only with `APP_MODE=demo`; no separate live project exists. Live operation is blocked on legal, tax, payment, messaging/10DLC, courier, fraud, insurance, safety, privacy, accessibility, and operations gates.

## Product constants

- Initial occasions: birthday, thank-you, and get-well.
- Sender curation fee: USD 9.
- Flat demo delivery fee: USD 12.
- Merchant commission: 12%; first three completed merchant orders waived.
- Supply model: versioned ready templates, daily stock checks, business calendars, reservations, immutable quotes.
- Trust checkpoint: sender review of the exact packed gift photo.
- Proposed money sequence: payment-method readiness → selection creates `PENDING_AUTHORIZATION` → authorize → merchant confirmation/packing → courier `PICKUP_VERIFIED` while merchant retains custody → `CAPTURE_PENDING` → capture success → `PICKED_UP`. Pre-capture exits use durable release/no charge; post-capture refunds are money outcomes while delivery/return continues.
- Recipient block or refusal: the same delay and neutral sender message; pre-capture authorization release/no charge or post-capture full refund. A block is recipient-owned and excluded from sender export/correction/deletion.

## Documentation

- [Product plan](docs/product-plan.md) — product thesis, scope, roadmap, backlog, review decisions and open questions.
- [Architecture](docs/architecture.md) — components, transaction/outbox/inbox design, workspace isolation and verification strategy.
- [Domain and state model](docs/domain-and-state-model.md) — entities, lifecycle diagrams, invariants, ledger and calendar rules.
- [Refund and recovery matrix](docs/refund-and-recovery-matrix.md) — stage-specific cancellation, failure, safety and refund outcomes.
- [Security, privacy and retention](docs/security-privacy-retention.md) — threat model, data handling, consent, retention and incident priorities.
- [Operations runbook](docs/operations-runbook.md) — queues, exceptions, incident handling, health checks and recovery.
- [Demo guide](docs/demo-guide.md) — all 26 deterministic acceptance scenarios and pass criteria.
- [Pilot gates and metrics](docs/pilot-gates-and-metrics.md) — demo release gate, live blockers, supply cohort, success and stop rules.
- [Deployment guide](docs/deployment-guide.md) — private GitHub/Vercel deployment model, CI, configuration, preview and rollback controls.
- [ADR-001: Merchant of record](docs/adr/001-merchant-of-record.md) — keeps funds-flow/legal role pending qualified counsel and blocks live money.

## Reviewed design principles

The four planning reviews progressively narrowed the initial wedge and added operational truth: ready templates and packed-photo trust; five anchor merchants plus ten curated prospects and daily stock checks; immutable template/quote versions, reservations, calendars, ledger, transactional compare-and-swap state changes and outbox/inbox; and neutral recipient outcomes, encoded refund rules, side-effect-free queries, isolated demo workspaces/fake clocks, and explicit live-pilot gates.

Start with the [product plan](docs/product-plan.md), then use the [demo guide](docs/demo-guide.md) as the executable definition of done. The architecture deliberately optimizes correctness, privacy, and recoverability before scale.
