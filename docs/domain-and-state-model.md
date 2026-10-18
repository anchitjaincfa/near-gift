# Domain and state model

## Conventions

All records carry `id`, `workspace_id`, `created_at`, and where mutable, `updated_at` and integer `version`. Times are UTC instants plus explicit IANA timezone and calendar/version when they represent a local promise. Soft deletion is not a privacy deletion; deletion state and tombstones are explicit. IDs are opaque and never authorization evidence.

## Entities

- `Workspace`: environment/demo boundary, mode (`demo`, `staging`, `live`), provider configuration, retention policy.
- `User`, `Membership`, `RoleGrant`: identity and scoped permissions; elevation/reveal grants expire.
- `SenderProfile`: sender-owned defaults and optional consented occasion metadata; no recipient dossier.
- `Merchant`, `MerchantLocation`, `BusinessCalendar`, `CapacityWindow`, `MerchantPause`.
- `GiftTemplate`: stable logical offer.
- `TemplateVersion`: immutable name, description, components, image reference, allergen/safety flags, base price, prep duration, substitution policy, publication/moderation facts.
- `StockCheck`: merchant attestation, quantity/capacity, checked time, expires time.
- `GiftRequest`: occasion, recipient traits (minimized structured tags), budget range, delivery address reference, latest delivery time, sender note reference, consent snapshot, policy state.
- `MerchantAsk`: request/location/template candidates, sent/expiry time, merchant response state.
- `PriceQuote`: immutable template version, item amount, fees/tax snapshot, rationale, promised ready/delivery ranges, expiry, quote signature/hash.
- `StockReservation`: quote/template capacity held, quantity, expiry/release/consume facts.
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
- `ConsentRecord`, `RecipientPreference` (block/refusal only), `RetentionTask`, `AuditEvent`.
- `ModerationCase`, `RiskDecision`: input/output references with minimal retained evidence.

## State machines

Transitions require an expected record version and are atomic with audit/outbox writes.

### Gift request

```text
DRAFT -> SUBMITTED -> POLICY_APPROVED -> ASKING -> PROPOSALS_READY -> SELECTED
                   -> POLICY_REVIEW -> POLICY_APPROVED | CLOSED
ASKING -> PROPOSALS_READY | NO_MATCH | EXPIRED | CANCELLED
PROPOSALS_READY -> SELECTED | EXPIRED | CANCELLED
NO_MATCH -> CONCIERGE_REVIEW -> ASKING | HOUSE_PICK_OFFERED | CLOSED
```

`HOUSE_PICK_OFFERED` still requires a disclosed quote and sender acceptance. Reads never cause expiry.

### Merchant ask

```text
QUEUED -> SENT -> RESPONDED | DECLINED | EXPIRED | REVOKED
RESPONDED -> QUOTE_ACTIVE -> QUOTE_SELECTED | QUOTE_EXPIRED | QUOTE_WITHDRAWN
```

Only an active, unexpired stock check and open calendar may create the normal ask. A declined ask may trigger an eligible replacement merchant, bounded by fan-out and request deadline.

### Reservation

```text
HELD -> CONSUMED | RELEASED | EXPIRED
```

A unique capacity allocation/locking strategy prevents two selections consuming the same final unit. Expiry is a worker command at the stored deadline; a concurrent selection wins only via a transactionally defined precedence and CAS.

### Order/fulfillment

```text
PENDING_MERCHANT_CONFIRM
  -> CONFIRMED
  -> PACKING
  -> AWAITING_PACKED_APPROVAL
  -> APPROVED_FOR_PICKUP
  -> COURIER_ASSIGNED
  -> PICKED_UP
  -> DELIVERED
  -> COMPLETED
```

Exception paths:

```text
PENDING_MERCHANT_CONFIRM -> CONFIRMATION_EXPIRED | CANCELLED
PACKING/AWAITING_PACKED_APPROVAL -> REMEDY_REQUESTED -> AWAITING_PACKED_APPROVAL | CANCELLED
APPROVED_FOR_PICKUP/COURIER_ASSIGNED -> PICKUP_LATE -> RECOVERY
PICKED_UP -> DELIVERY_EXCEPTION -> RECOVERY -> DELIVERED | REFUNDED | CLOSED
Any allowed state -> RECOVERY_PENDING -> resolved state per policy
```

A state may not skip custody or money checkpoints for convenience. Operator overrides use dedicated transitions, permission, policy version, and reason.

### Packed approval

```text
NOT_REQUIRED | PENDING -> APPROVED_EXPLICIT | APPROVED_AUTOMATIC | REMEDY_REQUESTED
PENDING -> SUPERSEDED        (new packed version/substitution)
```

Auto-approval runs only at its deadline against the expected packed version and order state. A simultaneous sender remedy/approval resolves through CAS; the loser sees the winning result. Material substitution always supersedes prior approval.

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
METHOD_SETUP_PENDING -> METHOD_READY
METHOD_READY -> AUTHORIZATION_PENDING -> AUTHORIZED | DECLINED
AUTHORIZED -> CAPTURE_PENDING -> CAPTURED | CAPTURE_FAILED
AUTHORIZED -> RELEASE_PENDING -> RELEASED
CAPTURED -> REFUND_PENDING -> PARTIALLY_REFUNDED | REFUNDED | REFUND_FAILED
```

Business outcome and provider projection are separate. Out-of-order events do not regress state. Capture is proposed at verified pickup; ADR-001 and processor rules may change this before pilot.

### Recovery case

```text
OPEN -> TRIAGED -> ACTION_PENDING -> RESOLVED | ESCALATED
RESOLVED -> REOPENED
```

All remedies cite the refund-matrix row/policy version. Recipient block/refusal is neutral: no adverse recipient labeling and a full sender refund.

## Invariants

1. A quote always references exactly one immutable template version and fee snapshot.
2. A selected quote must be active and its reservation atomically consumed.
3. An order has at most one current merchant confirmation, packed version, approval, and courier custody state.
4. A material packed change invalidates previous approval.
5. Pickup cannot occur before allowed approval; capture cannot be requested before verified pickup under the reviewed design.
6. Every ledger transaction balances to zero in its currency; posted entries are never edited.
7. Completed/refunded commercial outcomes reconcile to payment projection and ledger, or have an open reconciliation case.
8. Duplicate commands return the same result or a conflict; they never duplicate reservation, capture, refund, or notification.
9. Cross-workspace references are rejected at the database/repository boundary.
10. Recipient block/refusal never produces a recipient-risk score or merchant-visible explanation beyond neutral non-delivery instructions.
11. Queries have no domain writes.
12. Demo mode cannot resolve live-provider credentials.

## Money accounts and entries

Conceptual accounts: sender receivable/cash, payment processor clearing, merchant payable, courier payable, platform curation revenue, platform commission revenue, tax payable, refunds payable, promo/commission-waiver expense, chargeback loss, and rounding.

Examples are policy documentation, not accounting advice:

- Authorization: record provider hold metadata; no cash ledger entry if no settlement occurred.
- Capture: debit processor clearing; credit merchant payable, courier payable, platform revenues, and tax payable according to the immutable order pricing snapshot.
- First-three waiver: debit promo expense / credit merchant payable for the commission that otherwise would be withheld, while preserving gross economics visibility.
- Refund: reverse affected economic accounts into refunds payable/processor clearing with immutable links to original entries.

Finance/tax counsel must approve account treatment before live use.

## Calendar and deadline rules

Merchant availability uses a versioned calendar: weekly hours, dated closures, lead time, capacity, and IANA zone. Store computed deadlines with the calendar version and inputs. Tests cover exact cutoff, Friday rollover, holidays, spring-forward nonexistent local times, fall-back ambiguity, and timezone changes. Use monotonic time for internal duration measurement but persisted UTC instants for coordination.

## Data access patterns

Commands load by `(workspace_id, id)` and expected version. Lists are cursor-paginated and scoped before filters. An operator PII reveal issues a short grant tied to purpose/case. Export/delete traverse a data map by subject reference rather than broad text search. Photos are referenced by opaque object IDs; signed URLs are short-lived and audience-bound.
