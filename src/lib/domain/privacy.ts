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
const SENSITIVE_VALUE = /@|(?:bearer|token|secret|password)|\b\d{7,}\b/i;
function safeValue(value: unknown): value is AnalyticsPrimitive {
  if (value === null || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value) && Number.isSafeInteger(value);
  return typeof value === "string" && value.length <= 64 && !SENSITIVE_VALUE.test(value);
}
export function sanitizeAnalytics(
  name: string, input: Readonly<Record<string, unknown>>,
): AnalyticsEvent | undefined {
  if (!Object.prototype.hasOwnProperty.call(ANALYTICS_SCHEMA, name)) return undefined;
  const eventName = name as AnalyticsEventName;
  const allowed = new Set<string>(ANALYTICS_SCHEMA[eventName]);
  const properties: Record<string, AnalyticsPrimitive> = {};
  for (const [key, value] of Object.entries(input)) {
    if (allowed.has(key) && safeValue(value)) properties[key] = value;
  }
  return Object.freeze({name: eventName, properties: Object.freeze(properties)});
}

export type PublicFailureCode =
  | "not_available" | "payment_not_completed" | "request_needs_review"
  | "delivery_issue" | "try_again";
const NO_MATCH = Object.freeze({
  code: "not_available" as const,
  message: "No suitable same-day option is available for this request.",
});
const PUBLIC_FAILURES = new Map<string, {readonly code: PublicFailureCode; readonly message: string}>([
  ["no_eligible_merchant", NO_MATCH],
  ["recipient_blocked", NO_MATCH],
  ["recipient_refused", NO_MATCH],
  ["repeat_refusal", NO_MATCH],
  ["template_stale", {code: "not_available", message: "That option is no longer available."}],
  ["merchant_declined", {code: "not_available", message: "The selected shop could not confirm this order."}],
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
