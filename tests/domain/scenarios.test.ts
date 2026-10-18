import {describe, expect, it} from "vitest";
import {
  DEMO_SCENARIOS, assessRequestSafety, calculateQuote, captureAllowed, decideEvent, decideFirstWrite,
  decideMissedReadyBy, decidePhoto, decideRefund, decideRefundApplication,
  evaluateServiceWindow, mayCancel, offerTransitions, orderTransitions,
  routeDeliveryException, routeRequest, sanitizeAnalytics, scenarioById,
  toPublicFailure, transition,
} from "../../src/lib/domain";
import type {Payment, Refund} from "../../src/lib/domain";

const quote = (orders = 0) => calculateQuote({
  id: "q" as any, offerId: "o" as any, templateId: "t" as any,
  templateVersion: 1, pricedAt: "2026-10-16T17:00:00Z",
  expiresAt: "2026-10-16T17:10:00Z", itemSubtotalCents: 5000,
  merchantCompletedOrders: orders,
});
const routeEmpty = (housePickAvailable: boolean) => routeRequest({
  candidates: [], nowIso: "2026-10-16T17:00:00Z",
  latestAcceptableAt: "2026-10-16T23:00:00Z", budgetCents: 8000,
  housePickAvailable,
});
const capturedPayment: Payment = {
  id: "p" as any, version: 1, orderId: "order" as any, quoteId: quote().id,
  status: "captured", authorizedCents: 7100, capturedCents: 7100, refundedCents: 0,
};

const behavior: Record<number, () => void> = {
  1: () => expect(quote(2).commissionWaived).toBe(true),
  2: () => expect(quote(3).merchantCommissionCents).toBe(600),
  3: () => { expect(transition("offer", offerTransitions, "selected", "superseded")).toBe("superseded"); expect(transition("offer", offerTransitions, "proposed", "selected")).toBe("selected"); },
  4: () => { const write = decideEvent(1, new Set(), {eventId: "a", entityVersion: 2, occurredAt: "2026-10-16T17:00:00Z"}); expect(write).toMatchObject({kind: "apply", expectedCurrentVersion: 1}); expect(decideFirstWrite("selected", "confirmed")).toEqual({accepted: false, value: "selected"}); },
  5: () => { expect(transition("offer", offerTransitions, "selected", "expired")).toBe("expired"); expect(() => transition("offer", offerTransitions, "expired", "merchant_confirmed")).toThrow(); },
  6: () => expect(routeEmpty(true).code).toBe("house_pick"),
  7: () => expect(routeEmpty(false).code).toBe("no_match"),
  8: () => expect(transition("order", orderTransitions, "awaiting_approval", "awaiting_photo")).toBe("awaiting_photo"),
  9: () => expect(decideRefund({cause: "photo_rejected_no_remedy", quote: quote(), paymentCaptured: false}).remedy).toBe("void_authorization"),
  10: () => expect(decidePhoto(undefined, 1, {decision: "rejected", source: "buyer", decidedAt: "2026-10-16T17:05:00Z"}, "2026-10-16T17:05:00Z").accepted).toBe(false),
  11: () => expect(decideMissedReadyBy("accept_late", "2026-10-16T18:00:00Z", "2026-10-16T19:00:00Z").route).toBe("accept_late"),
  12: () => expect(decideRefund({cause: "courier_late", quote: quote(), paymentCaptured: true}).amountCents).toBe(1200),
  13: () => expect(decideRefund({cause: "courier_damaged", quote: quote(), paymentCaptured: true, damageResolution: "redelivery"}).remedy).toBe("redelivery"),
  14: () => {
    expect(decideEvent(2, new Set(["x"]), {eventId: "x", entityVersion: 3, occurredAt: "2026-10-16T17:00:00Z"}).kind).toBe("duplicate");
    expect(decideEvent(2, new Set(), {eventId: "x", entityVersion: 4, occurredAt: "2026-10-16T17:00:00Z"}).kind).toBe("gap");
  },
  15: () => { expect(mayCancel("before_selection", "buyer")).toBe(true); expect(mayCancel("before_confirmation", "buyer")).toBe(true); expect(mayCancel("before_pickup", "buyer")).toBe(true); expect(mayCancel("after_pickup", "buyer")).toBe(false); },
  16: () => expect(routeDeliveryException({cause: "wrong_address"}).code).toBe("reattempt"),
  17: () => expect(routeDeliveryException({cause: "recipient_unavailable", safeDropAuthorized: true}).code).toBe("leave_safe"),
  18: () => expect(toPublicFailure("recipient_blocked")).toEqual(toPublicFailure("no_eligible_merchant")),
  19: () => expect(assessRequestSafety({recipientBlocked: false, priorRefusals: 2, fraudScore: 0, moderationFlag: false, receivedAt: "2026-10-16T17:00:00Z"}).route).toBe("no_match"),
  20: () => { expect(assessRequestSafety({recipientBlocked: false, priorRefusals: 0, fraudScore: 0.9, moderationFlag: false, receivedAt: "2026-10-16T17:00:00Z"}).route).toBe("review"); expect(captureAllowed("picked_up", "authorized", "under_review", "picked_up")).toBe(false); },
  21: () => expect(assessRequestSafety({recipientBlocked: false, priorRefusals: 0, fraudScore: 0, moderationFlag: true, receivedAt: "2026-10-16T17:00:00Z"}).route).toBe("review"),
  22: () => {
    const prior: Refund = {id: "r" as any, idempotencyKey: "same", paymentId: capturedPayment.id, quoteId: quote().id, status: "succeeded", amountCents: 1200, createdAt: "2026-10-16T17:00:00Z"};
    const decision = decideRefund({cause: "courier_late", quote: quote(), paymentCaptured: true});
    expect(decideRefundApplication({payment: capturedPayment, decision, idempotencyKey: "same", existingRefunds: [prior]}).kind).toBe("duplicate");
  },
  23: () => expect(decideRefund({cause: "platform_failure", quote: quote(), paymentCaptured: true, highValueThresholdCents: 7000}).requiresManualApproval).toBe(true),
  24: () => {
    const first = evaluateServiceWindow(new Date("2026-11-01T08:30:00Z"), "America/Los_Angeles", "02:00", []);
    const second = evaluateServiceWindow(new Date("2026-11-01T09:30:00Z"), "America/Los_Angeles", "02:00", []);
    expect([first.localTime, second.localTime]).toEqual(["01:30:00", "01:30:00"]);
  },
  25: () => {
    const base: any = {availability: {merchantId: "m", paused: false, completedOrders: 0, cutoffLocalTime: "16:00", timezone: "America/Los_Angeles"}, template: {id: "t", merchantId: "m", version: 1, active: true, updatedAt: "2020-01-01T00:00:00Z", itemPriceCents: 1000, tags: []}, distanceMiles: 1, tagScore: 1, estimatedDeliveryAt: "2026-10-16T22:00:00Z"};
    const paused = {...base, availability: {...base.availability, paused: true}};
    const result = (candidate: any) => routeRequest({candidates: [candidate], nowIso: "2026-10-16T17:00:00Z", latestAcceptableAt: "2026-10-16T23:00:00Z", budgetCents: 8000, housePickAvailable: false});
    expect(result(paused).internalReasons).toContain("merchant_paused");
    expect(result(base).internalReasons).toContain("template_stale");
  },
  26: () => expect(sanitizeAnalytics("request_started", {occasion: "birthday", token: "secret", locality_bucket: "person@example.com"})?.properties).toEqual({occasion: "birthday"}),
};

describe("26 canonical demo scenarios", () => {
  it("contains every stable id exactly once", () => {
    expect(DEMO_SCENARIOS).toHaveLength(26);
    expect(DEMO_SCENARIOS.map(item => item.id)).toEqual(Array.from({length: 26}, (_, index) => index + 1));
    expect(Object.keys(behavior).map(Number)).toEqual(Array.from({length: 26}, (_, index) => index + 1));
  });
  it.each(DEMO_SCENARIOS)("$id $slug has a direct behavior assertion", scenario => {
    expect(scenarioById(scenario.id)).toBe(scenario);
    expect(scenario.expected.length).toBeGreaterThan(0);
    behavior[scenario.id]!();
  });
});