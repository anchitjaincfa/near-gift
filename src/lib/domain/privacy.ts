import {parseIsoInstant} from "./money";

export const ANALYTICS_SCHEMA = {
  request_started: ["occasion", "budget_bucket", "locality_bucket"],
  request_routed: ["route_code", "eligible_count"],
  offer_selected: ["offer_rank", "item_price_bucket"],
  merchant_confirmed: ["response_minutes_bucket"],
  photo_decided: ["decision", "decision_source"],
  payment_state_changed: ["from", "to", "reason_code"],
  delivery_state_changed: ["from", "to", "reason_code"],
  refund_decided: ["reason_code", "responsible_party", "amount_bucket", "manual_review"],
} as const;
export type AnalyticsEventName = keyof typeof ANALYTICS_SCHEMA;
export type AnalyticsPrimitive = string | number | boolean | null;
export interface AnalyticsEvent {
  readonly name: AnalyticsEventName;
  readonly properties: Readonly<Record<string, AnalyticsPrimitive>>;
}
const oneOf = (...values: readonly AnalyticsPrimitive[]) =>
  (value: unknown): value is AnalyticsPrimitive => values.includes(value as AnalyticsPrimitive);
const STATES = [
  "none", "authorization_pending", "authorized", "capture_pending", "captured", "voided",
  "partially_refunded", "refunded", "failed", "unassigned", "assigned", "en_route_pickup",
  "picked_up", "en_route_dropoff", "delivered", "delivery_exception", "reattempt_scheduled",
  "left_safe", "cancelled",
] as const;
const PAYMENT_STATES = ["none", "authorization_pending", "authorized", "capture_pending", "captured", "voided", "partially_refunded", "refunded", "failed"] as const;
const DELIVERY_STATES = ["unassigned", "assigned", "en_route_pickup", "picked_up", "en_route_dropoff", "delivered", "delivery_exception", "reattempt_scheduled", "left_safe", "cancelled"] as const;
const REASONS = [
  "buyer_cancel", "merchant_declined", "merchant_missed_ready_by", "photo_rejected",
  "courier_late", "courier_damaged", "wrong_address", "recipient_unavailable",
  "no_match", "platform_failure", "fraud_review", "moderation_hold",
] as const;
const MONEY_BUCKETS = ["under_25", "25-50", "50-75", "75-100", "100_plus"] as const;
const fieldValidators: Readonly<Record<string, (value: unknown) => value is AnalyticsPrimitive>> = {
  occasion: oneOf("birthday", "thank_you", "get_well"),
  budget_bucket: oneOf(...MONEY_BUCKETS),
  locality_bucket: oneOf("urban", "suburban", "rural", "other"),
  route_code: oneOf("merchant_offers", "house_pick", "no_match", "manual_review"),
  eligible_count: oneOf(0, 1, 2, 3),
  offer_rank: oneOf(1, 2, 3),
  item_price_bucket: oneOf(...MONEY_BUCKETS),
  response_minutes_bucket: oneOf("under_5", "5-15", "15-30", "30_plus"),
  decision: oneOf("approved", "rejected"),
  decision_source: oneOf("buyer", "auto"),
  from: oneOf(...STATES),
  to: oneOf(...STATES),
  reason_code: oneOf(...REASONS),
  responsible_party: oneOf("buyer", "merchant", "courier", "platform", "shared"),
  amount_bucket: oneOf(...MONEY_BUCKETS),
  manual_review: oneOf(true, false),
};
export function sanitizeAnalytics(
  name: string, input: Readonly<Record<string, unknown>>,
): AnalyticsEvent | undefined {
  if (!Object.prototype.hasOwnProperty.call(ANALYTICS_SCHEMA, name)) return undefined;
  const eventName = name as AnalyticsEventName;
  const allowed = new Set<string>(ANALYTICS_SCHEMA[eventName]);
  const properties: Record<string, AnalyticsPrimitive> = {};
  for (const [key, value] of Object.entries(input)) {
    if ((key === "from" || key === "to") && eventName === "payment_state_changed"
        && !PAYMENT_STATES.includes(value as typeof PAYMENT_STATES[number])) continue;
    if ((key === "from" || key === "to") && eventName === "delivery_state_changed"
        && !DELIVERY_STATES.includes(value as typeof DELIVERY_STATES[number])) continue;
    const validate = fieldValidators[key];
    if (allowed.has(key) && validate?.(value)) properties[key] = value;
  }
  return Object.freeze({name: eventName, properties: Object.freeze(properties)});
}

export type InternalFailureCode =
  | "no_eligible_merchant" | "recipient_blocked" | "recipient_refused" | "repeat_refusal"
  | "template_stale" | "merchant_declined" | "payment_declined" | "fraud_review"
  | "moderation_hold" | "courier_late" | "courier_damage" | "unknown";
export type PublicOutcomeCode =
  | "no_match" | "payment_not_completed" | "request_needs_review"
  | "delivery_issue" | "try_again" | "option_unavailable" | "merchant_offers" | "house_pick"
  | "accept_late" | "cancel_and_refund" | "reattempt" | "leave_safe" | "redelivery";
export interface PublicOutcome {
  readonly code: PublicOutcomeCode;
  readonly message: string;
  readonly notBefore?: string;
  readonly card: {
    readonly kind: "no_match" | "status";
    readonly actions: readonly ("edit_request" | "change_delivery_time" | "retry_payment" | "view_recovery")[];
  };
}
const NO_MATCH_FAILURES = [
  "no_eligible_merchant", "recipient_blocked", "recipient_refused", "repeat_refusal",
] as const satisfies readonly InternalFailureCode[];
export function noMatchNotBefore(receivedAt: string): string {
  return new Date(parseIsoInstant(receivedAt, "receivedAt") + 20_000).toISOString();
}
export function projectPublicOutcome(input:
  | {readonly kind: "no_match"; readonly receivedAt: string}
  | {readonly kind: "failure"; readonly code: InternalFailureCode; readonly receivedAt: string}
  | {readonly kind: "route"; readonly code: "merchant_offers" | "house_pick" | "accept_late" | "cancel_and_refund" | "reattempt" | "leave_safe" | "redelivery"; readonly message: string}
): PublicOutcome {
  if (input.kind === "no_match"
      || (input.kind === "failure" && NO_MATCH_FAILURES.includes(input.code as typeof NO_MATCH_FAILURES[number]))) {
    const notBefore = noMatchNotBefore(input.receivedAt);
    return Object.freeze({
      code: "no_match",
      message: "No suitable same-day option is available for this request.",
      notBefore,
      card: Object.freeze({
        kind: "no_match",
        actions: Object.freeze(["edit_request", "change_delivery_time"] as const),
      }),
    });
  }
  if (input.kind === "route") return Object.freeze({
    code: input.code, message: input.message,
    card: Object.freeze({kind: "status", actions: Object.freeze([])}),
  });
  const mapped: Record<Exclude<InternalFailureCode, typeof NO_MATCH_FAILURES[number]>, PublicOutcome> = {
    template_stale: {code: "option_unavailable", message: "That option is no longer available.", card: {kind: "no_match", actions: ["edit_request"]}},
    merchant_declined: {code: "option_unavailable", message: "The selected shop could not confirm this order.", card: {kind: "no_match", actions: ["edit_request"]}},
    payment_declined: {code: "payment_not_completed", message: "Payment could not be completed. Try another payment method.", card: {kind: "status", actions: ["retry_payment"]}},
    fraud_review: {code: "request_needs_review", message: "This request needs a brief review before it can continue.", card: {kind: "status", actions: []}},
    moderation_hold: {code: "request_needs_review", message: "This request needs a brief review before it can continue.", card: {kind: "status", actions: []}},
    courier_late: {code: "delivery_issue", message: "Delivery is taking longer than expected. Recovery options are available.", card: {kind: "status", actions: ["view_recovery"]}},
    courier_damage: {code: "delivery_issue", message: "There was a delivery problem. Replacement or refund options are available.", card: {kind: "status", actions: ["view_recovery"]}},
    unknown: {code: "try_again", message: "Something went wrong. Please try again.", card: {kind: "status", actions: []}},
  };
  const key = input.code as Exclude<InternalFailureCode, typeof NO_MATCH_FAILURES[number]>;
  const outcome = mapped[key];
  return Object.freeze({...outcome, card: Object.freeze({...outcome.card, actions: Object.freeze(outcome.card.actions)})});
}
export function toPublicFailure(code: InternalFailureCode, receivedAt: string): PublicOutcome {
  return projectPublicOutcome({kind: "failure", code, receivedAt});
}