# Demo guide: 26 deterministic acceptance scenarios

## Operating rules

Use fake providers, fake identities/addresses, a dedicated workspace, and a controllable fake clock. Reset to the named seed between scenarios. Every scenario must assert UI outcome, final domain state/version, audit event, outbox/inbox behavior, ledger balance, and absence of recipient PII in logs/analytics. “Post-capture full refund” follows the refund matrix; every pre-capture exit is release/no charge. No scenario sends a real message, dispatches a courier, or moves money.

Common happy-path seed: sender submits a birthday/thank-you/get-well request with traits, budget, fake address and latest time; three eligible shops respond from current ready-template versions; sender selects; one `PENDING_AUTHORIZATION` order is created and its reservation committed; fake authorization succeeds; only then may the merchant confirm and pack; the mandatory packed photo is approved; verified courier pickup triggers fake capture; delivery completes.

## Scenarios

### 1. Happy path — merchant commission waiver

Seed merchant with two prior completed eligible orders, then complete two orders concurrently. Run the common path for both. Assert exactly three comparable proposals at most, immutable quote/version, one committed reservation per winning order, order creation in `PENDING_AUTHORIZATION`, authorization before merchant confirmation, and **zero recipient name/address/contact/note/access-instruction PII visible to the merchant before confirmation**. Assert USD 9 curation and USD 12 delivery display; 12% commission is calculated; exactly one concurrent completion receives the third waiver via locked/CAS allocation and unique completion sequence; its commission is credited to merchant payable and debited to platform waiver expense; the fourth order does not receive a waiver. Assert capture once per order, balanced ledgers, and completion timelines.

### 2. Happy path — post-waiver economics

Seed merchant with three completed eligible orders. Complete an order. Assert no waiver, 12% commission accrues once, merchant payable and platform/curation/delivery/tax lines reconcile to displayed snapshot, and duplicate completion cannot increment counts or entries.

### 3. Merchant decline and bounded auto-substitution

Before selection, one of three shops declines. With sender pre-consent and feasible deadline, ask the next eligible merchant and replace the unavailable proposal without worsening price/latest time outside consent. Without consent, show remaining proposals. Then select and simulate a post-selection merchant failure: assert no auto-substitution, authorization/reservation release with no charge, and a fresh sender selection. Assert bounded fan-out, neutral copy, no stale quote selection and no fee/commission for decline.

### 4. Last-unit reservation race

Two senders select quotes backed by one unit at nearly the same instant. Execute concurrent expected-version commands. Assert exactly one reservation becomes `COMMITTED` and one `PENDING_AUTHORIZATION` order is created; the loser receives conflict/unavailable, refreshes options, and has no authorization or duplicated stock decrement.

### 5. Merchant confirmation arrives after deadline

After successful authorization, advance clock past confirmation deadline, run expiry, then deliver confirm. Assert the late command cannot revive the order, the committed reservation and authorization are released with no charge (not refunded), and the event is audited as rejected/no-op.

### 6. Disclosed house pick

Make fewer than the desired proposals available and send to concierge. Operator offers a house pick with a real immutable quote, rationale, exact total and ETA. Assert it is visibly labeled and requires sender selection; no silent order creation or authorization.

### 7. No match

Make zone/cutoff/budget/stock yield no eligible offers. After the configured response/anti-enumeration delay, assert neutral “not available” copy, the standard edit-and-resubmit-later or close fallbacks, and identical resubmission timing. Assert no unsafe relaxation, no order/authorization/capture/charge, reason-coded internal outcome, merchant fan-out cap, and fill-rate metric.

### 8. Packed-photo material swap

Merchant packs a materially different component. Assert new packed version, prior approval invalidated, component difference disclosed, sender can accept or request repack, and courier/capture remain blocked until valid approval.

### 9. No acceptable remedy

Sender rejects the swap and merchant cannot repack by latest time. Because pickup/capture has not happened, assert cancellation, authorization and reservation release with no charge—not a refund—plus separate merchant/courier treatment and reasoned recovery audit.

### 10. Explicit action vs auto-approval race

At approval deadline submit sender remedy and timer auto-approval against the same version. Test both orderings and a selection whose consent snapshot disables auto-approval. Assert one CAS winner, no later overwrite, auto-approval requires the selection-time consent/policy snapshot and successful notices, no pickup when remedy wins, and explicit display of the committed result.

### 11. Merchant misses ready-by

Advance past accepted ready-by before packed-ready. Assert recovery queue, revised promise requires affirmative sender acceptance, and if infeasible/declined the pre-pickup authorization/reservation is released with no charge—not refunded. Assert no backdated ready timestamp.

### 12. Courier late

Simulate assignment/pickup delay. Before pickup, assert sender may affirm a revised ETA; otherwise cancel courier and release authorization/reservation with no charge. After pickup/capture, missing the accepted latest time deterministically produces a full refund while safe delivery/return continues; if custody/capture is ambiguous, assert `RECOVERY_PENDING`: money/payout freezes while safe delivery/return and sender communication continue. Record courier SLA without blaming merchant automatically.

### 13. Damage by custody stage

Test photo-documented damage before and after pickup. Before pickup: repack/reapprove by latest time or release authorization/reservation with no charge. After pickup/capture: full refund, with replacement only if sender explicitly accepts it; open courier/insurance case separately. Ambiguous custody enters `RECOVERY_PENDING`; money/payout freezes while safety return/recall and sender communication continue.

### 14. Webhook disorder, authorization decline, and capture failure

Deliver authorized/captured/refunded provider events twice and in reverse order, including a stale event. Exercise: method setup cancel/timeout/failure; `METHOD_READY` guard; pending authorization cancel and timeout; late authorization success followed by mandatory void/release; auth-cancel failure; authorization decline; release failure; capture failure at verified pickup; and refund failure after capture. Assert no order/reservation/auth without `METHOD_READY`; decline returns the request `SELECTED -> PROPOSALS_READY`, releases the reservation, never contacts the merchant, and creates no refund. Every late-success void and every void/release/capture/refund failure enters the defined recovery path, freezes new money/payout actions, permits safety stop/return and sender service recovery, and retains the original idempotency key. Verify signatures, inbox append/dedupe, no regression, no duplicate effect, and balanced ledger.

### 15. Cancellation at every stage

Cancel in draft, asking, proposal, `PENDING_AUTHORIZATION`, pending confirm, packing, awaiting approval, approved, assigned, picked-up and delivered states. Assert no order/no money before selection; pending auth cancellation cancels auth and releases reservation; every later pre-pickup cancellation releases authorization with no charge; every post-pickup captured cancellation uses the exact refund cell; ambiguity enters `RECOVERY_PENDING`; money/payout freezes while safety stop/return and sender communication continue. Assert no arbitrary prep deduction and idempotent repeats.

### 16. Wrong address

Test address caught before quote, corrected after confirm, and discovered after pickup; test sender typo, address-provider/platform validation fault, and a platform outage/query-side-effect that causes a missed promise. Assert explicit re-quote/revised-promise consent, masked handling, pre-pickup release/no charge if not accepted, and post-pickup `RECOVERY_PENDING` with money/payout frozen while safety return and service recovery continue. Then assert a full refund if delivery fails; platform/address-provider fault always receives this sender-protective result. This is the explicit acceptance subcase for both platform rows in the refund matrix.

### 17. Leave-safe delivery

Test explicit leave-safe authorization at an eligible safe location, no leave-safe authorization, unsafe context, and a hospital that rejects access before and after pickup. Assert delivery succeeds unattended only for the first with proof. Before pickup, infeasible attended/hospital handoff releases authorization/reservation with no charge; after pickup/capture, unauthorized/unsafe leave or rejected hospital access enters recovery, allows safe return, and produces a full refund after reconciliation. This is the explicit acceptance subcase for the hospital row in the refund matrix.

### 18. Recipient block privacy

Seed a recipient-owned protected block before selection, after authorization, and after pickup. Assert the sender experience is indistinguishable from scenario 7: the exact configured delay, neutral “not available” copy, edit-and-resubmit-later/close fallbacks, and resubmission timing. A blocked resubmission internally stops again but produces the same delayed scenario-7 response with no block signal. Pre-selection has no money movement, pre-capture releases authorization/reservation with no charge, and post-capture enters recovery then gives a full refund. Merchant/courier see only safety stop instructions, analytics excludes block reason, and only a purpose-bound privacy role can access it. Assert the block is absent from sender export/correction/deletion and removable only by verified recipient request or overriding legal obligation.

### 19. Recipient refusal and abusive-sender suspension

Recipient refuses without explaining. Assert the same delay/copy as block, pre-capture release/no charge or post-capture full refund by stage, and no adverse recipient score. Separately simulate repeated abusive notes: moderation/risk may suspend sender with appeal while never revealing recipient action.

### 20. Fraud controls and appeal

Trigger velocity/payment/device rules before ask and after authorization. Assert appropriate pause/release, no raw risk features in UI/logs, versioned decision and reviewer, legitimate-user appeal, no duplicate capture, and workspace-scoped evidence.

### 21. Template/note moderation and unsafe item

Submit abusive note and prohibited/food-allergen-uncertain template. Assert quarantine before merchant/courier exposure, safe external copy, pre-capture authorization release/no charge or post-capture full refund by the matrix, moderation case, scoped evidence retention, no model training on content, and no unsafe override by ordinary operator.

### 22. Double actions and idempotency

Double-click select, confirm, approve, pickup, capture, cancel and refund; resend same key/payload and same key/different payload. Assert original response for exact repeat, conflict for mismatched payload, one transition/event/economic effect, and no duplicate notification.

### 23. Approval threshold boundary

Exercise just before, exactly at, and just after deadline with eligible and ineligible auto-approval (selection-time consent absent, material change, failed notice, risk hold). Assert documented boundary precedence, fake-clock determinism, consent/policy snapshot and packed-version binding, and no timer writes from a query.

### 24. Cutoff, Friday rollover and DST

Test exact merchant cutoff; Friday after-cutoff rolling to next open period; holiday closure; spring-forward nonexistent local time; fall-back duplicate local hour. Assert stored UTC deadline plus IANA zone/calendar version, no impossible promise, and deterministic display.

### 25. Merchant pause and stale stock

Pause merchant while asks/quotes exist; age stock check beyond daily freshness. Assert no new asks/quotes, existing selected orders follow explicit honor/recover policy, resumed merchant needs fresh stock, and quality metrics reflect failures without leaking sender data.

### 26. Workspace, token and analytics privacy

Create identical-looking IDs/data in two workspaces. Probe every query/command/job/export/object URL with the wrong workspace/role; reuse expired/revoked tokens; inspect logs/traces/analytics. Assert deny/not-found, no timing/content leak, short signed URLs, revoked access, and zero exact address/contact/note/photo URL/block reason/provider token/raw payload in telemetry.

## Demo order

For a concise narrative, show 1 (trust/economics), 8→9 (photo/recovery), 4 or 10 (concurrency), 18 (recipient privacy), 14 (reliability), 24 (calendar correctness), then 26 (isolation). Keep the other scenarios available as one-click seeds with recorded assertions.

## Pass criteria

Each scenario is green only when automated assertions pass and the visible experience is understandable and accessible. A screenshot alone is not proof. The suite fails on unbalanced ledger, illegal transition, cross-workspace response, query-side write, real provider call, PII telemetry, mutable quote/version, duplicate side effect, or an outcome inconsistent with the refund matrix.
