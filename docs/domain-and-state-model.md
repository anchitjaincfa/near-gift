# Domain and state model

## Conventions

All records carry `id`, `workspace_id`, `created_at`, and where mutable, `updated_at` and integer `version`. Times are UTC instants plus explicit IANA timezone and calendar/version when they represent a local promise. Soft deletion is not a privacy deletion; deletion state and tombstones are explicit. IDs are opaque and never authorization evidence.

## Entities

- `Workspace`: environment/demo boundary, mode (`demo`, `staging`, `live`), provider configuration, retention policy.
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
ASKING -> PROPOSALS_READY | NO_MATCH | EXPIRED | CANCELLED
PROPOSALS_READY -> SELECTED | EXPIRED | CANCELLED
SELECTED -> PROPOSALS_READY | CLOSED
NO_MATCH -> CONCIERGE_REVIEW -> ASKING | HOUSE_PICK_OFFERED | CLOSED
```

`HOUSE_PICK_OFFERED` still requires a disclosed quote and sender acceptance. `SELECTED -> PROPOSALS_READY` occurs only when authorization declines/times out/cancels and another unexpired quote remains; otherwise the request closes. Reads never cause expiry.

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

### Order/fulfillment

A sender selection is one atomic command: validate active quote and consent snapshot, create exactly one order, and commit the held reservation. It does not contact the merchant until fake authorization succeeds.

```text
PENDING_AUTHORIZATION
  -> PENDING_MERCHANT_CONFIRM
  -> CONFIRMED
  -> PACKING
  -> AWAITING_PACKED_APPROVAL
  -> APPROVED_FOR_PICKUP
  -> COURIER_ASSIGNED
  -> PICKED_UP
  -> DELIVERED
  -> COMPLETED
```

Exception and cancellation paths:

```text
PENDING_AUTHORIZATION -> AUTHORIZATION_DECLINED | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
PENDING_MERCHANT_CONFIRM -> CONFIRMATION_EXPIRED | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
CONFIRMED/PACKING/AWAITING_PACKED_APPROVAL -> REMEDY_REQUESTED | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
REMEDY_REQUESTED -> AWAITING_PACKED_APPROVAL | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
APPROVED_FOR_PICKUP -> AWAITING_PACKED_APPROVAL | PICKUP_LATE | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
COURIER_ASSIGNED -> AWAITING_PACKED_APPROVAL | PICKUP_LATE | CANCELLED_PRE_CAPTURE | RECOVERY_PENDING
PICKUP_LATE -> RECOVERY_PENDING
PICKED_UP/DELIVERED -> DELIVERY_EXCEPTION | RECOVERY_PENDING
DELIVERY_EXCEPTION -> RECOVERY_PENDING
COMPLETED -> RECOVERY_PENDING | CLOSED
RECOVERY_PENDING -> CANCELLED_PRE_CAPTURE | REFUNDED_POST_CAPTURE | AWAITING_PACKED_APPROVAL | APPROVED_FOR_PICKUP | DELIVERED | CLOSED
```

`CANCELLED_PRE_CAPTURE` releases any authorization and committed reservation and creates no refund transaction. `REFUNDED_POST_CAPTURE` requires a captured payment and reason-coded refund. Revoking pickup approval cancels/halts any courier assignment and returns the order to `AWAITING_PACKED_APPROVAL` for repack/reapprove. Every ambiguous, impossible, `PICKUP_LATE`, or `DELIVERY_EXCEPTION` path first reaches `RECOVERY_PENDING`; it cannot jump directly to delivery, cancellation, release, or refund. While pending, money and payout commands freeze, but safety stop/return, sender communication, and non-monetary service recovery remain allowed. A reasoned reconciliation resolution then chooses an allowed exit. The recovery record retains its origin state and capture/custody facts: pre-capture/no-custody recovery may exit only to `CANCELLED_PRE_CAPTURE`, `AWAITING_PACKED_APPROVAL`, or `APPROVED_FOR_PICKUP`; captured/custody recovery may exit only to `REFUNDED_POST_CAPTURE`, `DELIVERED`, or `CLOSED`.

A state may not skip custody or money checkpoints for convenience. Operator overrides use dedicated transitions, permission, policy version, and reason.

### Packed approval

```text
PENDING -> APPROVED_EXPLICIT | APPROVED_AUTOMATIC | REMEDY_REQUESTED | SUPERSEDED
REMEDY_REQUESTED -> PENDING | CANCELLED_PRE_CAPTURE
```

Every order requires a packed photo and `PENDING` approval. Auto-approval is allowed only when the selection-time consent snapshot explicitly enables it, required notice attempts succeeded, no safety/risk hold exists, and the deadline, expected packed version, and order version still match. A simultaneous sender remedy/approval resolves through CAS; the loser sees the winning result. Material substitution always supersedes prior approval and requires a new packed version.

### Courier

```text
UNASSIGNED -> REQUESTED -> ASSIGNED -> AT_PICKUP -> PICKED_UP
          -> AT_DROPOFF -> DELIVERED
REQUESTED/ASSIGNED -> DECLINED | CANCELLED | PICKUP_LATE
PICKED_UP/AT_DROPOFF -> DELIVERY_EXCEPTION | DAMAGED | RECIPIENT_REFUSED
```

Delivery evidence is a separate protected object. “Leave safe” requires sender authorization, location policy, and courier evidence; it is not available for unsafe contexts.

### Payment projection

```text
METHOD_SETUP_PENDING -> METHOD_READY | METHOD_SETUP_CANCELLED | METHOD_SETUP_TIMED_OUT | METHOD_SETUP_FAILED
METHOD_READY -> AUTHORIZATION_PENDING
AUTHORIZATION_PENDING -> AUTHORIZED | DECLINED | AUTH_CANCEL_PENDING | AUTH_TIMED_OUT
AUTH_CANCEL_PENDING -> AUTH_CANCELLED | LATE_AUTHORIZED | AUTH_CANCEL_FAILED
AUTH_TIMED_OUT -> LATE_AUTHORIZED | CLOSED
LATE_AUTHORIZED -> VOID_PENDING
VOID_PENDING -> VOIDED | VOID_FAILED
AUTHORIZED -> RELEASE_PENDING | CAPTURE_PENDING
RELEASE_PENDING -> RELEASED | RELEASE_FAILED
CAPTURE_PENDING -> CAPTURED | CAPTURE_FAILED
CAPTURED -> REFUND_PENDING
REFUND_PENDING -> PARTIALLY_REFUNDED | REFUNDED | REFUND_FAILED
AUTH_CANCEL_FAILED/VOID_FAILED/RELEASE_FAILED/CAPTURE_FAILED/REFUND_FAILED -> RECOVERY_PENDING
```

`METHOD_READY` is a hard selection guard: without it no order, committed reservation, or authorization command may be created. Pending authorization cancellation/timeout keeps the order in a non-merchant-contact state. A late authorization success after cancel/timeout must move through `LATE_AUTHORIZED -> VOID_PENDING`; it cannot revive the order. Release, capture, and refund failures enter recovery and never retry with a new idempotency key. Business outcome and provider projection are separate. Out-of-order events do not regress state. Capture is proposed at verified pickup; ADR-001 and processor rules may change this before pilot.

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
5. Pickup cannot occur before allowed approval; capture cannot be requested before verified pickup under the reviewed design.
6. Every ledger transaction balances to zero in its currency; posted entries are never edited.
7. Completed/refunded commercial outcomes reconcile to payment projection and ledger, or have an open reconciliation case.
8. Duplicate commands return the same result or a conflict; they never duplicate reservation, capture, refund, or notification.
9. Cross-workspace references are rejected at the database/repository boundary.
10. Recipient block/refusal never produces a recipient-risk score or merchant-visible explanation beyond neutral non-delivery instructions. The block is recipient-owned: it is excluded from sender export, correction, and deletion and may be removed only by a verified recipient request or overriding legal obligation.
11. Queries have no domain writes.
12. Demo mode cannot resolve live-provider credentials.

## Money accounts and entries

Conceptual accounts: sender receivable/cash, payment processor clearing, merchant payable, courier payable, platform curation revenue, platform commission revenue, tax payable, refunds payable, promo/commission-waiver expense, chargeback loss, and rounding.

Examples are policy documentation, not accounting advice:

- Authorization: record provider hold metadata; no cash ledger entry if no settlement occurred. A pre-capture failure/cancellation is an authorization release, not a refund.
- Capture: debit processor clearing; credit merchant payable, courier payable, platform revenues, and tax payable according to the immutable order pricing snapshot.
- First-three waiver: calculate 12% commission, credit that amount back to merchant payable, and debit platform promotion/commission-waiver expense. Merchant payable therefore equals the no-commission amount while gross commission and platform-funded waiver remain visible. Waiver-slot allocation and merchant completion sequence are locked/CAS-updated in the same transaction as completion and ledger posting, with a unique `(merchant_id, eligible_completion_sequence)` constraint and ledger idempotency reference; concurrent completions cannot both consume one slot or create a fourth waiver.
- Refund: only after capture, reverse affected economic accounts into refunds payable/processor clearing with immutable links to original entries.

Finance/tax counsel must approve account treatment before live use.

## Calendar and deadline rules

Merchant availability uses a versioned calendar: weekly hours, dated closures, lead time, capacity, and IANA zone. Store computed deadlines with the calendar version and inputs. Tests cover exact cutoff, Friday rollover, holidays, spring-forward nonexistent local times, fall-back ambiguity, and timezone changes. Use monotonic time for internal duration measurement but persisted UTC instants for coordination.

## Data access patterns

Commands load by `(workspace_id, id)` and expected version. Lists are cursor-paginated and scoped before filters. An operator PII reveal issues a short grant tied to purpose/case. Export/delete traverse a data map by subject reference rather than broad text search. Photos are referenced by opaque object IDs; signed URLs are short-lived and audience-bound.
