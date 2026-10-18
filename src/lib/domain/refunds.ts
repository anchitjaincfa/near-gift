import {assertCents, type Quote} from "./money";
import type {Actor, Payment, QuoteId, Refund, ResponsibleParty} from "./types";

export type RefundCause =
  | "buyer_cancel_before_selection" | "buyer_cancel_before_confirmation"
  | "buyer_cancel_before_pickup" | "buyer_cancel_after_pickup"
  | "merchant_declined" | "merchant_missed_ready_by" | "merchant_wrong_or_damaged"
  | "photo_rejected_no_remedy" | "courier_late" | "courier_damaged"
  | "wrong_address" | "recipient_unavailable" | "no_match"
  | "platform_failure" | "fraud_rejected";
export type RefundRemedy =
  | "none" | "void_authorization" | "refund_capture" | "partial_refund"
  | "reattempt" | "redelivery";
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
  readonly paymentCaptured: boolean;
  readonly damageResolution?: "redelivery" | "refund";
  readonly highValueThresholdCents?: number;
}
export function decideRefund(input: RefundInput): RefundDecision {
  const {quote} = input;
  const item = assertCents(quote.itemSubtotalCents, "quote.itemSubtotalCents");
  const threshold = assertCents(input.highValueThresholdCents ?? 20_000, "highValueThresholdCents");
  const result = (
    itemRefundCents: number, curationRefundCents: number, deliveryRefundCents: number,
    responsibleParty: ResponsibleParty, remedy: RefundRemedy,
  ): RefundDecision => {
    const amountCents = itemRefundCents + curationRefundCents + deliveryRefundCents;
    return Object.freeze({
      quoteId: quote.id,
      refundable: input.paymentCaptured && amountCents > 0,
      amountCents, itemRefundCents, curationRefundCents, deliveryRefundCents,
      responsibleParty,
      requiresManualApproval: input.paymentCaptured && amountCents >= threshold,
      remedy, reasonCode: input.cause,
    });
  };
  const full = (): RefundDecision => result(
    item, quote.curationFeeCents, quote.deliveryFeeCents,
    input.cause.startsWith("merchant_") ? "merchant" : "platform",
    input.paymentCaptured ? "refund_capture" : "void_authorization",
  );
  switch (input.cause) {
    case "buyer_cancel_before_selection":
    case "buyer_cancel_before_confirmation":
    case "buyer_cancel_before_pickup":
      return result(
        item, quote.curationFeeCents, quote.deliveryFeeCents, "buyer",
        input.paymentCaptured ? "refund_capture" : "void_authorization",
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
      return result(0, 0, quote.deliveryFeeCents, "courier", "partial_refund");
    case "courier_damaged":
      return input.damageResolution === "refund"
        ? result(item, quote.curationFeeCents, quote.deliveryFeeCents, "courier", "refund_capture")
        : result(0, 0, 0, "courier", "redelivery");
    case "wrong_address":
    case "recipient_unavailable":
      return result(0, 0, 0, "buyer", "reattempt");
  }
}
export function mayApproveRefund(decision: RefundDecision, actor: Actor): boolean {
  return !decision.requiresManualApproval || actor === "platform";
}
export type RefundApplication =
  | {readonly kind: "duplicate"; readonly refund: Refund}
  | {readonly kind: "conflict"; readonly reason: "idempotency_key_reused"}
  | {readonly kind: "rejected"; readonly reason: "quote_mismatch" | "exceeds_captured_balance" | "manual_approval_required" | "no_monetary_settlement" | "payment_not_voidable"}
  | {readonly kind: "void"; readonly amountCents: number; readonly expectedPaymentVersion: number}
  | {readonly kind: "create"; readonly amountCents: number; readonly nextRefundedCents: number; readonly expectedPaymentVersion: number};

export function decideRefundApplication(input: {
  readonly payment: Payment;
  readonly decision: RefundDecision;
  readonly idempotencyKey: string;
  readonly existingRefunds: readonly Refund[];
  readonly approvedBy?: Actor;
}): RefundApplication {
  const duplicate = input.existingRefunds.find(item => item.idempotencyKey === input.idempotencyKey);
  if (duplicate) {
    return duplicate.paymentId === input.payment.id
        && duplicate.quoteId === input.decision.quoteId
        && duplicate.amountCents === input.decision.amountCents
      ? {kind: "duplicate", refund: duplicate}
      : {kind: "conflict", reason: "idempotency_key_reused"};
  }
  if (input.payment.quoteId !== input.decision.quoteId) {
    return {kind: "rejected", reason: "quote_mismatch"};
  }
  if (input.decision.remedy === "void_authorization") {
    if (input.payment.status !== "authorized"
        || input.decision.amountCents !== input.payment.authorizedCents) {
      return {kind: "rejected", reason: "payment_not_voidable"};
    }
    return {
      kind: "void", amountCents: input.payment.authorizedCents,
      expectedPaymentVersion: input.payment.version,
    };
  }
  if (!input.decision.refundable || input.decision.amountCents === 0) {
    return {kind: "rejected", reason: "no_monetary_settlement"};
  }
  if (input.decision.requiresManualApproval && input.approvedBy !== "platform") {
    return {kind: "rejected", reason: "manual_approval_required"};
  }
  const amount = input.decision.amountCents;
  if (amount > input.payment.capturedCents - input.payment.refundedCents) {
    return {kind: "rejected", reason: "exceeds_captured_balance"};
  }
  return {
    kind: "create", amountCents: amount,
    nextRefundedCents: input.payment.refundedCents + amount,
    expectedPaymentVersion: input.payment.version,
  };
}
