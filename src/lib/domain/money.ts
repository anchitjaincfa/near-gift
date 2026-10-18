import type {Offer,OfferId,Payment,QuoteId,TemplateId} from "./types";

export const CURATION_FEE_CENTS = 900;
export const DELIVERY_FEE_CENTS = 1200;
export const MERCHANT_COMMISSION_BPS = 1200;
export const COMMISSION_WAIVER_ORDERS = 3;

export interface Quote {
  readonly id: QuoteId;
  readonly offerId: OfferId;
  readonly templateId: TemplateId;
  readonly templateVersion: number;
  readonly pricedAt: string;
  readonly expiresAt: string;
  readonly currency: "USD";
  readonly itemSubtotalCents: number;
  readonly curationFeeCents: number;
  readonly deliveryFeeCents: number;
  readonly buyerTotalCents: number;
  readonly merchantCommissionCents: number;
  readonly merchantPayoutCents: number;
  readonly commissionWaived: boolean;
}
export interface QuoteInput {
  readonly id: QuoteId;
  readonly offerId: OfferId;
  readonly templateId: TemplateId;
  readonly templateVersion: number;
  readonly pricedAt: string;
  readonly expiresAt: string;
  readonly itemSubtotalCents: number;
  readonly merchantCompletedOrders: number;
}
export function assertCents(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer number of cents`);
  }
  return value;
}
function requireTimestamp(value: string, label: string): string {
  if (!Number.isFinite(Date.parse(value))) throw new RangeError(`${label} must be ISO-8601`);
  return value;
}
export function calculateQuote(input: QuoteInput): Quote {
  const subtotal = assertCents(input.itemSubtotalCents, "itemSubtotalCents");
  if (!Number.isSafeInteger(input.merchantCompletedOrders) || input.merchantCompletedOrders < 0) {
    throw new RangeError("merchantCompletedOrders must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(input.templateVersion) || input.templateVersion < 1) {
    throw new RangeError("templateVersion must be a positive integer");
  }
  const pricedAt = requireTimestamp(input.pricedAt, "pricedAt");
  const expiresAt = requireTimestamp(input.expiresAt, "expiresAt");
  if (Date.parse(expiresAt) <= Date.parse(pricedAt)) throw new RangeError("quote must expire after pricing");
  const waived = input.merchantCompletedOrders < COMMISSION_WAIVER_ORDERS;
  const commission = waived ? 0 : Math.round(subtotal * MERCHANT_COMMISSION_BPS / 10_000);
  return Object.freeze({
    id: input.id, offerId: input.offerId, templateId: input.templateId,
    templateVersion: input.templateVersion, pricedAt, expiresAt, currency: "USD",
    itemSubtotalCents: subtotal, curationFeeCents: CURATION_FEE_CENTS,
    deliveryFeeCents: DELIVERY_FEE_CENTS,
    buyerTotalCents: subtotal + CURATION_FEE_CENTS + DELIVERY_FEE_CENTS,
    merchantCommissionCents: commission, merchantPayoutCents: subtotal - commission,
    commissionWaived: waived,
  });
}
export function quoteIsCurrent(quote: Quote, nowIso: string): boolean {
  const now = Date.parse(nowIso);
  if (!Number.isFinite(now)) throw new RangeError("nowIso must be ISO-8601");
  return now <= Date.parse(quote.expiresAt);
}
export function offerMatchesQuote(offer: Offer, quote: Quote, nowIso: string): boolean {
  return offer.id === quote.offerId
    && offer.templateId === quote.templateId
    && offer.templateVersion === quote.templateVersion
    && offer.itemPriceCents === quote.itemSubtotalCents
    && quoteIsCurrent(quote, nowIso);
}
export function paymentMatchesQuote(payment: Payment, quote: Quote): boolean {
  const validStatuses = new Set(["authorized", "capture_pending", "captured", "voided", "partially_refunded", "refunded"]);
  return validStatuses.has(payment.status)
    && payment.quoteId === quote.id
    && payment.authorizedCents === quote.buyerTotalCents
    && payment.capturedCents <= payment.authorizedCents
    && payment.refundedCents <= payment.capturedCents;
}