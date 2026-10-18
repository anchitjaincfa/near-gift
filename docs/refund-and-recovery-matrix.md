# Refund and recovery matrix

Status: demo policy specification. It is not legal advice and must be reviewed against merchant, courier, processor, tax, and consumer-protection obligations before a live pilot.

## Pricing terms

The displayed total itemizes merchandise, USD 9 curation fee, USD 12 delivery fee, estimated tax, and discounts. The 12% merchant commission is normally merchant-side and does not silently increase the sender total. The first three completed orders per merchant waive that commission. A refund is issued to the original payment method in live designs; demo mode records fake ledger entries only.

“Full refund” below means all sender-paid merchandise, curation, delivery, and associated tax. “Merchandise refund” means merchandise and its associated tax. No policy outcome bills the recipient.

## Matrix

| Event / responsible condition | Before merchant confirms | Confirmed, not packed | Packed, before approval | Approved, before pickup | After pickup | Default sender outcome | Merchant/courier treatment | Required evidence / next action |
|---|---:|---:|---:|---:|---|---|---|---|
| Sender changes mind | Release authorization; full/no charge | Full refund; consider documented nonrecoverable prep only after counsel | Policy review; disclose any allowed prep deduction before action | Delivery may be cancelable; policy review | Usually delivery continues unless safe intercept | Demo defaults full before packing; later stages escalate | Never invent a deduction; compensate completed work per contract | Sender command, timestamp, state/version, prep facts |
| Merchant declines / fails confirm deadline | Full | Full | N/A | N/A | N/A | Full refund; auto-substitute only with sender pre-consent and within deadline | No commission/order count; reliability metric | Ask/confirm timestamps, calendar and stock snapshot |
| Stock race / reservation lost | Full | Full | N/A | N/A | N/A | Full; offer new proposals without automatic price increase | Correct inventory; reliability review | Reservation/CAS log |
| No match / house pick rejected | Full/no authorization | N/A | N/A | N/A | N/A | Full; curation fee is not kept when service cannot produce accepted choice | No merchant effect | Eligibility trace without sensitive traits |
| Material packed-photo mismatch/substitution | N/A | N/A | Repack or full refund if no accepted remedy | Approval must be superseded when changed | If discovered after pickup, full refund/replacement review | Sender chooses disclosed remedy; no silent substitution | Merchant may bear waste/service cost per contract | Both photo versions, component diff, approval version |
| Sender does not review packed photo by deadline | N/A | N/A | Auto-approve only when notice, eligibility, and unchanged version are proven | Continue | Continue | Standard fulfillment; if policy conditions missing, pause for operator | Normal | Notice attempts, approval deadline, policy/version |
| No acceptable remedy after photo review | N/A | N/A | Full refund | Full if merchant changed after approval | Full/replacement review | Full | Merchant contract determines compensation | Remedy thread/action reasons |
| Merchant misses ready-by | N/A | Full if latest time infeasible | Full or sender accepts revised ETA | Full or sender accepts revised ETA | N/A | Sender controls materially later promise; curation fee refunded if order fails | Merchant/courier compensation per fault evidence | Original/revised promise and sender decision |
| Courier late before pickup | N/A | N/A | N/A | Full if latest time infeasible or sender may accept | N/A | Full when service promise cannot be met | Courier fee treatment per SLA; merchant not blamed | Assignment/arrival timestamps |
| Courier late after pickup | N/A | N/A | N/A | N/A | Full or partial only under approved lateness tiers; demo escalates | Preserve gift safety; offer replacement when relevant | SLA/insurance claim | GPS/provider events, safe handling, delivery time |
| Gift damaged before pickup | N/A | Repack or full | Repack/reapprove or full | Repack/reapprove or full | N/A | Full if no timely accepted replacement | Merchant investigation, no automatic blame | Packed photos, handoff evidence |
| Gift damaged after pickup | N/A | N/A | N/A | N/A | Full or accepted replacement | Full by default in demo | Courier/insurance recovery is separate from sender refund | Pickup/drop-off proof and photos |
| Payment authorization declined | No capture; retry/alternate method | N/A | N/A | N/A | N/A | No charge; reservation released on deadline | No fee/commission | Normalized decline category; no raw sensitive details |
| Capture fails at pickup | N/A | N/A | N/A | Pause pickup if safe; recovery | If custody transferred, urgent operator recovery | Do not double charge; resolve service independently | Merchant/courier payables held/reconciled | Provider events, custody time, reconciliation case |
| Duplicate/out-of-order webhook | No duplicate effect | Same | Same | Same | Same | Outcome determined by authoritative state, not arrival order | None unless reconciled | Provider ID, signature, payload hash, dedupe result |
| Wrong/incomplete address supplied by sender | Validate/correct | Correct before packing | Correct/requote with consent | Requote/cancel under policy | Delivery exception; operator review | Demo does not auto-penalize; disclose any future re-delivery price before consent | Merchant protected for completed work; courier treatment per contract | Address validation, sender confirmation, courier event |
| Platform/address provider error | Full | Full | Full or accepted correction | Full or accepted correction | Full/replacement review | Full | Platform absorbs; do not blame sender/merchant | Provider trace, incident link |
| Leave-safe authorized, correctly executed | N/A | N/A | N/A | N/A | Completed unless damage/noncompliance evidence | No refund solely for unattended delivery | Normal | Sender authorization, location eligibility, proof |
| Leave-safe not authorized or unsafe | N/A | N/A | N/A | N/A | Full/replacement review | Full by default in demo | Courier/service review | Proof, policy and authorization state |
| Recipient refuses gift | N/A | N/A | N/A | N/A | Stop/return safely | **Neutral full refund** | Contractual return/waste compensation; no recipient fault label | Minimal refusal event; no reason required |
| Recipient blocks sender/delivery | Stop; full | Stop; full | Stop; full | Stop; full | Stop/return safely; full | **Neutral full refund at every stage** | Compensate completed work separately; never expose block to sender as recipient accusation | Restricted block record; generic sender message |
| Fraud/risk block | Release/no capture | Pause/release | Pause/release | Pause | Recovery | Per risk policy; legitimate sender gets neutral message and appeal | Hold payouts only under approved policy | Risk decision/version, reviewer, appeal |
| Unsafe/prohibited/moderated item | Full | Full | Full | Full | Stop/return and full | Full; safety dominates | Merchant moderation action, contract review | Moderation category; minimize sensitive content |
| Hospital rejects/access unavailable | Full if known pre-confirm | Sender chooses reroute/cancel | Sender chooses reroute/cancel | Sender chooses reroute/cancel | Delivery exception; full in demo if no safe reroute | Full when no accepted alternative | Do not represent hospital access as guaranteed | Facility policy/check, contact attempts |
| Food/allergen safety uncertainty | Block before ask | Cancel/full | Cancel/full | Cancel/full | Stop/recall/full | Full | Suspend item pending review | Template version, disclosures, incident |
| Platform outage causes missed promise | Full | Full | Full | Full | Full/accepted recovery | Full by default | Platform absorbs | Incident ID and timeline |

## Encoded precedence

1. Safety, recipient block/refusal, legal hold, and privacy obligations override fulfillment convenience.
2. A recipient block or refusal always yields the same neutral sender-facing full-refund outcome. Do not reveal which one occurred or create adverse recipient scoring.
3. An unaccepted material substitution invalidates approval and cannot be delivered.
4. If NearGift, merchant, or courier cannot meet the accepted latest time, the sender must affirm a revised promise; silence is not consent.
5. Provider/courier/merchant liability is separate from prompt sender recovery. Do not delay an undisputed sender refund while partners allocate fault.
6. The stricter/more sender-protective row controls when events overlap, unless law requires more.
7. Operators cannot type arbitrary refund amounts without a policy row, bounded calculation, permission, and reason. Exceptional overrides require dual control.

## Cancellation implementation

Cancellation is a command, not a flag. It atomically verifies state/version, stops or compensates pending jobs, releases reservations/authorizations as appropriate, creates recovery/refund ledger intent, writes audit and outbox events, and returns the policy row applied. If an external action cannot be reversed, the order enters `RECOVERY_PENDING`; the API never falsely reports a completed refund.

## Preparation-cost rule

The demo gives a full refund when the service fails and defaults to full refund for sender cancellation before packing. Any future nonrecoverable preparation deduction must be affirmatively disclosed before purchase, lawful, objectively evidenced, capped, consistently encoded, and approved by counsel. It may not apply to merchant/platform failure, safety issues, recipient block/refusal, or a material undisclosed substitution.

## Race rules

- Cancel vs confirm/pickup: only one expected-version transition wins; losing action refreshes state and applies the correct later-stage policy.
- Explicit approval/remedy vs auto-approval: one packed-version CAS wins; auto-approval is ineligible after any remedy command is accepted.
- Refund vs provider success: ledger idempotency prevents duplicate refund; reconciliation handles a late provider event.
- Capture vs pickup cancellation: custody event and capture request share a coordinated command/outbox boundary; ambiguous outcomes enter recovery.

## Operator evidence checklist

Order/workspace ID; current and expected versions; pricing/policy versions; quote/template versions; reservation; merchant promise; packed version/approval; courier custody timeline; payment projection and provider event IDs; ledger balance; notices; consent; reason code; related incident. Views mask recipient details unless a purpose-bound reveal is necessary.
