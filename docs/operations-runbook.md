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

### No match / insufficient proposals

Verify service zone, cutoff/calendar version, stock freshness, merchant pause/capacity, budget/template eligibility, safety/moderation and fan-out. Do not loosen a safety or privacy rule silently. Ask additional eligible curated merchants within the deadline, offer a disclosed house pick, or close with full release/refund. Record no-match reason.

### Merchant decline, stale stock or reservation race

Release the reservation if held, mark the quote unavailable, and use bounded auto-substitution only when the sender pre-consented and the replacement does not worsen price/latest time. Otherwise refresh proposals. Repeated stale stock affects merchant quality gates.

### Late confirmation / missed ready-by

Recompute feasibility using the stored business calendar/timezone and courier estimate. Ask the sender to accept a materially revised promise; silence is not consent. Cancel/refund under the matrix if infeasible or declined. Do not backdate confirmation or ready state.

### Packed-photo mismatch

Compare packed version/components against the quote. A material substitution supersedes any approval. Offer repack or explicit acceptance. If no timely remedy, cancel/full refund. Preserve only minimum dispute evidence for the retention period.

### Approval timer race

Inspect order and packed versions plus command audit. The first valid CAS transition wins. If the sender’s remedy command committed, auto-approval is ineligible. Do not manually flip state; invoke a reasoned recovery command if an invariant was violated.

### Courier late / delivery exception / damage

Determine custody from signed events and evidence. Protect perishable/safety constraints. Offer an accepted reroute/replacement only when feasible. Apply refund matrix promptly; partner fault allocation follows separately. For damage after pickup, default demo outcome is full refund/replacement review.

### Wrong address

Mask data in broad views. Before pickup, obtain sender correction and any explicit re-quote. After pickup, open delivery recovery; never disclose recipient or courier location beyond need. Platform validation error receives sender-protective treatment; sender-supplied error remains operator-reviewed in demo.

### Recipient block or refusal

Stop dispatch or arrange safe return. Give the sender the same neutral message and a full refund in either case. Do not disclose the distinction/reason, solicit it, or create negative recipient scoring. Restrict the block preference and audit access.

### Fraud / moderation / unsafe item

Pause affected commands and prevent capture/dispatch where safe. Show neutral external copy. Risk decisions include rule/model version, evidence reference, reviewer, expiry and appeal. Unsafe/prohibited items are removed and escalated; preserve minimal evidence under legal/security direction.

### Duplicate or unordered provider event

Verify signature, provider/account/event ID and payload hash. Inbox dedupe should no-op duplicates. Do not regress normalized state based on arrival time. Query the authoritative provider sandbox if available, reconcile projection and ledger, and link any corrective entry—never edit posted entries.

### Payment/capture/refund ambiguity

Pause further money movement, protect custody/customer recovery, and open reconciliation. Compare domain state, outbox attempts, inbound events, provider object and ledger. Retry only with the same idempotency key when contractually safe. A compensating ledger transaction references the original; no direct balance edits.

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
- Reservations expired-but-held; selected-without-consumed count (must be zero).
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
