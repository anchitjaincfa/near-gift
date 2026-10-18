export type Brand<T, B extends string> = T & { readonly __brand: B };
export type GiftRequestId = Brand<string, "GiftRequestId">;
export type MerchantAskId = Brand<string, "MerchantAskId">;
export type OfferId = Brand<string, "OfferId">;
export type OrderId = Brand<string, "OrderId">;
export type PaymentId = Brand<string, "PaymentId">;
export type DeliveryId = Brand<string, "DeliveryId">;
export type RefundId = Brand<string, "RefundId">;
export type MerchantId = Brand<string, "MerchantId">;
export type TemplateId = Brand<string, "TemplateId">;
export type QuoteId = Brand<string, "QuoteId">;

export type Occasion = "birthday" | "thank_you" | "get_well";
export interface RecipientTraits {
  readonly ageBand?: "child" | "teen" | "adult" | "senior";
  readonly interests: readonly string[];
  readonly dislikes: readonly string[];
  readonly dietaryNotes?: readonly string[];
}
export interface LocalAddress {
  readonly postalCode: string;
  readonly locality: string;
  readonly region: string;
  readonly country: "US";
  /** Never emit to analytics, logs, or public failures. */
  readonly deliveryLine: string;
}
export interface GiftRequest {
  readonly id: GiftRequestId;
  readonly version: number;
  readonly status: GiftRequestStatus;
  readonly occasion: Occasion;
  readonly traits: RecipientTraits;
  readonly budgetCents: number;
  readonly address: LocalAddress;
  readonly latestAcceptableAt: string;
  readonly createdAt: string;
}
export type GiftRequestStatus =
  | "draft" | "matching" | "offers_ready" | "selected" | "house_pick"
  | "no_match" | "expired" | "cancelled" | "under_review" | "completed";

export interface MerchantAsk {
  readonly id: MerchantAskId;
  readonly version: number;
  readonly requestId: GiftRequestId;
  readonly merchantId: MerchantId;
  readonly status: MerchantAskStatus;
  readonly templateVersion: number;
  readonly expiresAt: string;
}
export type MerchantAskStatus = "pending" | "offered" | "declined" | "expired" | "cancelled";

export interface Offer {
  readonly id: OfferId;
  readonly version: number;
  readonly askId: MerchantAskId;
  readonly requestId: GiftRequestId;
  readonly merchantId: MerchantId;
  readonly status: OfferStatus;
  readonly templateId: TemplateId;
  readonly templateVersion: number;
  readonly photoRef: string;
  readonly itemPriceCents: number;
  readonly whyFit: string;
  readonly etaAt: string;
  readonly quote: import("./money").Quote;
}
export type OfferStatus =
  | "proposed" | "selected" | "merchant_confirmed" | "merchant_declined"
  | "expired" | "withdrawn" | "superseded";

export interface Order {
  readonly id: OrderId;
  readonly version: number;
  readonly requestId: GiftRequestId;
  readonly offerId: OfferId;
  readonly status: OrderStatus;
  readonly quote: import("./money").Quote;
  readonly readyBy?: string;
}
export type OrderStatus =
  | "awaiting_merchant_confirmation" | "confirmed" | "awaiting_photo"
  | "awaiting_approval" | "approved" | "courier_assigned" | "picked_up"
  | "delivered" | "cancelled" | "recovery";

export type PaymentStatus =
  | "none" | "authorization_pending" | "authorized" | "capture_pending"
  | "captured" | "voided" | "partially_refunded" | "refunded" | "failed";
export interface Payment {
  readonly id: PaymentId;
  readonly version: number;
  readonly orderId: OrderId;
  readonly quoteId: QuoteId;
  readonly status: PaymentStatus;
  readonly authorizedCents: number;
  readonly capturedCents: number;
  readonly refundedCents: number;
}

export type DeliveryStatus =
  | "unassigned" | "assigned" | "en_route_pickup" | "picked_up"
  | "en_route_dropoff" | "delivered" | "delivery_exception"
  | "reattempt_scheduled" | "left_safe" | "cancelled";
export interface Delivery {
  readonly id: DeliveryId;
  readonly version: number;
  readonly orderId: OrderId;
  readonly status: DeliveryStatus;
  readonly promisedAt: string;
}
export type RefundStatus = "requested" | "approved" | "rejected" | "processing" | "succeeded" | "failed";
export interface Refund {
  readonly id: RefundId;
  readonly version: number;
  readonly idempotencyKey: string;
  readonly paymentId: PaymentId;
  readonly quoteId: QuoteId;
  readonly status: RefundStatus;
  readonly amountCents: number;
  readonly createdAt: string;
}
export type RecoveryStatus = "opened" | "investigating" | "remedy_offered" | "accepted" | "resolved" | "closed";
export type ResponsibleParty = "buyer" | "merchant" | "courier" | "platform" | "shared";
export type Actor = "buyer" | "merchant" | "courier" | "platform" | "system";

export interface VersionedTemplate {
  readonly id: TemplateId;
  readonly merchantId: MerchantId;
  readonly version: number;
  readonly active: boolean;
  readonly updatedAt: string;
  readonly itemPriceCents: number;
  readonly tags: readonly string[];
}
export interface MerchantAvailability {
  readonly merchantId: MerchantId;
  readonly paused: boolean;
  readonly completedOrders: number;
  readonly cutoffLocalTime: string;
  readonly timezone: string;
}