# Demo guide: 26 deterministic acceptance scenarios

## Operating rules

Use fake providers, fake identities/addresses, a dedicated workspace, and a controllable fake clock. Reset to the named seed between scenarios. Every scenario must assert UI outcome, final domain state/version, audit event, outbox/inbox behavior, ledger balance, and absence of recipient PII in logs/analytics. “Full refund” follows the refund matrix. No scenario sends a real message, dispatches a courier, or moves money.

Common happy-path seed: sender submits a birthday/thank-you/get-well request with traits, budget, fake address and latest time; three eligible shops respond from current ready-template versions; sender chooses; merchant confirms; fake authorization succeeds; packed photo is approved; courier pickup triggers fake capture; delivery completes.

## Scenarios

### 1. Happy path — merchant commission waiver

Seed merchant has 0–2 prior completed orders. Run the common path. Assert exactly three comparable proposals at most, immutable quote/version, one consumed reservation, USD 9 curation and USD 12 delivery display, 12% commission calculated but offset by waiver expense, waiver count increments only on completion, capture occurs once at pickup, balanced ledger, and completion timeline.

### 2. Happy path — post-waiver economics

Seed merchant with three completed eligible orders. Complete an order. Assert no waiver, 12% commission accrues once, merchant payable and platform/curation/delivery/tax lines reconcile to displayed snapshot, and duplicate completion cannot increment counts or entries.

### 3. Merchant decline and bounded auto-substitution

One of three shops declines. With sender pre-consent and feasible deadline, ask the next eligible merchant and replace the unavailable proposal without worsening price/latest time outside consent. Without consent, show remaining proposals. Assert bounded fan-out, neutral decline copy, no stale quote selection and no fee/commission for decline.

### 4. Last-unit reservation race

Two senders select quotes backed by one unit at nearly the same instant. Execute concurrent expected-version commands. Assert exactly one reservation is consumed/order selected; the loser receives conflict/unavailable, refreshes options, and has no authorization or duplicated stock decrement.

### 5. Merchant confirmation arrives after deadline

Advance clock past confirmation deadline, run expiry command, then deliver confirm. Assert late command cannot revive order, reservation and authorization are released/refunded, recovery state is clear, and event is audited as rejected/no-op.

### 6. Disclosed house pick

Make fewer than the desired proposals available and send to concierge. Operator offers a house pick with a real immutable quote, rationale, exact total and ETA. Assert it is visibly labeled and requires sender selection; no silent order creation or authorization.

### 7. No match

Make zone/cutoff/budget/stock yield no eligible offers. Assert no unsafe relaxation, full/no charge, clear next step, reason-coded outcome, merchant fan-out cap, and fill-rate metric.

### 8. Packed-photo material swap

Merchant packs a materially different component. Assert new packed version, prior approval invalidated, component difference disclosed, sender can accept or request repack, and courier/capture remain blocked until valid approval.

### 9. No acceptable remedy

Sender rejects the swap and merchant cannot repack by latest time. Assert cancellation, neutral full refund/release, reservation close, merchant/courier work treatment separated from sender outcome, and reasoned recovery audit.

### 10. Explicit action vs auto-approval race

At approval deadline submit sender remedy and timer auto-approval against the same version. Test both orderings. Assert one CAS winner, no later overwrite, no pickup when remedy wins, and explicit display of the committed result.

### 11. Merchant misses ready-by

Advance past accepted ready-by before packed-ready. Assert recovery queue, revised promise requires affirmative sender acceptance, full refund if latest time is infeasible/declined, and no backdated ready timestamp.

### 12. Courier late

Simulate assignment/pickup delay. Before pickup, assert cancellation/full refund when latest time becomes infeasible or an accepted revised ETA. After pickup, open delivery recovery and apply approved policy; record courier SLA without blaming merchant automatically.

### 13. Damage by custody stage

Test photo-documented damage before and after pickup. Before pickup: repack/reapprove or full refund. After pickup: full refund or accepted replacement and courier/insurance case. Assert custody evidence drives partner handling but sender recovery is prompt.

### 14. Webhook duplicate and disorder

Deliver authorized/captured/refunded provider events twice and in reverse order, including a stale event. Assert signature check, inbox append/dedupe, no state regression, one economic effect, balanced ledger, and reconciliation case only for true ambiguity.

### 15. Cancellation at every stage

Cancel in draft, asking, proposal, pending confirm, packing, awaiting approval, approved, assigned, picked-up and delivered states. Assert state-specific allowed/denied command, refund-matrix row, reservation/authorization/courier compensation behavior, no arbitrary prep deduction, and idempotent repeats.

### 16. Wrong address

Test address caught before quote, corrected after confirm, and discovered after pickup; test sender typo vs platform validation fault. Assert explicit re-quote consent where needed, masked handling, recovery after custody, and sender-protective full refund for platform error.

### 17. Leave-safe delivery

Test explicit authorization at an eligible safe location, no authorization, and unsafe/hospital context. Assert delivery succeeds only for the first with proof; otherwise courier does not leave and recovery/full-refund policy applies.

### 18. Recipient block privacy

Seed a protected recipient block. Assert asks/dispatch stop, sender receives generic unavailable/non-delivery copy and full refund, merchant/courier see only stop instructions, analytics excludes block reason, and only purpose-bound privacy role can access the restricted preference.

### 19. Recipient refusal and abusive-sender suspension

Recipient refuses without explaining. Assert same neutral full-refund sender outcome as block and no adverse recipient score. Separately simulate repeated abusive notes: moderation/risk may suspend sender with appeal while never revealing recipient action.

### 20. Fraud controls and appeal

Trigger velocity/payment/device rules before ask and after authorization. Assert appropriate pause/release, no raw risk features in UI/logs, versioned decision and reviewer, legitimate-user appeal, no duplicate capture, and workspace-scoped evidence.

### 21. Template/note moderation and unsafe item

Submit abusive note and prohibited/food-allergen-uncertain template. Assert quarantine before merchant/courier exposure, safe external copy, refund/release, moderation case, scoped evidence retention, and no unsafe override by ordinary operator.

### 22. Double actions and idempotency

Double-click select, confirm, approve, pickup, capture, cancel and refund; resend same key/payload and same key/different payload. Assert original response for exact repeat, conflict for mismatched payload, one transition/event/economic effect, and no duplicate notification.

### 23. Approval threshold boundary

Exercise just before, exactly at, and just after deadline with eligible and ineligible auto-approval (material change, failed notice, risk hold). Assert documented boundary precedence, fake-clock determinism, packed-version binding, and no timer writes from a query.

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
