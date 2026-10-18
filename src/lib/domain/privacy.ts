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
const bucket = (value: unknown): value is AnalyticsPrimitive =>
  typeof value === "string" && /^(?:under_)?\d{1,5}(?:-\d{1,5}|_plus)?$/.test(value);
const code = (value: unknown): value is AnalyticsPrimitive =>
  typeof value === "string" && /^[a-z][a-z0-9_]{0,39}$/.test(value);
const smallInt = (value: unknown): value is AnalyticsPrimitive =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100;
const validators: Readonly<Record<string, (value: unknown) => value is AnalyticsPrimitive>> = {
  occasion: oneOf("birthday", "thank_you", "get_well"),
  budget_bucket: bucket,
  locality_bucket: oneOf("urban", "suburban", "rural", "other"),
  route_code: oneOf("merchant_offers", "house_pick", "no_match", "manual_review"),
  eligible_count: smallInt,
  offer_rank: oneOf(1, 2, 3),
  item_price_bucket: bucket,
  response_minutes_bucket: bucket,
  decision: oneOf("approved", "rejected"),
  decision_source: oneOf("buyer", "auto"),
  from: code, to: code, reason_code: code,
  responsible_party: oneOf("buyer", "merchant", "courier", "platform", "shared"),
  amount_bucket: bucket,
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
    const validate = validators[key];
    if (allowed.has(key) && validate?.(value)) properties[key] = value;
  }
  return Object.freeze({name: eventName, properties: Object.freeze(properties)});
}

export type PublicFailureCode =
  | "no_match" | "payment_not_completed" | "request_needs_review"
  | "delivery_issue" | "try_again";
const NO_MATCH = Object.freeze({
  code: "no_match" as const,
  message: "No suitable same-day option is available for this request.",
});
const PUBLIC_FAILURES = new Map<string, {readonly code: PublicFailureCode; readonly message: string}>([
  ["no_eligible_merchant", NO_MATCH],
  ["recipient_blocked", NO_MATCH],
  ["recipient_refused", NO_MATCH],
  ["repeat_refusal", NO_MATCH],
  ["template_stale", {code: "no_match", message: "That option is no longer available."}],
  ["merchant_declined", {code: "no_match", message: "The selected shop could not confirm this order."}],
  ["payment_declined", {code: "payment_not_completed", message: "Payment could not be completed. Try another payment method."}],
  ["fraud_review", {code: "request_needs_review", message: "This request needs a brief review before it can continue."}],
  ["moderation_hold", {code: "request_needs_review", message: "This request needs a brief review before it can continue."}],
  ["courier_late", {code: "delivery_issue", message: "Delivery is taking longer than expected. Recovery options are available."}],
  ["courier_damage", {code: "delivery_issue", message: "There was a delivery problem. Replacement or refund options are available."}],
]);
const FALLBACK = Object.freeze({code: "try_again" as const, message: "Something went wrong. Please try again."});
export function toPublicFailure(internalCode: string): {readonly code: PublicFailureCode; readonly message: string} {
  return PUBLIC_FAILURES.get(internalCode) ?? FALLBACK;
}
