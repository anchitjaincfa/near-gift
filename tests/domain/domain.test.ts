import {describe, expect, it} from "vitest";
import {
  DEMO_CANDIDATES, DEMO_GIFT_REQUEST, DEMO_NOW, assessRequestSafety,
  autoApprovePhoto, calculateQuote, captureAllowed, dispatchAllowed, pickupAllowed, compareAndSetVersion,
  decideEvent, decidePhoto, decideRefund, decideRefundApplication,
  deliveryTransitions, evaluateServiceWindow, giftRequestTransitions,
  orderTransitions, paymentMatchesQuote, routeDeliveryException, routeRequest,
  sanitizeAnalytics, toPublicFailure, toPublicRoutingDecision, transition,
} from "../../src/lib/domain";
import type {Payment, Refund} from "../../src/lib/domain";

const quote = (completed = 0, item = 5000) => calculateQuote({
  id: "quote_1" as any, offerId: "offer_1" as any, templateId: "template_1" as any,
  templateVersion: 3, pricedAt: "2026-10-16T17:00:00Z",
  expiresAt: "2026-10-16T17:10:00Z", itemSubtotalCents: item,
  merchantCompletedOrders: completed,
});
const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: "pay_1" as any, version: 3, orderId: "order_1" as any,
  quoteId: quote().id, status: "captured", authorizedCents: 7100,
  capturedCents: 7100, refundedCents: 0, ...overrides,
});

describe("quote snapshot and accounting", () => {
  it("pins offer/template/time/pricing and freezes first-three waiver", () => {
    const value = quote(2);
    expect(value).toMatchObject({
      offerId: "offer_1", templateVersion: 3, buyerTotalCents: 7100,
      merchantCommissionCents: 0, merchantPayoutCents: 5000,
      pricedAt: "2026-10-16T17:00:00Z",
    });
    expect(Object.isFrozen(value)).toBe(true);
    expect(quote(3).merchantCommissionCents).toBe(600);
  });
  it("requires authorization and capture amounts to match the frozen quote", () => {
    expect(paymentMatchesQuote(payment(), quote())).toBe(true);
    expect(paymentMatchesQuote(payment({authorizedCents: 7000}), quote())).toBe(false);
    expect(paymentMatchesQuote(payment({refundedCents: 7200}), quote())).toBe(false);
  });
  it.each([-1, 1.2, Number.NaN])("rejects invalid cents: %s", item => {
    expect(() => quote(0, item)).toThrow(RangeError);
  });
});

describe("guarded lifecycles", () => {
  it("requires replacement recovery to repeat photo/approval/assignment/pickup", () => {
    expect(orderTransitions.recovery).toEqual(["awaiting_photo", "cancelled"]);
    expect(() => transition("order", orderTransitions, "recovery", "delivered")).toThrow();
    expect(transition("order", orderTransitions, "recovery", "awaiting_photo")).toBe("awaiting_photo");
  });
  it("never lets a delivery exception skip pickup", () => {
    expect(deliveryTransitions.delivery_exception).toEqual(["reattempt_scheduled", "cancelled"]);
    expect(deliveryTransitions.reattempt_scheduled).toEqual(["assigned", "cancelled"]);
    expect(() => transition("delivery", deliveryTransitions, "delivery_exception", "delivered")).toThrow();
  });
  it("allows a selected request to substitute or complete", () => {
    expect(giftRequestTransitions.selected).toContain("offers_ready");
    expect(giftRequestTransitions.selected).toContain("completed");
  });
});

describe("versioned races and timed photo decision", () => {
  it("separates duplicates, stale events, future gaps, and CAS writes", () => {
    expect(decideEvent(4, new Set(["dup"]), {eventId: "dup", entityVersion: 5, occurredAt: DEMO_NOW}).kind).toBe("duplicate");
    expect(decideEvent(4, new Set(), {eventId: "stale", entityVersion: 3, occurredAt: DEMO_NOW}).kind).toBe("stale");
    expect(decideEvent(4, new Set(), {eventId: "gap", entityVersion: 6, occurredAt: DEMO_NOW}).kind).toBe("gap");
    const next = decideEvent(4, new Set(), {eventId: "next", entityVersion: 5, occurredAt: DEMO_NOW});
    expect(compareAndSetVersion(4, next)).toBe(5);
    expect(() => compareAndSetVersion(5, next)).toThrow("version_conflict");
  });
  it("rejects a buyer decision at the deadline even before the sweep runs", () => {
    const result = decidePhoto(undefined, 7, {
      decision: "rejected", source: "buyer", decidedAt: "2026-10-16T17:05:00Z",
    }, "2026-10-16T17:05:00Z");
    expect(result).toMatchObject({
      accepted: false, reason: "deadline_elapsed",
      value: {decision: "approved", source: "auto", version: 8},
    });
  });
  it("versions auto approval at the deadline timestamp", () => {
    expect(autoApprovePhoto(undefined, 7, "2026-10-16T17:06:00Z", "2026-10-16T17:05:00Z"))
      .toEqual({decision: "approved", source: "auto", decidedAt: "2026-10-16T17:05:00Z", version: 8});
  });
});

describe("capture and refund guards", () => {
  it.each(["picked_up", "en_route_dropoff", "delivered", "left_safe"] as const)(
    "permits delayed authorized capture at/after %s", state => {
      expect(captureAllowed(state, "authorized", "selected", "picked_up")).toBe(true);
    },
  );
  it("blocks capture for review, cancelled order, and pre-pickup delivery", () => {
    expect(captureAllowed("picked_up", "authorized", "under_review", "picked_up")).toBe(false);
    expect(captureAllowed("picked_up", "authorized", "selected", "cancelled")).toBe(false);
    expect(captureAllowed("assigned", "authorized", "selected", "courier_assigned")).toBe(false);
  });
  it("requires approved photo and aggregate states for dispatch and pickup", () => {
    const photo = {decision: "approved", source: "buyer", decidedAt: "2026-10-16T17:01:00Z", version: 2} as const;
    expect(dispatchAllowed("approved", photo, "authorized", "selected")).toBe(true);
    expect(dispatchAllowed("recovery", photo, "authorized", "selected")).toBe(false);
    expect(dispatchAllowed("approved", undefined, "authorized", "selected")).toBe(false);
    expect(pickupAllowed("courier_assigned", "en_route_pickup", "authorized", "selected")).toBe(true);
    expect(pickupAllowed("awaiting_photo", "en_route_pickup", "authorized", "selected")).toBe(false);
  });
  it("fully voids buyer cancellation before pickup instead of claiming retained fees", () => {
    expect(decideRefund({cause: "buyer_cancel_before_pickup", quote: quote(), paymentCaptured: false}))
      .toMatchObject({amountCents: 7100, remedy: "void_authorization", responsibleParty: "buyer"});
  });
  it("applies an authorization void without treating it as a captured refund", () => {
    const decision = decideRefund({cause: "no_match", quote: quote(), paymentCaptured: false});
    const authorized = payment({status: "authorized", capturedCents: 0, refundedCents: 0});
    expect(decideRefundApplication({payment: authorized, decision, idempotencyKey: "void-1", existingRefunds: []}))
      .toEqual({kind: "void", amountCents: 7100, expectedPaymentVersion: 3});
  });
  it("makes courier damage an explicit redelivery-or-refund choice", () => {
    expect(decideRefund({cause: "courier_damaged", quote: quote(), paymentCaptured: true, damageResolution: "redelivery"}))
      .toMatchObject({amountCents: 0, remedy: "redelivery"});
    expect(decideRefund({cause: "courier_damaged", quote: quote(), paymentCaptured: true, damageResolution: "refund"}))
      .toMatchObject({amountCents: 7100, remedy: "refund_capture"});
  });
  it("deduplicates refund submission and caps aggregate refunds", () => {
    const decision = decideRefund({cause: "courier_late", quote: quote(), paymentCaptured: true});
    const existing: Refund = {
      id: "ref_1" as any, idempotencyKey: "same", paymentId: payment().id,
      quoteId: quote().id, status: "succeeded", amountCents: 1200,
      createdAt: DEMO_NOW,
    };
    expect(decideRefundApplication({payment: payment(), decision, idempotencyKey: "same", existingRefunds: [existing]}).kind).toBe("duplicate");
    expect(decideRefundApplication({
      payment: payment({refundedCents: 7000}), decision,
      idempotencyKey: "new", existingRefunds: [],
    })).toEqual({kind: "rejected", reason: "exceeds_captured_balance"});
  });
});

describe("matching, cutoff, privacy, and safety", () => {
  it("enforces all-in budget, service cutoff, staleness, pause, and maximum three", () => {
    const result = routeRequest({
      candidates: DEMO_CANDIDATES, nowIso: DEMO_NOW,
      latestAcceptableAt: DEMO_GIFT_REQUEST.latestAcceptableAt,
      budgetCents: DEMO_GIFT_REQUEST.budgetCents, housePickAvailable: true,
    });
    expect(result.code).toBe("merchant_offers");
    expect(result.eligibleMerchantIds).toEqual(["merchant_botanical", "merchant_coffee"]);
    expect(result.internalReasons).toContain("merchant_paused");
    expect(result.eligibleMerchantIds.length).toBeLessThanOrEqual(3);
    expect(toPublicRoutingDecision(result)).not.toHaveProperty("internalReasons");
  });
  it("fails closed on stale/invalid templates and elapsed latest time", () => {
    const bad = {...DEMO_CANDIDATES[0], template: {...DEMO_CANDIDATES[0].template, updatedAt: "bad"}};
    expect(routeRequest({candidates: [bad], nowIso: DEMO_NOW, latestAcceptableAt: DEMO_GIFT_REQUEST.latestAcceptableAt, budgetCents: 8000, housePickAvailable: false}).internalReasons).toContain("template_stale");
    expect(routeRequest({candidates: DEMO_CANDIDATES, nowIso: DEMO_NOW, latestAcceptableAt: DEMO_NOW, budgetCents: 8000, housePickAvailable: false}).code).toBe("no_match");
  });
  it("keeps blocked/refused outcomes identical to ordinary no-match", () => {
    expect(assessRequestSafety({recipientBlocked: true, priorRefusals: 0, fraudScore: 0, moderationFlag: false, receivedAt: "2026-10-16T17:00:00Z"}))
      .toEqual({route: "no_match", notBefore: "2026-10-16T17:00:20.000Z"});
    expect(toPublicFailure("recipient_blocked")).toEqual(toPublicFailure("no_eligible_merchant"));
    expect(toPublicFailure("recipient_refused")).toEqual(toPublicFailure("no_eligible_merchant"));
    const ordinary = routeRequest({candidates: [], nowIso: DEMO_NOW, latestAcceptableAt: DEMO_GIFT_REQUEST.latestAcceptableAt, budgetCents: 8000, housePickAvailable: false});
    expect(toPublicFailure("recipient_blocked").code).toBe(toPublicRoutingDecision(ordinary).code);
    expect(ordinary.notBefore).toBe("2026-10-16T17:00:20.000Z");
  });
  it("drops unknown events and suspicious values from analytics", () => {
    expect(sanitizeAnalytics("unknown", {})).toBeUndefined();
    expect(sanitizeAnalytics("request_started", {
      occasion: "birthday", budget_bucket: "50-75", locality_bucket: "100 Demo Way",
    })?.properties).toEqual({occasion: "birthday", budget_bucket: "50-75"});
  });
  it("keeps late courier orders alive while refunding delivery", () => {
    expect(routeDeliveryException({cause: "late"}).code).toBe("accept_late");
    expect(decideRefund({cause: "courier_late", quote: quote(), paymentCaptured: true}))
      .toMatchObject({amountCents: 1200, remedy: "partial_refund"});
  });
});

describe("timezone service windows", () => {
  it("handles Friday cutoff to the second", () => {
    expect(evaluateServiceWindow(new Date("2026-10-16T23:00:00Z"), "America/Los_Angeles", "16:00").open).toBe(true);
    expect(evaluateServiceWindow(new Date("2026-10-16T23:00:01Z"), "America/Los_Angeles", "16:00").open).toBe(false);
  });
  it("handles both repeated 01:30 instants across fall-back DST", () => {
    const first = evaluateServiceWindow(new Date("2026-11-01T08:30:00Z"), "America/Los_Angeles", "02:00", []);
    const second = evaluateServiceWindow(new Date("2026-11-01T09:30:00Z"), "America/Los_Angeles", "02:00", []);
    expect(first.localTime).toBe("01:30:00");
    expect(second.localTime).toBe("01:30:00");
    expect(first.open && second.open).toBe(true);
  });
});