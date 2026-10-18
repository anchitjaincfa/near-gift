import type {DeliveryStatus, GiftRequestStatus, OrderStatus, PaymentStatus} from "./types";

export type PhotoDecision = "approved" | "rejected";
export interface TimedDecision {
  readonly decision: PhotoDecision;
  readonly source: "buyer" | "auto";
  readonly decidedAt: string;
  readonly version: number;
}
export type PhotoDecisionResult =
  | {readonly accepted: false; readonly value: TimedDecision; readonly reason: "already_decided" | "deadline_elapsed" | "invalid_auto_decision"}
  | {readonly accepted: true; readonly expectedCurrentVersion: number; readonly value: TimedDecision};

export function decidePhoto(
  current: TimedDecision | undefined,
  currentVersion: number,
  incoming: Omit<TimedDecision, "version">,
  deadlineIso: string,
): PhotoDecisionResult {
  if (current) return {accepted: false, value: current, reason: "already_decided"};
  const at = Date.parse(incoming.decidedAt);
  const deadline = Date.parse(deadlineIso);
  if (!Number.isFinite(at) || !Number.isFinite(deadline)) throw new RangeError("timestamps must be ISO-8601");
  if (incoming.source === "auto" && (incoming.decision !== "approved" || at < deadline)) {
    return {
      accepted: false, reason: "invalid_auto_decision",
      value: Object.freeze({decision: "approved", source: "auto", decidedAt: deadlineIso, version: currentVersion + 1}),
    };
  }
  if (incoming.source === "buyer" && at >= deadline) {
    return {
      accepted: false, reason: "deadline_elapsed",
      value: Object.freeze({decision: "approved", source: "auto", decidedAt: deadlineIso, version: currentVersion + 1}),
    };
  }
  return {
    accepted: true, expectedCurrentVersion: currentVersion,
    value: Object.freeze({...incoming, version: currentVersion + 1}),
  };
}
export function autoApprovePhoto(
  current: TimedDecision | undefined, currentVersion: number, nowIso: string, deadlineIso: string,
): TimedDecision | undefined {
  if (current) return current;
  const now = Date.parse(nowIso);
  const deadline = Date.parse(deadlineIso);
  if (!Number.isFinite(now) || !Number.isFinite(deadline)) throw new RangeError("timestamps must be ISO-8601");
  return now >= deadline
    ? Object.freeze({decision: "approved", source: "auto", decidedAt: deadlineIso, version: currentVersion + 1})
    : undefined;
}

export type ReadyByDecision =
  | {readonly route: "accept_late"; readonly newReadyBy: string}
  | {readonly route: "cancel_and_refund"};
export function decideMissedReadyBy(
  choice: "accept_late" | "cancel", newReadyBy?: string, latestAcceptableAt?: string,
): ReadyByDecision {
  if (choice === "cancel") return {route: "cancel_and_refund"};
  const proposed = Date.parse(newReadyBy ?? "");
  const latest = latestAcceptableAt ? Date.parse(latestAcceptableAt) : undefined;
  if (!Number.isFinite(proposed)
      || (latest !== undefined && (!Number.isFinite(latest) || proposed > latest))) {
    throw new RangeError("newReadyBy must be valid and no later than latestAcceptableAt");
  }
  return {route: "accept_late", newReadyBy: newReadyBy!};
}

export type SafetyDecision =
  | {readonly route: "allow" | "review"}
  | {readonly route: "no_match"; readonly notBefore: string};
export function assessRequestSafety(input: {
  readonly recipientBlocked: boolean;
  readonly priorRefusals: number;
  readonly fraudScore: number;
  readonly moderationFlag: boolean;
  readonly receivedAt: string;
}): SafetyDecision {
  const receivedAt = Date.parse(input.receivedAt);
  if (!Number.isFinite(receivedAt)) throw new RangeError("receivedAt must be ISO-8601");
  if (!Number.isFinite(input.fraudScore) || input.fraudScore < 0 || input.fraudScore > 1
      || !Number.isSafeInteger(input.priorRefusals) || input.priorRefusals < 0) return {route: "review"};
  if (input.recipientBlocked || input.priorRefusals >= 2) {
    return {route: "no_match", notBefore: new Date(receivedAt + 20_000).toISOString()};
  }
  if (input.moderationFlag || input.fraudScore >= 0.8) return {route: "review"};
  return {route: "allow"};
}

const CAPTURE_REQUESTS: readonly GiftRequestStatus[] = ["selected", "completed"];
const CAPTURE_ORDERS: readonly OrderStatus[] = ["picked_up", "delivered"];
const POST_PICKUP: readonly DeliveryStatus[] = ["picked_up", "en_route_dropoff", "delivered", "left_safe"];
export function captureAllowed(
  deliveryState: DeliveryStatus, paymentState: PaymentStatus,
  requestStatus: GiftRequestStatus, orderStatus: OrderStatus,
): boolean {
  return POST_PICKUP.includes(deliveryState)
    && paymentState === "authorized"
    && CAPTURE_REQUESTS.includes(requestStatus)
    && CAPTURE_ORDERS.includes(orderStatus);
}
export function dispatchAllowed(
  orderStatus: OrderStatus, photoDecision: TimedDecision | undefined,
  paymentStatus: PaymentStatus, requestStatus: GiftRequestStatus,
): boolean {
  return orderStatus === "approved"
    && photoDecision?.decision === "approved"
    && paymentStatus === "authorized"
    && requestStatus === "selected";
}
export function pickupAllowed(
  orderStatus: OrderStatus, deliveryStatus: DeliveryStatus,
  paymentStatus: PaymentStatus, requestStatus: GiftRequestStatus,
): boolean {
  return orderStatus === "courier_assigned"
    && deliveryStatus === "en_route_pickup"
    && paymentStatus === "authorized"
    && requestStatus === "selected";
}
