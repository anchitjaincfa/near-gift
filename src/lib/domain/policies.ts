import {DomainError} from "./errors";
import {assertVersion, parseIsoInstant} from "./money";
import {noMatchNotBefore} from "./privacy";
import type {
  DeliveryStatus, GiftRequestStatus, OrderId, OrderStatus, PaymentStatus,
} from "./types";

export type PhotoDecision = "approved" | "rejected";
export interface FulfillmentAttempt {
  readonly orderId: OrderId;
  readonly attempt: number;
  readonly kind: "initial" | "replacement" | "reattempt";
  readonly photoRef: string;
}
export interface TimedDecision {
  readonly orderId: OrderId;
  readonly attempt: number;
  readonly kind: FulfillmentAttempt["kind"];
  readonly photoRef: string;
  readonly decision: PhotoDecision;
  readonly source: "buyer" | "auto";
  readonly decidedAt: string;
  readonly version: number;
}
export type PhotoDecisionResult =
  | {readonly accepted: false; readonly value: TimedDecision; readonly reason: "already_decided" | "deadline_elapsed" | "invalid_auto_decision" | "attempt_mismatch"}
  | {readonly accepted: true; readonly expectedCurrentVersion: number; readonly value: TimedDecision};

function validAttempt(attempt: FulfillmentAttempt): boolean {
  return typeof attempt.orderId === "string" && attempt.orderId.length > 0
    && Number.isSafeInteger(attempt.attempt) && attempt.attempt > 0
    && typeof attempt.photoRef === "string" && /^photo_[a-zA-Z0-9_-]{1,80}$/.test(attempt.photoRef);
}
function sameAttempt(decision: TimedDecision, attempt: FulfillmentAttempt): boolean {
  return decision.orderId === attempt.orderId && decision.attempt === attempt.attempt
    && decision.kind === attempt.kind && decision.photoRef === attempt.photoRef;
}
export function decidePhoto(
  current: TimedDecision | undefined,
  currentVersion: number,
  attempt: FulfillmentAttempt,
  incoming: {readonly decision: PhotoDecision; readonly source: "buyer" | "auto"; readonly decidedAt: string},
  deadlineIso: string,
): PhotoDecisionResult {
  assertVersion(currentVersion, "currentVersion");
  if (!validAttempt(attempt) || !["approved", "rejected"].includes(incoming.decision)
      || !["buyer", "auto"].includes(incoming.source)) {
    throw new DomainError("entity_invariant_failed", "invalid photo attempt or decision");
  }
  if (current) {
    return sameAttempt(current, attempt)
      ? {accepted: false, value: current, reason: "already_decided"}
      : {accepted: false, value: current, reason: "attempt_mismatch"};
  }
  const at = parseIsoInstant(incoming.decidedAt, "decidedAt");
  const deadline = parseIsoInstant(deadlineIso, "deadlineIso");
  const autoApproval: TimedDecision = Object.freeze({
    ...attempt, decision: "approved", source: "auto",
    decidedAt: deadlineIso, version: currentVersion + 1,
  });
  if (incoming.source === "auto" && (incoming.decision !== "approved" || at < deadline)) {
    return {accepted: false, reason: "invalid_auto_decision", value: autoApproval};
  }
  if (incoming.source === "buyer" && at >= deadline) {
    return {accepted: false, reason: "deadline_elapsed", value: autoApproval};
  }
  return {
    accepted: true, expectedCurrentVersion: currentVersion,
    value: Object.freeze({
      orderId: attempt.orderId, attempt: attempt.attempt, kind: attempt.kind,
      photoRef: attempt.photoRef, decision: incoming.decision, source: incoming.source,
      decidedAt: incoming.decidedAt, version: currentVersion + 1,
    }),
  };
}
export function autoApprovePhoto(
  current: TimedDecision | undefined, currentVersion: number,
  attempt: FulfillmentAttempt, nowIso: string, deadlineIso: string,
): TimedDecision | undefined {
  if (current) {
    if (!sameAttempt(current, attempt)) throw new DomainError("entity_invariant_failed", "current photo decision does not match attempt");
    return current;
  }
  assertVersion(currentVersion, "currentVersion");
  if (!validAttempt(attempt)) throw new DomainError("entity_invariant_failed", "invalid photo attempt");
  const now = parseIsoInstant(nowIso, "nowIso");
  const deadline = parseIsoInstant(deadlineIso, "deadlineIso");
  return now >= deadline
    ? Object.freeze({...attempt, decision: "approved", source: "auto", decidedAt: deadlineIso, version: currentVersion + 1})
    : undefined;
}

export type ReadyByDecision =
  | {readonly route: "accept_late"; readonly newReadyBy: string}
  | {readonly route: "cancel_and_refund"};
export function decideMissedReadyBy(
  choice: "accept_late" | "cancel", nowIso: string,
  newReadyBy?: string, latestAcceptableAt?: string,
): ReadyByDecision {
  if (choice === "cancel") return {route: "cancel_and_refund"};
  const now = parseIsoInstant(nowIso, "nowIso");
  const proposed = parseIsoInstant(newReadyBy ?? "", "newReadyBy");
  const latest = latestAcceptableAt ? parseIsoInstant(latestAcceptableAt, "latestAcceptableAt") : undefined;
  if (proposed <= now || (latest !== undefined && proposed > latest)) {
    throw new DomainError("entity_invariant_failed", "newReadyBy must be future and no later than latestAcceptableAt");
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
  parseIsoInstant(input.receivedAt, "receivedAt");
  if (!Number.isFinite(input.fraudScore) || input.fraudScore < 0 || input.fraudScore > 1
      || !Number.isSafeInteger(input.priorRefusals) || input.priorRefusals < 0) return {route: "review"};
  // Review signals take priority, so cross-signal requests never disclose block/refusal state.
  if (input.moderationFlag || input.fraudScore >= 0.8) return {route: "review"};
  if (input.recipientBlocked || input.priorRefusals >= 2) {
    return {route: "no_match", notBefore: noMatchNotBefore(input.receivedAt)};
  }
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
function attemptPaymentAllowed(kind: FulfillmentAttempt["kind"], payment: PaymentStatus): boolean {
  return kind === "initial"
    ? payment === "authorized"
    : payment === "captured" || payment === "partially_refunded";
}
function attemptRequestAllowed(kind: FulfillmentAttempt["kind"], request: GiftRequestStatus): boolean {
  return kind === "initial" ? request === "selected" : request === "selected" || request === "completed";
}
function photoMatches(attempt: FulfillmentAttempt, photo: TimedDecision | undefined): boolean {
  return photo?.decision === "approved"
    && photo.orderId === attempt.orderId
    && photo.attempt === attempt.attempt
    && photo.kind === attempt.kind
    && photo.photoRef === attempt.photoRef;
}
export function dispatchAllowed(input: {
  readonly attempt: FulfillmentAttempt;
  readonly orderStatus: OrderStatus;
  readonly photoDecision: TimedDecision | undefined;
  readonly paymentStatus: PaymentStatus;
  readonly requestStatus: GiftRequestStatus;
}): boolean {
  return validAttempt(input.attempt)
    && input.orderStatus === "approved"
    && photoMatches(input.attempt, input.photoDecision)
    && attemptPaymentAllowed(input.attempt.kind, input.paymentStatus)
    && attemptRequestAllowed(input.attempt.kind, input.requestStatus);
}
export function pickupAllowed(input: {
  readonly attempt: FulfillmentAttempt;
  readonly orderStatus: OrderStatus;
  readonly deliveryStatus: DeliveryStatus;
  readonly photoDecision: TimedDecision | undefined;
  readonly paymentStatus: PaymentStatus;
  readonly requestStatus: GiftRequestStatus;
}): boolean {
  return validAttempt(input.attempt)
    && input.orderStatus === "courier_assigned"
    && input.deliveryStatus === "en_route_pickup"
    && photoMatches(input.attempt, input.photoDecision)
    && attemptPaymentAllowed(input.attempt.kind, input.paymentStatus)
    && attemptRequestAllowed(input.attempt.kind, input.requestStatus);
}