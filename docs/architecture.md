# Architecture and system design

## Context

NearGift is a multi-sided workflow: sender, merchant, operator, courier, and recipient events converge on one order. The highest risks are not page rendering; they are races, stale promises, privacy leakage, ambiguous money movement, and recovery after external events arrive late or twice. The architecture therefore centers on explicit commands, immutable commercial facts, transactional transitions, and deterministic adapters.

## Logical components

- Web application: sender, merchant, operator, and demo views; server-rendered where practical; no secrets or privileged decisions in the browser.
- API/application service: authenticates, authorizes, validates commands, evaluates policy, executes state transitions, and returns projections.
- Workflow/domain modules: requests/proposals, merchant supply, fulfillment, payments/ledger, courier, recovery, safety/moderation, privacy/consent.
- Relational database: source of truth for entities, versions, transitions, idempotency, audit, ledger, outbox, and inbox.
- Object store: private template and packed photos; short-lived signed URLs; malware/type/size validation; retention tags.
- Worker: outbox publication, notification and provider delivery, timers, expiry, reconciliation, retention, analytics projection.
- Provider ports: payment, messaging, maps/address, courier, object scanning. Demo adapters are deterministic and have no live credentials.
- Observability: structured logs, traces, privacy-safe metrics, alert routing, and audit export.

## Request path

```text
Browser -> authenticated API -> authorization + policy -> domain command
        -> DB transaction (state/version + audit + ledger? + outbox)
        -> response projection
Worker  -> claims outbox -> fake or payment-sandbox adapter -> records delivery attempt
Inbound -> authenticate/signature -> append inbox event -> dedupe/order policy
        -> domain command -> DB transaction -> projection
```

GET/query handlers only read projections. They never expire reservations, advance timers, emit events, or update “last seen.” Such work is a command, worker, or explicitly named telemetry endpoint.

## Deployment topology

For the reviewed demo, one web service and one worker can share a codebase but have separate process roles. Use one managed relational database and private object store per environment. Preview deployments use isolated databases or enforced workspace fixtures, isolated storage prefixes, unique secrets, and fake providers. Payment-sandbox staging is a separate Vercel project with separate data, secrets, auth audience and domain; it cannot share the stable demo project. Live traffic is not allowed.

Environments:

- Local developer: in-memory or disposable services, fake clock/providers.
- CI: per-run isolated database and storage namespace, frozen time and deterministic seeds.
- Vercel Preview: per-branch deployment and dedicated demo workspace; reset is privileged and auditable.
- Vercel Production target: stable demo hosting only, forced to `APP_MODE=demo`, synthetic data and fake providers.
- Staging: separate project with production-shaped dependencies and payment-provider sandbox feasibility only; messaging/courier remain fake.
- Live: no project/environment or workspace mode exists. Typed config/schema rejects `live|production` at build, and every serverless module rejects it at function load before handler export; startup repeats the guard. A separate project may be created only after pilot gates and ADR-001 are resolved.

## Transaction boundary

A command transaction must:

1. Load all aggregate rows by both `workspace_id` and entity ID.
2. Verify actor permission, expected state/version, deadline, and idempotency key.
3. Lock or conditionally update the minimum rows (`WHERE version = expected_version`).
4. Write the new state/version, reason-coded transition, and audit record.
5. Write balanced ledger entries when commercial state changes.
6. Write one or more outbox records.
7. Commit once. External calls occur after commit.

A zero-row CAS update is a conflict, not a retryable server error. The client refreshes and shows the winning outcome. Duplicate idempotency keys return the original result only when actor, workspace, command type, and normalized payload hash match.

## Event reliability

- Outbox records are append-only and claimed with leases. Delivery is at-least-once; consumers must deduplicate.
- Inbound events preserve raw provider event ID, received time, signature result, normalized type, object reference, payload hash, processing status, and redacted/encrypted payload as policy permits.
- Deduplicate on `(provider, account, provider_event_id)`. Do not assume arrival order. Compare provider object versions/timestamps only under documented rules, then reconcile against authoritative provider state.
- Retry transient errors with capped exponential backoff and jitter. Permanent errors enter a reason-coded dead-letter queue and operator queue.
- Timers are durable jobs derived from stored deadlines. Fake time advances them in tests. Wall-clock timestamps use UTC; business promises use the merchant zone plus recorded timezone/calendar version.

## Core boundaries

### Supply

A `GiftTemplate` is a merchant’s logical offer. Each published change creates an immutable `TemplateVersion`. A daily stock check marks availability and quantity/capacity with an expiry. The merchant may pause globally or per template. An ask is never sent using stale stock or a closed calendar unless an operator explicitly overrides with a recorded reason.

### Marketplace request/proposal

A `GiftRequest` contains the minimum sender inputs. Merchant eligibility creates `MerchantAsk`s. A response creates a `PriceQuote` pinned to `TemplateVersion`, component list, price, fees snapshot, rationale, ETA, tax assumptions, and expiry. A stock reservation protects capacity until selection, expiry, or release. At most three sender-visible active proposals are maintained. A disclosed house pick is operator assistance only for `INSUFFICIENT_PROPOSALS` with at least one safe eligible template; terminal `NO_MATCH` and protected block share delayed unavailable copy, fallbacks, resubmission timing, and no house-pick option. Auto-substitution may replace a declined/expired proposal only before selection and only under recorded sender consent.

### Fulfillment

Order fulfillment, money, provider projection, and recovery overlay are orthogonal but coordinated. Selecting an active quote atomically creates the order in `PENDING_AUTHORIZATION` and commits the reservation; successful authorization is required before `PENDING_MERCHANT_CONFIRM`. Authorization timeout/cancel, merchant decline, or confirmation expiry uses durable `RELEASE_PENDING`; authorization decline ends at `AUTHORIZATION_DECLINED` with no release. Merchant confirm and mandatory packed-photo approval require expected versions. `PICKUP_VERIFIED` retains merchant custody and starts `CAPTURE_PENDING`; provider capture success records immutable `captured_at` before `PICKED_UP`. `DELIVERED` requires that checkpoint. Post-capture `REFUND_PENDING/REFUNDED` never erases or terminates fulfillment; delivery/return/disposal records physical truth.

### Money

The internal ledger records intent and expected balances even in demo mode. Provider state is a projection reconciled through events, never the source of business policy. Authorization occurs at selection and before merchant confirmation; capture is intended at verified courier pickup in the reviewed design. Before capture, cancellation/failure releases an authorization and is not called a refund. After capture, a refund is a separate reason-coded command. No “set paid=true” mutation exists.

### Privacy and safety

Recipient address/contact is a separately protected data class. Before merchant confirmation, merchants never receive exact recipient name, address, unit/access instructions, contact, or note; only the coarse quoting fields are available. After confirmation, they receive fulfillment-minimum data. Couriers see pickup/drop-off minimum only while assigned. Analytics receives categorical/aggregated fields, not notes, traits, exact address, photo URLs, tokens, or raw provider payloads. Recipient content is never used for model training.

## Tenant and access model

Every business table includes `workspace_id`; unique keys and foreign keys include it where the database supports composite enforcement. Repository methods require workspace context. Background jobs carry and validate it. Object keys begin with an unguessable environment/workspace prefix. Cache keys, search indexes, logs, exports, feature flags, and analytics events follow the same boundary.

Roles:

- sender: own request/order only;
- merchant_staff: own merchant asks/templates/orders, with finer `manager` and `fulfillment` permissions;
- courier: currently assigned fulfillment minimum;
- operator: queues and masked order data; reveal is reasoned and logged;
- risk/privacy/admin: narrowly scoped elevation, dual control for destructive or high-value actions;
- demo_controller: scenario reset/fake clock only in non-production workspaces.

Deny by default. UI hiding does not count as authorization.

## Key API style

Commands use resource-specific endpoints or typed RPC with:

- authentication/session binding;
- `Idempotency-Key`;
- `If-Match` or expected integer version;
- normalized payload validation;
- stable business error codes (`conflict`, `deadline_passed`, `reservation_expired`, `policy_blocked`, etc.).

Queries return a projection plus version and server time. Sensitive fields are omitted, not merely masked, unless the role has a purpose-bound reveal grant.

## Security controls

Content security policy, CSRF protection, secure cookies, short sessions for privileged roles, MFA for operators/merchants, rate limits, bot defenses on request creation, secret rotation, dependency and secret scans, branch protection, signed artifacts, private buckets, encryption, upload scanning, safe image transcoding, URL allowlists, and egress constraints.

## Test architecture

- Unit/property tests: transition guards, fee/ledger invariants, cutoff/calendar/DST, refund matrix, normalization and redaction.
- Integration: real database locks/CAS, outbox/inbox, retries, object authorization, retention, reconciliation.
- Contract: fake provider behavior and future provider sandbox schemas.
- End-to-end: all 26 seeded scenarios with deterministic clock and IDs.
- Security: horizontal/vertical RBAC matrices, cross-workspace IDs, signed URL scope, CSRF, webhook signature/replay, injection, file upload, token leakage.
- Chaos: worker death after commit, duplicate/out-of-order events, timeouts, provider partial failure, lock contention, stale projections.

## Scale and performance

The pilot load is modest; correctness dominates. Index active queues by workspace/state/deadline, asks by merchant/state/expiry, events by dedupe key, and ledger by account/order. Paginate all operator lists. Enforce bounded fan-out and payload sizes. Define budgets for sender initial render, proposal refresh, command latency, and worker/event lag, but avoid distributed services until measured need.

## Architecture fitness checks

A release fails if a test can make a query write; mutate an immutable version/quote; create an unbalanced ledger transaction; execute a transition twice; cross a workspace boundary; expose raw recipient PII in analytics/logs; use real provider credentials in demo; or pass a live-pilot gate merely because a feature exists.
