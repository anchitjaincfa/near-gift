# Domain and state model

## Conventions

All records carry `id`, `workspace_id`, `created_at`, and where mutable, `updated_at` and integer `version`. Times are UTC instants plus explicit IANA timezone and calendar/version when they represent a local promise. Soft deletion is not a privacy deletion; deletion state and tombstones are explicit. IDs are opaque and never authorization evidence.

## Entities

- `Workspace`: environment/demo boundary, mode constrained to (`demo`, `staging`), provider configuration, retention policy. `live` is not an enum/database value and is rejected at build and function-load time.
- `User`, `Membership`, `RoleGrant`: identity and scoped permissions; elevation/reveal grants expire.
- `SenderProfile`: sender-owned defaults and optional consented occasion type plus sender-entered calendar date. The date is not recipient DOB, may not be used to infer age/identity, and never creates a recipient dossier.
- `Merchant`, `MerchantLocation`, `BusinessCalendar`, `CapacityWindow`, `MerchantPause`.
- `GiftTemplate`: stable logical offer.
- `TemplateVersion`: immutable name, description, components, image reference, allergen/safety flags, base price, prep duration, substitution policy, publication/moderation facts.
- `StockCheck`: merchant attestation, quantity/capacity, checked time, expires time.
- `GiftRequest`: occasion, recipient traits (minimized structured tags), budget range, delivery address reference, latest delivery time, sender note reference, consent snapshot, policy state.
- `MerchantAsk`: request/location/template candidates, sent/expiry time, merchant response state.
- `PriceQuote`: immutable template version, item amount, fees/tax snapshot, rationale, promised ready/delivery ranges, expiry, quote signature/hash.
- `StockReservation`: quote/template capacity held, quantity, expiry, commit, fulfill, and release facts.
- `ProposalSet`: ordered sender-visible quote IDs and selection rules.
- `Order`: chosen request/quote, lifecycle, version, cancellation/recovery reason.
- `MerchantConfirmation`: exact accepted quote/version, ready-by promise, confirmer and time.
- `PackedGift`: components/substitutions, private photo object/version, packed time, moderation result.
- `Approval`: explicit/automatic decision, policy version, deadline, actor, expected packed version.
- `CourierJob`: provider ref, assignment, pickup/drop-off minimum data, custody milestones, proof reference.
- `PaymentIntentProjection`: fake/provider identifiers and normalized payment state.
- `LedgerTransaction`, `LedgerEntry`, `Account`: append-only double-entry economic record.
- `InboundEvent`, `OutboxEvent`, `DeliveryAttempt`: reliable integration records.
- `RecoveryCase`: typed exception, owner, SLA, offered/remedy outcome.
- `ConsentRecord`, `RecipientPreference` (recipient-owned block/refusal only), `RetentionTask`, `AuditEvent`.
- `ModerationCase`, `RiskDecision`: input/output references with minimal retained evidence.

## State machines

Transitions require an expected record version and are atomic with audit/outbox writes.

### Gift request

```text
DRAFT -> SUBMITTED -> POLICY_APPROVED -> ASKING -> PROPOSALS_READY -> SELECTED
                   -> POLICY_REVIEW -> POLICY_APPROVED | CLOSED
ASKING -> PROPOSALS_READY | INSUFFICIENT_PROPOSALS | NO_MATCH | EXPIRED | CANCELLED
PROPOSALS_READY -> SELECTED | EXPIRED | CANCELLED
SELECTED -> PROPOSALS_READY | CLOSED
INSUFFICIENT_PROPOSALS -> CONCIERGE_REVIEW -> ASKING | HOUSE_PICK_OFFERED | NO_MATCH
HOUSE_PICK_OFFERED -> SELECTED | NO_MATCH
NO_MATCH -> CLOSED
```

`HOUSE_PICK_OFFERED` is available only from `INSUFFICIENT_PROPOSALS` when at least one safe, eligible real quote/template exists; it requires disclosure and sender acceptance. Terminal `NO_MATCH` never offers a house pick, ensuring its sender behavior can remain indistinguishable from a protected block. `SELECTED -> PROPOSALS_READY` occurs when authorization declines/times out/cancels, the selected merchant declines, or merchant confirmation expires **and** another unexpired quote remains; otherwise the request closes. Returning to proposals never auto-selects a replacement. Reads never cause expiry.

### Merchant ask

```text
QUEUED -> SENT -> RESPONDED | DECLINED | EXPIRED | REVOKED
RESPONDED -> QUOTE_ACTIVE -> QUOTE_SELECTED | QUOTE_EXPIRED | QUOTE_WITHDRAWN
```

Only an active, unexpired stock check and open calendar may create the normal ask. A declined ask may trigger an eligible replacement merchant, bounded by fan-out and request deadline.

### Reservation

```text
HELD -> COMMITTED | RELEASED | EXPIRED
COMMITTED -> FULFILLED | RELEASED
```

A unique capacity allocation/locking strategy prevents two selections committing the same final unit. `HELD` is released immediately when its quote is withdrawn/replaced, its ask is revoked, the request is cancelled/closed, or policy makes it ineligible; timer expiry changes `HELD` to `EXPIRED` at the quote/reservation deadline. Selection atomically creates the order and changes exactly one `HELD` reservation to `COMMITTED`; a losing stock-race contender creates no order and no authorization. Authorization decline/timeout/cancel, allowed pre-fulfillment cancellation, confirmation expiry, policy block, or merchant failure changes `COMMITTED` to `RELEASED` only through the successful order-resolution transaction. Completed merchant handoff changes it to `FULFILLED`. No terminal reservation state may transition again.

### Order aggregate: orthogonal fulfillment, money, and recovery

A sender selection is one atomic command: validate active quote, `METHOD_READY`, and consent snapshot; create exactly one order; and commit exactly one held reservation. It does not contact the merchant until fake authorization succeeds. The order stores three coordinated but orthogonal fields: `fulfillment_state`, `money_state`, and `recovery_state`. A refund is never a fulfillment terminal state.

#### Fulfillment state

```text
PENDING_AUTHORIZATION
  -> PENDING_MERCHANT_CONFIRM
  -> CONFIRMED
  -> PACKING
  -> AWAITING_PACKED_APPROVAL
  -> APPROVED_FOR_PICKUP
  -> COURIER_ASSIGNED
  -> PICKUP_VERIFIED
  -> PICKED_UP
  -> AT_DROPOFF
  -> DELIVERED
  -> COMPLETED

AWAITING_PACKED_APPROVAL -> REMEDY_REQUESTED -> AWAITING_PACKED_APPROVAL | CANCELLED
APPROVED_FOR_PICKUP/COURIER_ASSIGNED -> AWAITING_PACKED_APPROVAL  (approval revoked; halt courier; repack/reapprove)
COURIER_ASSIGNED -> PICKUP_LATE
PICKUP_LATE -> COURIER_ASSIGNED | CANCELLED  (reconciliation resolution only)
PICKED_UP/AT_DROPOFF -> DELIVERY_EXCEPTION
DELIVERY_EXCEPTION -> AT_DROPOFF | RETURNING  (reconciliation resolution only)
PICKED_UP/AT_DROPOFF/DELIVERY_EXCEPTION -> RETURNING -> RETURNED | DISPOSED
Any pre-PICKED_UP state -> CANCELLED  (only under the matrix and coordinated money release)
DELIVERED/COMPLETED -> COMPLAINT_OPEN  (never “cancelled”; fulfillment fact remains)
```

`PICKUP_VERIFIED` means courier identity, item, packed approval, and handoff conditions are checked, but custody remains with the merchant. It atomically moves order money to `CAPTURE_PENDING` and emits the capture outbox command. Only a normalized capture success may record the immutable `captured_at` checkpoint; only then may merchant-to-courier custody move to `PICKED_UP`. Capture failure leaves custody with the merchant, sets order recovery to `RECOVERY_PENDING`, and on reconciliation either retries capture with the same key or moves order money `CAPTURE_PENDING -> RELEASE_PENDING` while courier state moves `PICKUP_VERIFIED -> CANCELLED`. `DELIVERED` requires the historical `captured_at`/`CAPTURED` checkpoint; a later `REFUND_PENDING` or `REFUNDED` money state does not erase it.

#### Order money state

```text
NO_AUTHORIZATION -> AUTHORIZATION_PENDING -> AUTHORIZED | AUTHORIZATION_DECLINED
AUTHORIZATION_PENDING -> AUTH_CANCEL_PENDING -> AUTH_CANCELLED
AUTH_CANCEL_PENDING + late authorization success -> RELEASE_PENDING
AUTHORIZED -> RELEASE_PENDING -> RELEASED
AUTHORIZED -> CAPTURE_PENDING -> CAPTURED
CAPTURE_PENDING -> RELEASE_PENDING  (reconciliation only after failed capture with merchant custody)
CAPTURED -> REFUND_PENDING -> PARTIALLY_REFUNDED | REFUNDED
```

`AUTHORIZATION_DECLINED` is a terminal order-money state for that selection attempt and drives request `SELECTED -> PROPOSALS_READY|CLOSED`; it cannot transition to authorized. `RELEASE_PENDING` and `REFUND_PENDING` are durable order states, not inferred from provider UI. A pre-pickup cancellation may set fulfillment `CANCELLED` while money is `RELEASE_PENDING`; sender-visible cancellation is not financially complete until `RELEASED`. A post-capture remedy sets money to `REFUND_PENDING` while fulfillment independently continues through safe delivery, return, or disposal. `PARTIALLY_REFUNDED`/`REFUNDED` are money outcomes only.

#### Order recovery overlay

```text
NONE -> RECOVERY_PENDING -> RESOLVED
```

Every impossible/ambiguous combination, `PICKUP_LATE`, `DELIVERY_EXCEPTION`, and provider cancel/void/release/capture/refund failure sets the **order’s** `recovery_state` to `RECOVERY_PENDING`; provider projection never substitutes for this order transition. While pending, normal fulfillment and all new money/payout commands freeze, but safety stop/return/recall, sender communication, and non-monetary service recovery remain allowed. A reasoned reconciliation resolution preserves the original fulfillment facts and resumes only a valid transition. Pre-capture/no-custody cases may complete release/cancel or return to approval; post-capture/custody cases may complete refund while fulfillment independently reaches delivered/returned/disposed. No `PICKUP_LATE` or `DELIVERY_EXCEPTION` may jump directly to release, refund, delivery, or closure.

#### Cancellation and complaint rule

Before `PICKED_UP`, an allowed cancellation sets fulfillment `CANCELLED`, money `RELEASE_PENDING`, and the committed reservation `RELEASED`; release failure sets order recovery pending. At or after `PICKED_UP`, cancellation is unavailable: the sender opens a complaint/recovery case. The money dimension may reach `REFUND_PENDING`/`REFUNDED`, while the fulfillment dimension must still record the real physical outcome (`DELIVERED`, `RETURNED`, or `DISPOSED`). Delivered/completed orders retain those facts after refund.

A state may not skip custody or money checkpoints for convenience. Operator overrides use dedicated transitions, permission, policy version, and reason.

### Packed approval

```text
PENDING -> APPROVED_EXPLICIT | APPROVED_AUTOMATIC | REMEDY_REQUESTED | SUPERSEDED
REMEDY_REQUESTED -> PENDING | CANCELLED
```

Every order requires a packed photo and `PENDING` approval. Auto-approval is allowed only when the selection-time consent snapshot explicitly enables it, required notice attempts succeeded, no safety/risk hold exists, and the deadline, expected packed version, and order version still match. A simultaneous sender remedy/approval resolves through CAS; the loser sees the winning result. Material substitution always supersedes prior approval and requires a new packed version.

### Courier

```text
UNASSIGNED -> REQUESTED -> ASSIGNED -> AT_PICKUP -> PICKUP_VERIFIED
PICKUP_VERIFIED -> PICKED_UP  (only after order money records CAPTURED)
PICKED_UP -> AT_DROPOFF -> DELIVERED
REQUESTED/ASSIGNED/AT_PICKUP -> DECLINED | CANCELLED | PICKUP_LATE
PICKUP_VERIFIED -> PICKED_UP | CANCELLED
PICKUP_LATE -> ASSIGNED | CANCELLED  (reconciliation resolution only)
PICKED_UP/AT_DROPOFF -> DELIVERY_EXCEPTION | DAMAGED | RECIPIENT_REFUSED | RETURNING
DELIVERY_EXCEPTION -> AT_DROPOFF | RETURNING  (reconciliation resolution only)
RETURNING -> RETURNED | DISPOSED
```

Delivery evidence is a separate protected object. Courier `PICKUP_VERIFIED` does not transfer custody: the gift stays with the merchant while order money is `CAPTURE_PENDING`. `PICKED_UP` is accepted only after normalized capture success. “Leave safe” requires sender authorization, location policy, and courier evidence; it is not available for unsafe contexts.

### Provider payment projection

```text
METHOD_SETUP_PENDING -> METHOD_READY | METHOD_SETUP_CANCELLED | METHOD_SETUP_TIMED_OUT | METHOD_SETUP_FAILED
METHOD_SETUP_FAILED -> METHOD_SETUP_PENDING  (same-key reconciliation retry)
PROVIDER_AUTH_PENDING -> PROVIDER_AUTHORIZED | PROVIDER_DECLINED | PROVIDER_AUTH_CANCEL_PENDING | PROVIDER_AUTH_TIMED_OUT
PROVIDER_AUTH_CANCEL_PENDING -> PROVIDER_AUTH_CANCELLED | PROVIDER_AUTH_CANCEL_FAILED | PROVIDER_LATE_AUTHORIZED
PROVIDER_AUTH_CANCEL_FAILED -> PROVIDER_AUTH_CANCEL_PENDING  (same-key reconciliation retry)
PROVIDER_AUTH_CANCELLED/PROVIDER_AUTH_TIMED_OUT -> PROVIDER_LATE_AUTHORIZED
PROVIDER_LATE_AUTHORIZED -> PROVIDER_VOID_PENDING -> PROVIDER_VOIDED | PROVIDER_VOID_FAILED
PROVIDER_VOID_FAILED -> PROVIDER_VOID_PENDING  (same-key reconciliation retry)
PROVIDER_AUTHORIZED -> PROVIDER_RELEASE_PENDING -> PROVIDER_RELEASED | PROVIDER_RELEASE_FAILED
PROVIDER_RELEASE_FAILED -> PROVIDER_RELEASE_PENDING  (same-key reconciliation retry)
PROVIDER_AUTHORIZED -> PROVIDER_CAPTURE_PENDING -> PROVIDER_CAPTURED | PROVIDER_CAPTURE_FAILED
PROVIDER_CAPTURE_FAILED -> PROVIDER_CAPTURE_PENDING | PROVIDER_RELEASE_PENDING  (reconciliation decision; same key)
PROVIDER_CAPTURED -> PROVIDER_REFUND_PENDING -> PROVIDER_PARTIALLY_REFUNDED | PROVIDER_REFUNDED | PROVIDER_REFUND_FAILED
PROVIDER_REFUND_FAILED -> PROVIDER_REFUND_PENDING  (same-key reconciliation retry)
```

`METHOD_READY` is a hard selection guard: without it no order, committed reservation, or authorization command may be created. This projection records provider facts only; it never enters the order-only state `RECOVERY_PENDING`. A normalized cancel/void/release/capture/refund failure event invokes an application command that CAS-transitions the order recovery overlay to `RECOVERY_PENDING` while preserving the failed provider projection and the order’s durable pending money state. A late authorization success after cancel/timeout must be voided; it cannot revive the order. Retries reuse the original idempotency key. Out-of-order events do not regress projection or order state.

### Recovery case

```text
OPEN -> TRIAGED -> ACTION_PENDING -> RESOLVED | ESCALATED
RESOLVED -> REOPENED
```

All remedies cite the refund-matrix row/policy version. Recipient block/refusal is neutral: no adverse recipient labeling; pre-capture authorization release/no charge and post-capture full refund.

## Invariants

1. A quote always references exactly one immutable template version and fee snapshot.
2. Selection atomically creates one `PENDING_AUTHORIZATION` order and changes its active reservation from `HELD` to `COMMITTED`; merchant confirmation is unreachable until authorization succeeds.
3. An order has at most one current merchant confirmation, packed version, approval, and courier custody state.
4. A material packed change invalidates previous approval.
5. `PICKUP_VERIFIED` requires valid approval and merchant custody; it requests capture. `PICKED_UP` requires normalized capture success and immutable `captured_at`. `DELIVERED` requires that historical capture checkpoint even if money later becomes refund-pending/refunded.
6. Every ledger transaction balances to zero in its currency; posted entries are never edited.
7. Fulfillment and money remain orthogonal: delivery/completion facts survive a refund; release/refund pending states reconcile to provider projection and ledger or the order recovery overlay is pending.
8. Duplicate commands return the same result or a conflict; they never duplicate reservation, capture, refund, or notification.
9. Cross-workspace references are rejected at the database/repository boundary.
10. Recipient block/refusal never produces a recipient-risk score or merchant-visible explanation beyond neutral non-delivery instructions. The block is recipient-owned: it is excluded from sender export, correction, and deletion and may be removed only by a verified recipient request or overriding legal obligation.
11. Queries have no domain writes.
12. Workspace mode is database-constrained to `demo|staging`; `live`/`production` is absent from the type and rejected at build time and serverless function/module load. Demo mode cannot resolve live-provider credentials.

## Money accounts and entries

Conceptual accounts: sender receivable/cash, payment processor clearing, merchant payable, courier payable, platform curation revenue, platform commission revenue, tax payable, refunds payable, promo/commission-waiver expense, chargeback loss, and rounding.

Examples are policy documentation, not accounting advice:

- Authorization: record provider hold metadata; no cash ledger entry if no settlement occurred. A pre-capture failure/cancellation is an authorization release, not a refund.
- Capture: debit processor clearing; credit merchant payable, courier payable, platform revenues, and tax payable according to the immutable order pricing snapshot.
- First-three waiver: calculate 12% commission, credit that amount back to merchant payable, and debit platform promotion/commission-waiver expense. Merchant payable therefore equals the no-commission amount while gross commission and platform-funded waiver remain visible. Waiver-slot allocation and merchant completion sequence are locked/CAS-updated in the same transaction as completion and ledger posting, with a unique `(merchant_id, eligible_completion_sequence)` constraint and ledger idempotency reference; concurrent completions cannot both consume one slot or create a fourth waiver. Once allocated on completion, a slot is permanently consumed even if the order is later refunded.
- Refund: only after capture, post linked reversal entries for the original cash/clearing, merchant payable, platform revenue, courier/tax as applicable. For a waived order, also reverse the waiver credit and platform promotion expense without deleting or reopening the immutable `WaiverAllocation`; the slot remains consumed. Posted entries are never edited.

Finance/tax counsel must approve account treatment before live use.

## Calendar and deadline rules

Merchant availability uses a versioned calendar: weekly hours, dated closures, lead time, capacity, and IANA zone. Store computed deadlines with the calendar version and inputs. Tests cover exact cutoff, Friday rollover, holidays, spring-forward nonexistent local times, fall-back ambiguity, and timezone changes. Use monotonic time for internal duration measurement but persisted UTC instants for coordination.

## Data access patterns

Commands load by `(workspace_id, id)` and expected version. Lists are cursor-paginated and scoped before filters. An operator PII reveal issues a short grant tied to purpose/case. Export/delete traverse a data map by subject reference rather than broad text search. Photos are referenced by opaque object IDs; signed URLs are short-lived and audience-bound.
