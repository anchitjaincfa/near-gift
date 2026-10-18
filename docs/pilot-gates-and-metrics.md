# Pilot gates and metrics

## Two separate decisions

A reviewed demo may ship when engineering/demo gates pass. A live pilot may not ship merely because the demo passes. The live decision requires legal, tax, payments, messaging, courier, fraud, insurance, privacy, safety, accessibility, support, and unit-economics approval.

## Proposed supply cohort

Start evidence gathering with five anchor merchants (high engagement, diverse gift types, dependable ready-template operations) and up to ten curated prospects. This is a recruitment plan, not authorization to transact. Each pilot merchant must have approved terms/onboarding, location/calendar/capacity, daily stock process, at least several moderated ready templates, trained staff, support contact, and insurance/safety evidence appropriate to goods.

## Demo release gates

All are required:

- 26 deterministic scenarios pass in CI and preview; fixture reset and fake clock are stable.
- No live payment, message or courier credentials/endpoints; egress test proves provider fakes.
- State/CAS/idempotency, outbox/inbox, ledger and reconciliation invariants pass under concurrency/fault tests; authorization decline and capture failure are included.
- Horizontal/vertical RBAC and workspace isolation matrix passes for API, jobs, objects, cache, export and analytics.
- Refund matrix and recipient-owned neutral block/refusal experience are implemented consistently.
- Safety, prohibited-item/food/hospital rules, moderation, abuse handling, fraud controls and human appeal pass their P0 acceptance suites.
- Accessibility review meets WCAG 2.2 AA target for the core journey. Accessibility, safety, moderation, fraud and reconciliation are release blockers, not post-launch enhancements.
- Secret/dependency/SAST/upload/privacy telemetry scans have no unresolved critical/high issue.
- Preview is isolated, visibly labeled DEMO, synthetic-only, resettable and retention-controlled.
- Runbook, ownership, known limitations and incident/contact path are published.

## Live-pilot blocking gates

Each gate needs a named owner, dated artifact, sign-off, expiry/review trigger, and no critical open finding.

| Gate | Minimum evidence |
|---|---|
| Merchant of record / contracts | ADR-001 resolved by counsel; sender/merchant/courier terms and disclosures approved |
| Tax/accounting | Jurisdiction and marketplace-facilitator analysis; registrations; calculation/remittance/refund and gross/net accounting treatment |
| Payments | Before ADR-001 resolution: feasibility proof in a payment-provider sandbox only. After legal/tax decision: provider written fit, KYC/underwriting and sandbox certification for setup/auth/capture/release/refund/dispute/payout, reconciliation and descriptor/receipt |
| Messaging / 10DLC | Registration/use-case approval where applicable; transactional consent, opt-out, quiet hours, templates and fallback |
| Courier | Contract/API/SLA, custody/proof, prohibited items, worker/classification review, support escalation and service-zone evidence |
| Insurance | Platform, merchant, courier/product/cyber coverage and incident claim process approved |
| Fraud/chargebacks | Rules, human review/appeal, staffing, reserves/limits, chargeback evidence and loss ownership |
| Privacy/security | Data map, notices/DPA/vendor review, retention/DSR, threat test, incident/breach plan, pen test or scoped assessment |
| Recipient safety | Block/refusal flow, abusive-note moderation, safe delivery, no recipient profiling, emergency escalation |
| Food/hospital/items | Approved category and allergen handling, hospital/access policy, prohibited-goods list, training; otherwise exclude |
| Accessibility/consumer | Core WCAG validation, price/promise/refund disclosures and support accessibility |
| Operations | Support hours, merchant/courier staffing, P0/P1 exercise, rollback/pause, backup/restore and deletion replay |
| Economics | Measured contribution margin including fees, courier overage, refunds, fraud, support and waiver expense |

## Pilot constraints after approval

Recommended fail-safe shape: one geography/service zone; fixed operating hours; only approved merchants/templates/categories; daily order and per-sender caps; human operator on duty; manual review for risky cases; no alcohol/controlled/high-risk perishables; provider feature flags default off; gradual cohort; immediate global/merchant/template pause; explicit stop conditions.

## North-star and guardrails

North-star for the wedge: percentage of eligible, submitted requests that are completed on time with a sender-accepted gift and no recovery. It combines marketplace liquidity, promise accuracy, and trust without optimizing raw order volume.

Primary gates:

| Metric | Definition | Proposed demo/pilot signal |
|---|---|---|
| Eligible request fill rate | Requests receiving at least one selectable on-time quote / policy-approved eligible requests | ≥ 80% before expansion; report 3-choice rate separately |
| Three-choice rate | Requests receiving three selectable quotes within response SLA / eligible requests | Measure; do not hide with house picks |
| On-time delivery | Confirmed orders delivered by the originally accepted latest time / all merchant-confirmed orders (including cancellations, failures and recoveries) | ≥ 95% pilot target |
| Merchant confirm rate/time | Merchant confirmations / confirm asks actually delivered after the order reached normalized `AUTHORIZED`; p50/p90 from delivered-ask timestamp. Exclude undelivered outbox attempts and orders that never authorized; report those failures separately | ≥ 95%; threshold set after dry runs |
| Merchant ready-by adherence | Merchant ready by accepted promise / confirmed orders where merchant-controlled preparation remained actionable; exclude sender cancellation, recipient block/refusal, platform/payment outage, courier-only failure, and post-confirmation fraud/safety hold, but report every exclusion separately | ≥ 95% |
| Packed-photo first-pass approval | Explicit/eligible auto-approved first packed version / packed orders | Diagnostic, not a pressure target |
| Concierge burden | Orders with human intervention; minutes per completed order | Track by reason; sustained target ≤ 15% orders and declining |
| Sender recovery rate | Orders with refund/replacement/remedy / authorized orders | Segment by responsibility and stage |
| Contribution margin | Curation + gross commission + allocated delivery revenue − merchant/courier/processor/refund/fraud/support costs − platform-funded waiver expense; waived commission is calculated, credited to merchant payable and debited to platform promotion expense | Positive on mature non-waived orders before expansion; waived cohort reported separately |

Safety/quality guardrails:

- 100% neutral full-return outcome for verified recipient block/refusal—release/no charge before capture, full refund after capture—and zero disclosure of distinction/reason.
- Zero captured-without-allowed-pickup, unbalanced ledger, duplicate economic effect, cross-workspace access, or real demo-provider action.
- 100% fresh stock at ask creation and current calendar at quote/selection.
- Track damage, material substitution, no-remedy, cancellation stage, courier exception, fraud false-positive appeal, moderation hit, wrong address source, and complaints.
- Measure PII telemetry findings, access reveals, deletion SLA, security incidents, accessibility defects and notification opt-outs.

## Measurement rules

Define numerator, denominator, eligibility, exclusion, event source, owner and freshness in code/data contracts. The overall on-time delivery denominator remains all merchant-confirmed orders; only the merchant-attributable ready-by metric may exclude documented non-merchant fault, and excluded counts/reasons remain visible. Preserve immutable event/policy versions. Deduplicate by order/event, use accepted promise rather than revised/backdated promise, report both median and tails, and segment by merchant, zone, weekday/hour, occasion and waiver status without exposing recipient traits or small sensitive cohorts. House picks and operator rescues remain visible.

Do not optimize approval speed by encouraging auto-approval, fill by unsafe/stale supply, or on-time rate by moving promised times after selection. Never use recipient block/refusal as merchant or recipient quality scoring.

## Experiment and expansion rules

Before ADR-001, only payment-sandbox feasibility work is permitted; real SMS/email recipient delivery and real courier dispatch are prohibited. Initial pilot is for operational truth, not statistical proof. Pre-register major changes, keep refund/safety policy fixed during comparisons, and review qualitative failures. Expand merchants, zones, hours, occasions or categories only after two consecutive review periods meet all safety gates and primary thresholds with support capacity. Any P0, systemic ledger/capture error, recipient-safety failure, or cross-workspace leak stops the pilot.

## Weekly review pack

Funnel from eligible request through asks, quotes, selection, confirmation, approval, pickup and completion; fill/three-choice/on-time; merchant response/readiness/stale stock; courier exceptions; recovery/refunds by matrix row; concierge minutes; unit economics including waived cohort; fraud/moderation/appeals; privacy/security/accessibility; incidents and actions. Include denominators and sample size; do not publish raw recipient data.
