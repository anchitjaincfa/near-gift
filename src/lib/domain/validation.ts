import {DomainError} from "./errors";
import {assertCents, assertVersion, parseIsoInstant} from "./money";
import type {Delivery, GiftRequest, MerchantAsk, Offer, Order, Payment, Refund} from "./types";

export function validateGiftRequest(value: GiftRequest): GiftRequest {
  assertVersion(value.version, "request.version");
  assertCents(value.budgetCents, "request.budgetCents");
  const created = parseIsoInstant(value.createdAt, "request.createdAt");
  if (parseIsoInstant(value.latestAcceptableAt, "request.latestAcceptableAt") <= created) {
    throw new DomainError("entity_invariant_failed", "latestAcceptableAt must follow createdAt");
  }
  return value;
}
export function validateMerchantAsk(value: MerchantAsk): MerchantAsk {
  assertVersion(value.version, "ask.version");
  assertVersion(value.templateVersion, "ask.templateVersion");
  parseIsoInstant(value.expiresAt, "ask.expiresAt");
  return value;
}
export function validateOffer(value: Offer): Offer {
  assertVersion(value.version, "offer.version");
  assertVersion(value.templateVersion, "offer.templateVersion");
  assertCents(value.itemPriceCents, "offer.itemPriceCents");
  parseIsoInstant(value.etaAt, "offer.etaAt");
  if (value.quote.offerId !== value.id || value.quote.requestId !== value.requestId
      || value.quote.merchantId !== value.merchantId
      || value.quote.templateId !== value.templateId
      || value.quote.templateVersion !== value.templateVersion
      || value.quote.itemSubtotalCents !== value.itemPriceCents) {
    throw new DomainError("offer_quote_mismatch");
  }
  return value;
}
export function validateOrder(value: Order): Order {
  assertVersion(value.version, "order.version");
  if (value.quote.requestId !== value.requestId || value.quote.offerId !== value.offerId) {
    throw new DomainError("order_quote_mismatch");
  }
  if (value.readyBy) parseIsoInstant(value.readyBy, "order.readyBy");
  return value;
}
export function validatePayment(value: Payment): Payment {
  assertVersion(value.version, "payment.version");
  assertCents(value.authorizedCents, "payment.authorizedCents");
  assertCents(value.capturedCents, "payment.capturedCents");
  assertCents(value.refundedCents, "payment.refundedCents");
  if (value.capturedCents > value.authorizedCents || value.refundedCents > value.capturedCents) {
    throw new DomainError("entity_invariant_failed", "payment amounts violate authorization/capture/refund caps");
  }
  return value;
}
export function validateDelivery(value: Delivery): Delivery {
  assertVersion(value.version, "delivery.version");
  parseIsoInstant(value.promisedAt, "delivery.promisedAt");
  return value;
}
export function validateRefund(value: Refund): Refund {
  assertVersion(value.version, "refund.version");
  assertCents(value.amountCents, "refund.amountCents");
  parseIsoInstant(value.createdAt, "refund.createdAt");
  if (!/^idem_[a-zA-Z0-9_-]{4,100}$/.test(value.idempotencyKey)) {
    throw new DomainError("entity_invariant_failed", "refund idempotencyKey is invalid");
  }
  return value;
}