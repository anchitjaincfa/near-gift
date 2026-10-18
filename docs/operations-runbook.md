# Operations runbook

## Scope

This runbook covers the deterministic demo and a future staged pilot shape. In demo, all providers are fake and all workspaces disposable. Production actions remain blocked until the pilot gate is approved.

## Roles and escalation

- Demo lead: owns scenario workspace, reset, fake clock, presentation.
- On-call operator: fulfillment/recovery queues and sender updates.
- Merchant ops: merchant calendar, stock freshness, pause, prep exceptions.
- Courier ops: assignment, pickup/delivery exceptions and evidence.
- Risk/privacy: fraud, moderation, block/refusal, data requests, PII reveals.
- Finance/reconciliation: authorization/capture/refund projection and ledger mismatches.
- Incident commander: coordinates P0/P1, timeline, containment and communications.
- Legal/tax/security owners: required for regulated or breach decisions.

Never use shared credentials. Sensitive reveals and exceptional refunds are reasoned and audited; high-risk overrides require dual control.

## Start-of-day / pre-demo checklist

1. Confirm environment banner is `DEMO`, provider mode is fake, and production secrets/endpoints are absent.
2. Confirm target workspace ID/name and that no other demo is active in it.
3. Reset from the intended seed; record seed/version and current fake time.
4. Check database/object/worker health, migration status, outbox lag, dead letters, retention job, and audit writes.
5. Validate five anchor merchants plus curated prospects, business calendars, pauses/capacity, and daily stock freshness.
6. Run smoke path: request → three proposals → selection → confirm → packed approval → pickup/capture → delivery.
7. Confirm fake provider controls, timezone/DST fixture, refund reason table and scenario links.
8. Open dashboards without restricted data and establish the reset plan between scenarios.

## Queue cadence and SLAs

Candidate demo/pilot operating targets (not customer commitments):

- Policy/fraud/moderation review: before any ask; P0 safety immediate.
- No proposal approaching request SLA: surface at 5 minutes; concierge triage at 10.
- Merchant confirm: warn at half the configured window; expire/recover at deadline.
- Packed-photo approval: notify immediately and once before deadline; auto-approve only if eligible.
- Ready-by: warn 15 minutes before; recovery at miss.
- Courier: warn on assignment/pickup ETA risk; recovery when latest delivery becomes infeasible.
- Payment ambiguity, ledger imbalance or cross-workspace/security signal: immediate incident; pause affected transitions.

Exact pilot SLAs depend on measured merchant/courier behavior and staffing.

## Standard procedures

### Sender cancellation by stage

Before selection, close the request and held quote reservation with no money movement. In `PENDING_AUTHORIZATION`, set fulfillment `CANCELLED`, cancel pending fake authorization and release the committed reservation. From `PENDING_MERCHANT_CONFIRM` through courier assignment before `PICKUP_VERIFIED`, set fulfillment `CANCELLED` and order money `RELEASE_PENDING`; the provider success moves it to `RELEASED`/no charge. A release failure sets the order recovery overlay to `RECOVERY_PENDING` before any further action. At/after `PICKED_UP`, cancellation is rejected: open complaint/recovery, preserve and continue delivery/return/disposal, and move money through `REFUND_PENDING` only when the matrix grants a refund. Repeats are idempotent.

### Authorization decline

A normalized decline ends that selection attempt with order money `AUTHORIZATION_DECLINED`; it does **not** enter release processing because no authorization exists to release. Release the committed reservation, never contact the merchant, and transition the request `SELECTED -> PROPOSALS_READY` when another valid quote remains, otherwise `CLOSED`.

### No match / insufficient proposals

Verify service zone, cutoff/calendar version, stock freshness, merchant pause/capacity, budget/template eligibility, safety/moderation and fan-out. Do not loosen a safety or privacy rule silently. A disclosed house pick is permitted only for `INSUFFICIENT_PROPOSALS` with at least one safe eligible quote/template. Terminal `NO_MATCH` uses the standard delayed unavailable copy, edit/resubmit-later/close fallbacks, and **never offers house pick**, exactly like protected block. Close with no order, authorization, capture, or charge and record the private reason.

### Merchant decline, stale stock or reservation race

Before selection only, release the held reservation, mark the quote unavailable, and use bounded auto-substitution only when the sender pre-consented and the replacement does not worsen price/latest time. After selection, never auto-substitute: set the order money to `RELEASE_PENDING`; after provider release success, release the reservation/no charge and transition the request `SELECTED -> PROPOSALS_READY` if a still-valid quote remains. Merchant decline or confirmation expiry uses the same guard; otherwise close. Repeated stale stock affects merchant quality gates.

### Late confirmation / missed ready-by

Recompute feasibility using the stored business calendar/timezone and courier estimate. Ask the sender to accept a materially revised promise; silence is not consent. Before `PICKUP_VERIFIED`, set fulfillment `CANCELLED`, money `RELEASE_PENDING`, then release reservation/no charge after provider success. After pickup/capture, first set order recovery pending, then move money through `REFUND_PENDING` while safe delivery/return/disposal continues. Do not backdate confirmation or ready state.

### Packed-photo mismatch

Compare packed version/components against the quote. A material substitution supersedes any approval. Offer repack or explicit acceptance. If no timely remedy before `PICKUP_VERIFIED`, cancel and move money `RELEASE_PENDING -> RELEASED`/no charge. If discovered after pickup/capture, first set order recovery pending, then move money through `REFUND_PENDING` while physical delivery/return/disposal continues. Preserve only minimum dispute evidence for the retention period.

### Approval timer race

Inspect order and packed versions plus command audit. The first valid CAS transition wins. If the sender’s remedy command committed, auto-approval is ineligible. Do not manually flip state; invoke a reasoned recovery command if an invariant was violated.

### Pickup verification and capture

At courier arrival, verify courier, gift, packed approval and handoff conditions, then record `PICKUP_VERIFIED`; merchant retains custody. Move order money to `CAPTURE_PENDING` and send one capture command. Only normalized provider success records `captured_at`/`CAPTURED` and enables `PICKED_UP`. Capture failure sets the order—not the provider projection—to `RECOVERY_PENDING`; the gift remains with the merchant. Reconciliation may retry `PROVIDER_CAPTURE_FAILED -> PROVIDER_CAPTURE_PENDING` with the same idempotency key or resolve via provider release: `PROVIDER_CAPTURE_FAILED -> PROVIDER_RELEASE_PENDING`, order money `CAPTURE_PENDING -> RELEASE_PENDING`, and courier `PICKUP_VERIFIED -> CANCELLED`, returning the gift to merchant stock. `DELIVERED` is rejected without historical capture success.

### Courier late / delivery exception / damage

Enter order `RECOVERY_PENDING` before resolving any `PICKUP_LATE`, delivery exception, post-pickup damage, or ambiguous custody. Determine custody from signed events and evidence. Before pickup, a missed latest time may resume only by reasoned reconciliation to `PICKUP_LATE -> COURIER_ASSIGNED`/courier `ASSIGNED` after sender acceptance, or cancel through fulfillment/courier `PICKUP_LATE -> CANCELLED` and then release authorization/reservation with no charge; the release cannot run while recovery is pending. Pre-pickup damage similarly requires reconciliation before repack or cancellation. After pickup/capture, money moves through `REFUND_PENDING` to a full refund while fulfillment independently continues to safe `DELIVERED`, `RETURNED`, or `DISPOSED`; reconciliation may resume a recoverable route only through fulfillment `PICKUP_LATE -> COURIER_ASSIGNED` or `DELIVERY_EXCEPTION -> AT_DROPOFF`, mirrored by courier `PICKUP_LATE -> ASSIGNED` or `DELIVERY_EXCEPTION -> AT_DROPOFF`. A replacement occurs only with explicit sender acceptance, and courier/insurance allocation follows separately. If custody or capture is ambiguous, enter `RECOVERY_PENDING`; freeze money/payout while safety stop/return and sender communication continue until reconciled.

### Wrong address

Mask data in broad views. Before pickup, obtain sender correction and explicit re-quote/revised-promise consent or cancel and release authorization/reservation with no charge. After pickup, enter `RECOVERY_PENDING` while custody/reroute is established; freeze money/payout while safe reroute/return and sender communication continue, then issue a full demo refund if delivery cannot be completed. A platform validation error always receives a full post-capture refund or pre-capture release; never disclose recipient/courier location beyond need.

### Recipient block or refusal

Use the same configured anti-enumeration delay and neutral sender copy whether the recipient block is found before selection, after authorization, or as a refusal. Pre-capture, stop work, set fulfillment cancelled and move money `RELEASE_PENDING -> RELEASED`/no charge. Post-capture, set order recovery pending, arrange safe return, and move money `REFUND_PENDING -> REFUNDED` while recording the physical outcome. The block is recipient-owned, excluded from sender export/correction/deletion, and removable only by verified recipient request or overriding legal obligation. Do not disclose the distinction/reason, solicit it, or create negative recipient scoring.

### Fraud / moderation / unsafe item

Pause affected commands and prevent capture/dispatch where safe. Before capture, cancel and move through `RELEASE_PENDING`/no charge. After capture, the deterministic demo fraud outcome is order recovery pending, safe stop/return, then full refund through `REFUND_PENDING`; delivered/completed fulfillment remains recorded and no second physical action is automatic. Show neutral external copy. Risk decisions include rule/model version, evidence reference, reviewer, expiry and appeal. Unsafe/prohibited items are removed and escalated; preserve minimal evidence under legal/security direction.

### Duplicate or unordered provider event

Verify signature, provider/account/event ID and payload hash. Inbox dedupe should no-op duplicates. Do not regress normalized state based on arrival time. Query the authoritative provider sandbox if available, reconcile projection and ledger, and link any corrective entry—never edit posted entries.

### Payment/capture/refund ambiguity

Set the **order recovery overlay** to `RECOVERY_PENDING`, retain its durable money state (`RELEASE_PENDING`, `CAPTURE_PENDING`, or `REFUND_PENDING`), freeze every new capture/void/release/refund/payout command, and open reconciliation. Provider projection remains a provider fact and never stands in for order recovery. The freeze does not block safety-only stop/return/recall, sender communication, or non-monetary service recovery. Compare domain state, outbox attempts, inbound events, provider object and ledger. Retry only with the same idempotency key when contractually safe. Only the reasoned reconciliation-resolution command may perform the single correct release or refund; a compensating ledger transaction references the original and posted entries are never edited.

## Incident severity

- P0: recipient safety, active data/tenant exposure, production side effect from demo, compromised secret, ledger corruption/unknown live money, widespread inability to stop dispatch.
- P1: multiple orders blocked, provider outage, systematic incorrect promise/refund, outbox backlog threatening commitments.
- P2: single recoverable order, one merchant/courier exception, degraded noncritical function.
- P3: cosmetic/reporting issue without decision impact.

## Incident loop

1. Acknowledge and name an incident commander.
2. Contain with the narrowest pause/feature flag; do not erase evidence.
3. Establish affected workspace/orders/time window and whether recipient safety or regulated data is involved.
4. Snapshot identifiers, versions, audit/outbox/inbox/ledger references with sensitive details restricted.
5. Recover customers according to policy; fault allocation can wait.
6. Reconcile invariants and monitor recurrence.
7. Communicate on a need-to-know cadence; legal/privacy controls external notification.
8. Produce a blameless review with timeline, root/control gap, owners, dates and verification.

## Health queries (conceptual and read-only)

- Count orders by state and age; oldest per queue.
- Outbox pending age/attempts and dead-letter reason.
- Inbound unprocessed/signature-failed/duplicate count.
- Reservations expired-but-held; selected-without-committed and terminal-state-transition counts (must be zero).
- Approved orders by packed-version mismatch (must be zero).
- Picked-up without capture/recovery; captured without pickup (latter must be zero).
- Unbalanced ledger transactions (must be zero).
- Refund pending beyond provider SLA.
- Stale stock checks, paused merchants and calendar gaps.
- Retention jobs overdue/failed; signed URLs beyond policy (must be zero).
- Cross-workspace authorization/security signals (must be zero).

Queries do not perform cleanup or transitions. Repair uses tested commands/jobs.

## Backup, restore and disaster recovery

Demo data is reproducible from seeds; reset rather than treating it as durable. For staging/future pilot, encrypt backups, test restoration into an isolated account, validate record counts and ledger hashes, replay deletions/blocks after restore, invalidate old signed URLs/tokens, and run all invariants before reopening. Set RPO/RTO only after provider and staffing commitments; proposed pilot targets are RPO ≤ 15 minutes and RTO ≤ 2 hours, subject to validation.

## End-of-day / post-demo

Stop fake clocks/workers if appropriate, ensure no unexpected pending actions, export privacy-safe scenario results, reset or schedule retention for the workspace, revoke shared demo links, check dead letters and ledger invariants, and record defects. Never keep recipient fixture data longer merely for convenience.
