import {DomainError} from "./errors";
import {assertVersion, parseIsoInstant} from "./money";
import type {
  Actor, DeliveryStatus, GiftRequestStatus, MerchantAskStatus, OfferStatus,
  OrderStatus, PaymentStatus, RecoveryStatus, RefundStatus,
} from "./types";

export type TransitionTable<S extends string> = Readonly<Record<S, readonly S[]>>;
export const giftRequestTransitions: TransitionTable<GiftRequestStatus> = {
  draft: ["matching", "cancelled", "under_review"],
  matching: ["offers_ready", "house_pick", "no_match", "expired", "cancelled", "under_review"],
  offers_ready: ["selected", "house_pick", "expired", "cancelled", "under_review"],
  selected: ["offers_ready", "matching", "completed", "cancelled", "under_review"],
  house_pick: ["selected", "no_match", "cancelled", "under_review"],
  no_match: [], expired: [], cancelled: [], completed: [],
  under_review: ["matching", "no_match", "cancelled"],
};
export const merchantAskTransitions: TransitionTable<MerchantAskStatus> = {
  pending: ["offered", "declined", "expired", "cancelled"],
  offered: ["expired", "cancelled"], declined: [], expired: [], cancelled: [],
};
export const offerTransitions: TransitionTable<OfferStatus> = {
  proposed: ["selected", "expired", "withdrawn", "superseded"],
  selected: ["merchant_confirmed", "merchant_declined", "expired", "superseded"],
  merchant_confirmed: [], merchant_declined: [], expired: [], withdrawn: [], superseded: [],
};
export const orderTransitions: TransitionTable<OrderStatus> = {
  awaiting_merchant_confirmation: ["confirmed", "cancelled", "recovery"],
  confirmed: ["awaiting_photo", "cancelled", "recovery"],
  awaiting_photo: ["awaiting_approval", "cancelled", "recovery"],
  awaiting_approval: ["approved", "awaiting_photo", "cancelled", "recovery"],
  approved: ["courier_assigned", "cancelled", "recovery"],
  courier_assigned: ["picked_up", "cancelled", "recovery"],
  picked_up: ["delivered", "recovery"],
  delivered: ["recovery"],
  cancelled: [],
  // Every replacement must pass through a new photo; recovery can never jump to dispatch/delivery.
  recovery: ["awaiting_photo", "cancelled"],
};
export const paymentTransitions: TransitionTable<PaymentStatus> = {
  none: ["authorization_pending"],
  authorization_pending: ["authorized", "failed"],
  authorized: ["capture_pending", "voided", "failed"],
  capture_pending: ["captured", "authorized", "failed"],
  captured: ["partially_refunded", "refunded"],
  voided: [], partially_refunded: ["partially_refunded", "refunded"],
  refunded: [], failed: ["authorization_pending"],
};
export const deliveryTransitions: TransitionTable<DeliveryStatus> = {
  unassigned: ["assigned", "cancelled"],
  assigned: ["unassigned", "en_route_pickup", "cancelled", "delivery_exception"],
  en_route_pickup: ["picked_up", "delivery_exception", "cancelled"],
  picked_up: ["en_route_dropoff", "delivery_exception"],
  en_route_dropoff: ["delivered", "left_safe", "delivery_exception"],
  delivered: ["delivery_exception"],
  delivery_exception: ["reattempt_scheduled", "cancelled"],
  // A reattempt returns to assignment/pickup; it cannot skip to dropoff.
  reattempt_scheduled: ["assigned", "cancelled"],
  left_safe: ["delivery_exception"],
  cancelled: [],
};
export const refundTransitions: TransitionTable<RefundStatus> = {
  requested: ["approved", "rejected"], approved: ["processing"], rejected: [],
  processing: ["succeeded", "failed"], succeeded: [], failed: ["processing"],
};
export const recoveryTransitions: TransitionTable<RecoveryStatus> = {
  opened: ["investigating", "closed"], investigating: ["remedy_offered", "closed"],
  remedy_offered: ["accepted", "investigating", "closed"], accepted: ["resolved"],
  resolved: ["closed"], closed: [],
};

export class InvalidTransitionError<S extends string> extends Error {
  constructor(readonly entity: string, readonly from: S, readonly to: S) {
    super(`Invalid ${entity} transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}
export function canTransition<S extends string>(table: TransitionTable<S>, from: S, to: S): boolean {
  return table[from].includes(to);
}
export function transition<S extends string>(
  entity: string, table: TransitionTable<S>, from: S, to: S,
): S {
  if (!canTransition(table, from, to)) throw new InvalidTransitionError(entity, from, to);
  return to;
}

export interface EventEnvelope {
  readonly eventId: string;
  readonly entityVersion: number;
  readonly occurredAt: string;
}
export type EventDecision =
  | {readonly kind: "apply"; readonly expectedCurrentVersion: number; readonly nextVersion: number}
  | {readonly kind: "duplicate" | "stale" | "gap"; readonly currentVersion: number};

export function decideEvent(
  currentVersion: number, processedEventIds: ReadonlySet<string>, event: EventEnvelope,
): EventDecision {
  if (!Number.isSafeInteger(currentVersion) || currentVersion < 0) throw new DomainError("entity_invariant_failed", "currentVersion");
  assertVersion(event.entityVersion, "event.entityVersion");
  parseIsoInstant(event.occurredAt, "event.occurredAt");
  if (processedEventIds.has(event.eventId)) return {kind: "duplicate", currentVersion};
  if (event.entityVersion <= currentVersion) return {kind: "stale", currentVersion};
  if (event.entityVersion > currentVersion + 1) return {kind: "gap", currentVersion};
  return {kind: "apply", expectedCurrentVersion: currentVersion, nextVersion: event.entityVersion};
}
export function compareAndSetVersion(currentVersion: number, decision: EventDecision): number {
  if (decision.kind !== "apply" || currentVersion !== decision.expectedCurrentVersion) {
    throw new DomainError("version_conflict");
  }
  return decision.nextVersion;
}

export type CancellationStage = "before_selection" | "before_confirmation" | "before_pickup" | "after_pickup";
const cancellationActors: Readonly<Record<CancellationStage, readonly Actor[]>> = {
  before_selection: ["buyer", "platform", "system"],
  before_confirmation: ["buyer", "merchant", "platform", "system"],
  before_pickup: ["buyer", "merchant", "platform", "system"],
  after_pickup: ["platform"],
};
export function mayCancel(stage: CancellationStage, actor: Actor): boolean {
  return cancellationActors[stage].includes(actor);
}
export function decideFirstWrite<T extends string>(
  current: T | undefined, incoming: T,
): {readonly accepted: boolean; readonly value: T} {
  return current === undefined
    ? {accepted: true, value: incoming}
    : {accepted: false, value: current};
}