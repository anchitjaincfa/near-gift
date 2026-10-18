import type {
  GiftRequestId, MerchantAvailability, MerchantId, Offer, OfferId, Order,
  Payment, QuoteId, TemplateId, VersionedTemplate,
} from "./types";

export const CURATION_FEE_CENTS = 900;
export const DELIVERY_FEE_CENTS = 1200;
export const MERCHANT_COMMISSION_BPS = 1200;
export const COMMISSION_WAIVER_ORDERS = 3;

export function parseIsoInstant(value: string, label = "timestamp"): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new RangeError(`${label} must include a UTC Z or numeric offset`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new RangeError(`${label} must be a real ISO-8601 instant`);
  return parsed;
}
export function assertVersion(value: number, label = "version"): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${label} must be a positive integer`);
  return value;
}
export function assertCents(value: number, label = "amount"): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative safe integer number of cents`);
  }
  return value;
}

export interface CommissionWaiverReservation {
  readonly reservationId: string;
  readonly slot: 1 | 2 | 3;
  readonly expectedLedgerVersion: number;
}
export interface CommissionLedger {
  readonly version: number;
  readonly completedOrders: number;
  readonly reservedSlots: readonly (1 | 2 | 3)[];
}
export function reserveCommissionWaiver(ledger: CommissionLedger): CommissionWaiverReservation | undefined {
  assertVersion(ledger.version, "ledger.version");
  if (!Number.isSafeInteger(ledger.completedOrders) || ledger.completedOrders < 0) throw new RangeError("completedOrders");
  const slot = ([1, 2, 3] as const).find(candidate =>
    candidate > ledger.completedOrders && !ledger.reservedSlots.includes(candidate));
  return slot === undefined ? undefined : Object.freeze({
    reservationId: `waiver-v${ledger.version}-slot${slot}`,
    slot, expectedLedgerVersion: ledger.version,
  });
}

export interface Quote {
  readonly id: QuoteId;
  readonly requestId: GiftRequestId;
  readonly offerId: OfferId;
  readonly merchantId: MerchantId;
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
  readonly commissionWaiver?: CommissionWaiverReservation;
}
export interface QuoteInput {
  readonly id: QuoteId;
  readonly requestId: GiftRequestId;
  readonly offerId: OfferId;
  readonly merchantId: MerchantId;
  readonly templateId: TemplateId;
  readonly templateVersion: number;
  readonly pricedAt: string;
  readonly expiresAt: string;
  readonly itemSubtotalCents: number;
  readonly merchantCompletedOrders: number;
  readonly commissionWaiver?: CommissionWaiverReservation;
}
export function calculateQuote(input: QuoteInput): Quote {
  const subtotal = assertCents(input.itemSubtotalCents, "itemSubtotalCents");
  if (!Number.isSafeInteger(input.merchantCompletedOrders) || input.merchantCompletedOrders < 0) {
    throw new RangeError("merchantCompletedOrders must be a non-negative safe integer");
  }
  assertVersion(input.templateVersion, "templateVersion");
  const pricedAt = parseIsoInstant(input.pricedAt, "pricedAt");
  const expiresAt = parseIsoInstant(input.expiresAt, "expiresAt");
  if (expiresAt <= pricedAt) throw new RangeError("quote must expire after pricing");
  const waiver = input.commissionWaiver;
  if (waiver && (waiver.slot <= input.merchantCompletedOrders || waiver.slot > COMMISSION_WAIVER_ORDERS)) {
    throw new RangeError("commission waiver slot is not available");
  }
  if (input.merchantCompletedOrders < COMMISSION_WAIVER_ORDERS && !waiver) {
    throw new Error("commission waiver requires an atomic reservation");
  }
  const commission = waiver ? 0 : Math.round(subtotal * MERCHANT_COMMISSION_BPS / 10_000);
  return Object.freeze({
    id: input.id, requestId: input.requestId, offerId: input.offerId,
    merchantId: input.merchantId, templateId: input.templateId,
    templateVersion: input.templateVersion, pricedAt: input.pricedAt,
    expiresAt: input.expiresAt, currency: "USD", itemSubtotalCents: subtotal,
    curationFeeCents: CURATION_FEE_CENTS, deliveryFeeCents: DELIVERY_FEE_CENTS,
    buyerTotalCents: subtotal + CURATION_FEE_CENTS + DELIVERY_FEE_CENTS,
    merchantCommissionCents: commission, merchantPayoutCents: subtotal - commission,
    commissionWaived: Boolean(waiver),
    ...(waiver ? {commissionWaiver: Object.freeze(waiver)} : {}),
  });
}
export function quoteIsCurrent(quote: Quote, nowIso: string): boolean {
  return parseIsoInstant(nowIso, "nowIso") <= parseIsoInstant(quote.expiresAt, "quote.expiresAt");
}
export function offerMatchesQuote(
  offer: Offer, quote: Quote, merchant: MerchantAvailability,
  template: VersionedTemplate, nowIso: string,
): boolean {
  return !merchant.paused
    && offer.id === quote.offerId && offer.requestId === quote.requestId
    && offer.merchantId === quote.merchantId && merchant.merchantId === quote.merchantId
    && offer.templateId === quote.templateId && template.id === quote.templateId
    && offer.templateVersion === quote.templateVersion && template.version === quote.templateVersion
    && offer.itemPriceCents === quote.itemSubtotalCents && template.itemPriceCents === quote.itemSubtotalCents
    && template.active && quoteIsCurrent(quote, nowIso);
}
export function orderMatchesQuote(order: Order, quote: Quote): boolean {
  return order.requestId === quote.requestId
    && order.offerId === quote.offerId
    && order.quote.id === quote.id;
}
export function paymentMatchesQuote(payment: Payment, quote: Quote): boolean {
  const validStatuses = new Set(["authorized", "capture_pending", "captured", "voided", "partially_refunded", "refunded"]);
  return validStatuses.has(payment.status)
    && payment.quoteId === quote.id
    && payment.authorizedCents === quote.buyerTotalCents
    && payment.capturedCents <= payment.authorizedCents
    && payment.refundedCents <= payment.capturedCents;
}