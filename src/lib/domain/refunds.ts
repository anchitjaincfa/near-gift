import {assertCents, type Quote} from "./money";
import type {
  Actor, DeliveryStatus, GiftRequestStatus, OrderStatus, Payment, PaymentStatus,
  QuoteId, Refund, ResponsibleParty,
} from "./types";

export const MANUAL_REFUND_THRESHOLD_CENTS = 20_000;
export type RefundCause =
  | "buyer_cancel_before_selection" | "buyer_cancel_before_confirmation"
  | "buyer_cancel_before_pickup" | "buyer_cancel_after_pickup"
  | "merchant_declined" | "merchant_missed_ready_by" | "merchant_wrong_or_damaged"
  | "photo_rejected_no_remedy" | "courier_late" | "courier_damaged"
  | "wrong_address" | "recipient_unavailable" | "no_match"
  | "platform_failure" | "fraud_rejected";
export type RefundRemedy =
  | "none" | "void_authorization" | "refund_capture" | "partial_refund"
  | "partial_capture" | "defer_until_settled" | "reattempt" | "redelivery";
export interface RefundDecision {
  readonly quoteId: QuoteId;
  readonly refundable: boolean;
  readonly amountCents: number;
  readonly itemRefundCents: number;
  readonly curationRefundCents: number;
  readonly deliveryRefundCents: number;
  readonly responsibleParty: ResponsibleParty;
  readonly requiresManualApproval: boolean;
  readonly remedy: RefundRemedy;
  readonly reasonCode: RefundCause;
}
export interface RefundInput {
  readonly cause: RefundCause;
  readonly quote: Quote;
  readonly paymentStatus: PaymentStatus;
  readonly damageResolution?: "redelivery" | "refund";
}
function isCaptured(status: PaymentStatus): boolean {
  return status === "captured" || status === "partially_refunded";
}
function fullSettlement(status: PaymentStatus): RefundRemedy {
  if (status === "authorized") return "void_authorization";
  if (isCaptured(status)) return "refund_capture";
  if (status === "voided" || status === "refunded" || status === "failed") return "none";
  return "defer_until_settled";
}
export function decideRefund(input: RefundInput): RefundDecision {
  const {quote} = input;
  const item = assertCents(quote.itemSubtotalCents, "quote.itemSubtotalCents");
  const result = (
    itemRefundCents: number, curationRefundCents: number, deliveryRefundCents: number,
    responsibleParty: ResponsibleParty, remedy: RefundRemedy,
  ): RefundDecision => {
    const amountCents = itemRefundCents + curationRefundCents + deliveryRefundCents;
    return Object.freeze({
      quoteId: quote.id,
      refundable: isCaptured(input.paymentStatus) && amountCents > 0,
      amountCents, itemRefundCents, curationRefundCents, deliveryRefundCents,
      responsibleParty,
      requiresManualApproval: isCaptured(input.paymentStatus)
        && amountCents >= MANUAL_REFUND_THRESHOLD_CENTS,
      remedy, reasonCode: input.cause,
    });
  };
  const full = (): RefundDecision => result(
    item, quote.curationFeeCents, quote.deliveryFeeCents,
    input.cause.startsWith("merchant_") ? "merchant" : "platform",
    fullSettlement(input.paymentStatus),
  );
  switch (input.cause) {
    case "buyer_cancel_before_selection":
    case "buyer_cancel_before_confirmation":
    case "buyer_cancel_before_pickup":
      return result(
        item, quote.curationFeeCents, quote.deliveryFeeCents, "buyer",
        fullSettlement(input.paymentStatus),
      );
    case "buyer_cancel_after_pickup":
      return result(0, 0, 0, "buyer", "none");
    case "merchant_declined":
    case "merchant_missed_ready_by":
    case "merchant_wrong_or_damaged":
    case "photo_rejected_no_remedy":
    case "no_match":
    case "platform_failure":
    case "fraud_rejected":
      return full();
    case "courier_late":
      return result(
        0, 0, quote.deliveryFeeCents, "courier",
        input.paymentStatus === "authorized"
          ? "partial_capture"
          : isCaptured(input.paymentStatus) ? "partial_refund" : "defer_until_settled",
      );
    case "courier_damaged":
      return input.damageResolution === "refund"
        ? result(item, quote.curationFeeCents, quote.deliveryFeeCents, "courier", fullSettlement(input.paymentStatus))
        : result(0, 0, 0, "courier", "redelivery");
    case "wrong_address":
    case "recipient_unavailable":
      return result(0, 0, 0, "buyer", "reattempt");
  }
}
export function mayApproveRefund(decision: RefundDecision, actor: Actor): boolean {
  return !decision.requiresManualApproval || actor === "platform";
}

export function cancellationRefundCause(input: {
  readonly requestStatus: GiftRequestStatus;
  readonly orderStatus?: OrderStatus;
  readonly deliveryStatus?: DeliveryStatus;
  readonly pickupOccurred?: boolean;
}): RefundCause {
  if (["draft", "matching", "offers_ready", "house_pick"].includes(input.requestStatus)) return "buyer_cancel_before_selection";
  if (!input.orderStatus) return "buyer_cancel_before_confirmation";
  if (input.orderStatus === "awaiting_merchant_confirmation") return "buyer_cancel_before_confirmation";
  if (input.pickupOccurred === false) return "buyer_cancel_before_pickup";
  const postPickupDelivery: readonly DeliveryStatus[] = [
    "picked_up", "en_route_dropoff", "delivered", "left_safe",
  ];
  if (input.pickupOccurred
      || input.orderStatus === "picked_up" || input.orderStatus === "delivered"
      || (input.deliveryStatus && postPickupDelivery.includes(input.deliveryStatus))
      || (input.orderStatus === "recovery" && input.deliveryStatus === "delivery_exception")
      || (input.orderStatus === "recovery" && input.deliveryStatus === "reattempt_scheduled")) {
    return "buyer_cancel_after_pickup";
  }
  return "buyer_cancel_before_pickup";
}

export interface SettlementRecord {
  readonly idempotencyKey: string;
  readonly paymentId: Payment["id"];
  readonly quoteId: QuoteId;
  readonly amountCents: number;
  readonly kind: "void" | "capture_adjustment";
}
export type RefundApplication =
  | {readonly kind: "duplicate"; readonly settlement: Refund | SettlementRecord}
  | {readonly kind: "conflict"; readonly reason: "idempotency_key_reused"}
  | {readonly kind: "deferred"; readonly reason: "payment_not_settled"}
  | {readonly kind: "rejected"; readonly reason: "empty_idempotency_key" | "quote_mismatch" | "exceeds_captured_balance" | "manual_approval_required" | "no_monetary_settlement" | "payment_not_voidable"}
  | {readonly kind: "void"; readonly amountCents: number; readonly expectedPaymentVersion: number}
  | {readonly kind: "capture_adjustment"; readonly captureCents: number; readonly creditCents: number; readonly expectedPaymentVersion: number}
  | {readonly kind: "create"; readonly amountCents: number; readonly nextRefundedCents: number; readonly expectedPaymentVersion: number};

export function decideRefundApplication(input: {
  readonly payment: Payment;
  readonly decision: RefundDecision;
  readonly idempotencyKey: string;
  readonly existingRefunds: readonly Refund[];
  readonly existingSettlements: readonly SettlementRecord[];
  readonly approvedBy?: Actor;
}): RefundApplication {
  if (!/^idem_[a-zA-Z0-9_-]{4,100}$/.test(input.idempotencyKey)) {
    return {kind: "rejected", reason: "empty_idempotency_key"};
  }
  const prior = [
    ...input.existingRefunds.filter(item => item.idempotencyKey === input.idempotencyKey),
    ...input.existingSettlements.filter(item => item.idempotencyKey === input.idempotencyKey),
  ][0];
  if (prior) {
    return prior.paymentId === input.payment.id
        && prior.quoteId === input.decision.quoteId
        && prior.amountCents === input.decision.amountCents
      ? {kind: "duplicate", settlement: prior}
      : {kind: "conflict", reason: "idempotency_key_reused"};
  }
  if (input.payment.quoteId !== input.decision.quoteId) {
    return {kind: "rejected", reason: "quote_mismatch"};
  }
  if (input.decision.remedy === "defer_until_settled") {
    return {kind: "deferred", reason: "payment_not_settled"};
  }
  if (input.decision.remedy === "void_authorization") {
    if (input.payment.status !== "authorized"
        || input.decision.amountCents !== input.payment.authorizedCents) {
      return {kind: "rejected", reason: "payment_not_voidable"};
    }
    return {kind: "void", amountCents: input.payment.authorizedCents, expectedPaymentVersion: input.payment.version};
  }
  if (input.decision.remedy === "partial_capture") {
    if (input.payment.status !== "authorized" || input.decision.amountCents > input.payment.authorizedCents) {
      return {kind: "rejected", reason: "payment_not_voidable"};
    }
    return {
      kind: "capture_adjustment",
      captureCents: input.payment.authorizedCents - input.decision.amountCents,
      creditCents: input.decision.amountCents,
      expectedPaymentVersion: input.payment.version,
    };
  }
  if (!input.decision.refundable || input.decision.amountCents === 0) {
    return {kind: "rejected", reason: "no_monetary_settlement"};
  }
  if (input.decision.requiresManualApproval && input.approvedBy !== "platform") {
    return {kind: "rejected", reason: "manual_approval_required"};
  }
  const reserved = input.existingRefunds
    .filter(item => ["requested", "approved", "processing"].includes(item.status))
    .reduce((sum, item) => sum + item.amountCents, 0);
  const amount = input.decision.amountCents;
  if (amount > input.payment.capturedCents - input.payment.refundedCents - reserved) {
    return {kind: "rejected", reason: "exceeds_captured_balance"};
  }
  return {
    kind: "create", amountCents: amount,
    nextRefundedCents: input.payment.refundedCents + amount,
    expectedPaymentVersion: input.payment.version,
  };
}