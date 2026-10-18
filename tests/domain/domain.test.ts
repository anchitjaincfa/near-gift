import {describe, expect, it} from "vitest";
import {
  DEMO_CANDIDATES, DEMO_GIFT_REQUEST, DEMO_NOW, assessRequestSafety,
  autoApprovePhoto, calculateQuote, cancellationRefundCause, captureAllowed,
  compareAndSetVersion, decideEvent, decidePhoto, decideRefund,
  decideRefundApplication, deliveryTransitions, dispatchAllowed,
  evaluateServiceWindow, offerMatchesQuote, orderTransitions, parseIsoInstant,
  paymentMatchesQuote, pickupAllowed, projectPublicOutcome, reserveCommissionWaiver,
  routeRequest, sanitizeAnalytics, toPublicRoutingDecision, transition,
  validateGiftRequest,
} from "../../src/lib/domain";
import type {
  FulfillmentAttempt, Payment, Refund, TimedDecision,
} from "../../src/lib/domain";

const quote = (completedOrders = 0, itemSubtotalCents = 5000) => calculateQuote({
  id: "quote_1" as any,
  requestId: "request_1" as any,
  offerId: "offer_1" as any,
  merchantId: "merchant_1" as any,
  templateId: "template_1" as any,
  templateVersion: 3,
  pricedAt: "2026-10-16T17:00:00Z",
  expiresAt: "2026-10-16T17:10:00Z",
  itemSubtotalCents,
  merchantCompletedOrders: completedOrders,
  ...(completedOrders < 3 ? {
    commissionWaiver: {
      reservationId: `waiver_${completedOrders + 1}`,
      slot: (completedOrders + 1) as 1 | 2 | 3,
      expectedLedgerVersion: 4,
    },
  } : {}),
});
const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: "payment_1" as any,
  version: 3,
  orderId: "order_1" as any,
  quoteId: quote().id,
  status: "captured",
  authorizedCents: 7100,
  capturedCents: 7100,
  refundedCents: 0,
  ...overrides,
});
const attempt = (
  kind: FulfillmentAttempt["kind"] = "initial", number = 1,
): FulfillmentAttempt => ({
  orderId: "order_1" as any,
  attempt: number,
  kind,
  photoRef: `photo_attempt_${number}`,
});
const approvedPhoto = (
  target = attempt(), version = 2,
): TimedDecision => ({
  ...target,
  decision: "approved",
  source: "buyer",
  decidedAt: "2026-10-16T17:01:00Z",
  version,
});

describe("frozen quote and entity invariants", () => {
  it("requires an atomic waiver reservation for the first three slots", () => {
    expect(reserveCommissionWaiver({version: 4, completedOrders: 1, reservedSlots: [2]}))
      .toEqual({reservationId: "waiver-v4-slot3", slot: 3, expectedLedgerVersion: 4});
    expect(quote(2)).toMatchObject({
      requestId: "request_1",
      merchantId: "merchant_1",
      templateVersion: 3,
      commissionWaived: true,
      merchantCommissionCents: 0,
    });
    expect(() => calculateQuote({
      id: "q" as any, requestId: "r" as any, offerId: "o" as any,
      merchantId: "m" as any, templateId: "t" as any, templateVersion: 1,
      pricedAt: "2026-10-16T17:00:00Z", expiresAt: "2026-10-16T18:00:00Z",
      itemSubtotalCents: 1000, merchantCompletedOrders: 0,
    })).toThrow("atomic reservation");
  });
  it("pins post-waiver commission and payment totals", () => {
    const value = quote(3);
    expect(value).toMatchObject({
      commissionWaived: false,
      merchantCommissionCents: 600,
      merchantPayoutCents: 4400,
      buyerTotalCents: 7100,
    });
    expect(paymentMatchesQuote(payment(), quote())).toBe(true);
    expect(paymentMatchesQuote(payment({authorizedCents: 7000}), quote())).toBe(false);
  });
  it("requires offset-bearing real instants and entity versions", () => {
    expect(() => parseIsoInstant("2026-10-16T17:00:00", "time")).toThrow("offset");
    expect(() => parseIsoInstant("2026-02-30T00:00:00Z", "time")).toThrow("real ISO");
    expect(() => parseIsoInstant("2026-04-31T10:00:00+00:00", "time")).toThrow("real ISO");
    expect(() => parseIsoInstant("2026-01-01T24:00:00Z", "time")).toThrow("real ISO");
    expect(() => validateGiftRequest({...DEMO_GIFT_REQUEST, version: 0})).toThrow("positive integer");
  });
  it("rejects paused merchants and template mismatches end to end", () => {
    const q = quote();
    const offer: any = {
      id: q.offerId, version: 1, askId: "ask", requestId: q.requestId,
      merchantId: q.merchantId, status: "proposed", templateId: q.templateId,
      templateVersion: q.templateVersion, photoRef: "photo_1",
      itemPriceCents: q.itemSubtotalCents, whyFit: "demo",
      etaAt: "2026-10-16T17:05:00Z", quote: q,
    };
    const merchant: any = {
      merchantId: q.merchantId, paused: false, completedOrders: 0,
      cutoffLocalTime: "16:00", timezone: "America/Los_Angeles",
    };
    const template: any = {
      id: q.templateId, merchantId: q.merchantId, version: q.templateVersion,
      active: true, updatedAt: "2026-10-16T16:00:00Z",
      itemPriceCents: q.itemSubtotalCents, tags: [],
    };
    expect(offerMatchesQuote(offer, q, merchant, template, "2026-10-16T17:02:00Z")).toBe(true);
    expect(offerMatchesQuote(offer, q, {...merchant, paused: true}, template, "2026-10-16T17:02:00Z")).toBe(false);
    expect(offerMatchesQuote(offer, q, merchant, {...template, version: 2}, "2026-10-16T17:02:00Z")).toBe(false);
    expect(offerMatchesQuote({...offer, status: "expired"}, q, merchant, template, "2026-10-16T17:02:00Z")).toBe(false);
    expect(offerMatchesQuote({...offer, quote: {...q, id: "other"}}, q, merchant, template, "2026-10-16T17:02:00Z")).toBe(false);
    expect(offerMatchesQuote(offer, q, merchant, {...template, merchantId: "other"}, "2026-10-16T17:02:00Z")).toBe(false);
  });
});

describe("attempt-bound photo, recovery, dispatch, and pickup", () => {
  it("binds approval to order, attempt, and photo reference", () => {
    const initial = attempt();
    const result = decidePhoto(
      undefined, 1, initial,
      {decision: "approved", source: "buyer", decidedAt: "2026-10-16T17:04:00Z"},
      "2026-10-16T17:05:00Z",
    );
    expect(result).toMatchObject({
      accepted: true,
      value: {orderId: initial.orderId, attempt: 1, photoRef: initial.photoRef, version: 2},
    });
    const replacement = attempt("replacement", 2);
    expect(dispatchAllowed({
      attempt: replacement,
      orderStatus: "approved",
      photoDecision: result.value,
      paymentStatus: "captured",
      requestStatus: "completed",
    })).toBe(false);
  });
  it("ignores malicious extra binding keys and rejects an unknown source", () => {
    const target = attempt();
    const malicious: any = {
      decision: "approved", source: "buyer", decidedAt: "2026-10-16T17:04:00Z",
      orderId: "other_order", attempt: 99, kind: "replacement", photoRef: "photo_other",
    };
    const result = decidePhoto(undefined, 1, target, malicious, "2026-10-16T17:05:00Z");
    expect(result.value).toMatchObject({
      orderId: target.orderId, attempt: target.attempt, kind: target.kind,
      photoRef: target.photoRef, decision: "approved", source: "buyer", version: 2,
    });
    expect(() => decidePhoto(undefined, 1, target, {
      decision: "approved", source: "system", decidedAt: "2026-10-16T17:04:00Z",
    } as any, "2026-10-16T17:05:00Z")).toThrow(expect.objectContaining({code: "entity_invariant_failed"}));
  });
  it("rejects stale current decisions and isolates every photo binding field", () => {
    const initial = attempt();
    const stale = approvedPhoto(initial);
    const replacement = attempt("replacement", 2);
    expect(decidePhoto(stale, 2, replacement, {decision: "approved", source: "buyer", decidedAt: "2026-10-16T17:02:00Z"}, "2026-10-16T17:05:00Z")).toMatchObject({accepted: false, reason: "attempt_mismatch"});
    const current = approvedPhoto(replacement, 3);
    const base = {attempt: replacement, orderStatus: "approved" as const, photoDecision: current, paymentStatus: "captured" as const, requestStatus: "completed" as const};
    expect(dispatchAllowed({...base, photoDecision: {...current, orderId: "other" as any}})).toBe(false);
    expect(dispatchAllowed({...base, photoDecision: {...current, attempt: 3}})).toBe(false);
    expect(dispatchAllowed({...base, photoDecision: {...current, kind: "reattempt"}})).toBe(false);
    expect(dispatchAllowed({...base, photoDecision: {...current, photoRef: "photo_other"}})).toBe(false);
    expect(dispatchAllowed({...base, photoDecision: {...current, decision: "rejected"}})).toBe(false);
  });
  it("requires a distinct replacement approval and permits captured recovery", () => {
    const replacement = attempt("replacement", 2);
    const photo = approvedPhoto(replacement, 4);
    expect(dispatchAllowed({
      attempt: replacement, orderStatus: "approved", photoDecision: photo,
      paymentStatus: "captured", requestStatus: "completed",
    })).toBe(true);
    expect(pickupAllowed({attempt: replacement, orderStatus: "courier_assigned", deliveryStatus: "en_route_pickup", photoDecision: photo, paymentStatus: "partially_refunded", requestStatus: "completed"})).toBe(true);
    expect(dispatchAllowed({attempt: replacement, orderStatus: "approved", photoDecision: photo, paymentStatus: "authorized", requestStatus: "completed"})).toBe(false);
    const reattempt = attempt("reattempt", 3);
    const reattemptPhoto = approvedPhoto(reattempt, 5);
    expect(dispatchAllowed({attempt: reattempt, orderStatus: "approved", photoDecision: reattemptPhoto, paymentStatus: "captured", requestStatus: "completed"})).toBe(true);
    expect(pickupAllowed({attempt: reattempt, orderStatus: "approved", deliveryStatus: "en_route_pickup", photoDecision: reattemptPhoto, paymentStatus: "captured", requestStatus: "completed"})).toBe(false);
    expect(pickupAllowed({attempt: reattempt, orderStatus: "courier_assigned", deliveryStatus: "assigned", photoDecision: reattemptPhoto, paymentStatus: "captured", requestStatus: "completed"})).toBe(false);
  });
  it("keeps initial dispatch authorized/selected and blocks recovery shortcuts", () => {
    const initial = attempt();
    const photo = approvedPhoto(initial);
    expect(dispatchAllowed({
      attempt: initial, orderStatus: "approved", photoDecision: photo,
      paymentStatus: "authorized", requestStatus: "selected",
    })).toBe(true);
    expect(dispatchAllowed({attempt: initial, orderStatus: "approved", photoDecision: photo, paymentStatus: "captured", requestStatus: "selected"})).toBe(false);
    expect(dispatchAllowed({attempt: initial, orderStatus: "approved", photoDecision: photo, paymentStatus: "authorized", requestStatus: "completed"})).toBe(false);
    expect(orderTransitions.recovery).toEqual(["awaiting_photo", "cancelled"]);
    expect(deliveryTransitions.reattempt_scheduled).toEqual(["assigned", "cancelled"]);
    expect(() => transition("order", orderTransitions, "recovery", "delivered")).toThrow();
  });
  it("auto-approval uses the bound attempt and deadline", () => {
    const target = attempt("replacement", 2);
    expect(autoApprovePhoto(
      undefined, 3, target,
      "2026-10-16T17:05:01Z", "2026-10-16T17:05:00Z",
    )).toEqual({
      ...target, decision: "approved", source: "auto",
      decidedAt: "2026-10-16T17:05:00Z", version: 4,
    });
  });
});

describe("safety ordering and one public no-match projection", () => {
  const receivedAt = "2026-10-16T17:00:00Z";
  it("reviews fraud or moderation before considering block/refusal", () => {
    expect(assessRequestSafety({
      recipientBlocked: true, priorRefusals: 3, fraudScore: 0.9,
      moderationFlag: false, receivedAt,
    }).route).toBe("review");
    expect(assessRequestSafety({
      recipientBlocked: true, priorRefusals: 3, fraudScore: 0,
      moderationFlag: true, receivedAt,
    }).route).toBe("review");
  });
  it("makes blocked, refused, and ordinary no-match payloads deeply identical", () => {
    const blocked = projectPublicOutcome({
      kind: "failure", code: "recipient_blocked", receivedAt,
    });
    const refused = projectPublicOutcome({
      kind: "failure", code: "recipient_refused", receivedAt,
    });
    const ordinary = toPublicRoutingDecision(routeRequest({
      candidates: [], nowIso: "2026-10-16T17:10:00Z", receivedAt,
      latestAcceptableAt: "2026-10-16T23:00:00Z",
      budgetCents: 8000, housePickAvailable: false,
    }));
    expect(blocked).toEqual(refused);
    expect(blocked).toEqual(ordinary);
    expect(blocked).toMatchObject({
      code: "no_match",
      notBefore: "2026-10-16T17:00:20.000Z",
      card: {kind: "no_match", actions: ["edit_request", "change_delivery_time"]},
    });
  });
});

describe("settlement state, idempotency, and cancellation policy", () => {
  it("distinguishes authorized void, authorized partial capture, and captured refund", () => {
    expect(decideRefund({
      cause: "no_match", quote: quote(), paymentStatus: "authorized",
    }).remedy).toBe("void_authorization");
    expect(decideRefund({
      cause: "courier_late", quote: quote(), paymentStatus: "authorized",
    }).remedy).toBe("partial_capture");
    expect(decideRefund({
      cause: "courier_late", quote: quote(), paymentStatus: "captured",
    }).remedy).toBe("partial_refund");
  });
  it("deduplicates voids and rejects empty keys", () => {
    const decision = decideRefund({
      cause: "no_match", quote: quote(), paymentStatus: "authorized",
    });
    const authorized = payment({status: "authorized", capturedCents: 0});
    const record = {
      idempotencyKey: "idem_void_1", paymentId: authorized.id,
      quoteId: authorized.quoteId, amountCents: 7100, kind: "void" as const,
    };
    expect(decideRefundApplication({
      payment: authorized, decision, idempotencyKey: "idem_void_1",
      existingRefunds: [], existingSettlements: [record],
    }).kind).toBe("duplicate");
    expect(decideRefundApplication({
      payment: authorized, decision, idempotencyKey: "",
      existingRefunds: [], existingSettlements: [],
    })).toEqual({kind: "rejected", reason: "empty_idempotency_key"});
  });
  it("reserves in-flight refund amounts and returns payment CAS version", () => {
    const decision = decideRefund({
      cause: "courier_late", quote: quote(), paymentStatus: "captured",
    });
    const pending: Refund = {
      id: "refund_1" as any, version: 1, idempotencyKey: "idem_pending",
      paymentId: payment().id, quoteId: quote().id, status: "processing",
      amountCents: 6500, createdAt: DEMO_NOW,
    };
    expect(decideRefundApplication({
      payment: payment(), decision, idempotencyKey: "idem_late_2",
      existingRefunds: [pending], existingSettlements: [],
    })).toEqual({kind: "rejected", reason: "exceeds_captured_balance"});
  });
  it("uses the fixed manual approval boundary", () => {
    expect(decideRefund({cause: "platform_failure", quote: quote(3, 17_899), paymentStatus: "captured"}).requiresManualApproval).toBe(false);
    expect(decideRefund({cause: "platform_failure", quote: quote(3, 17_900), paymentStatus: "captured"}).requiresManualApproval).toBe(true);
  });
  it("derives cancellation cause from current aggregate state", () => {
    expect(cancellationRefundCause({requestStatus: "offers_ready"})).toBe("buyer_cancel_before_selection");
    expect(cancellationRefundCause({
      requestStatus: "selected", orderStatus: "awaiting_merchant_confirmation",
    })).toBe("buyer_cancel_before_confirmation");
    expect(cancellationRefundCause({
      requestStatus: "selected", orderStatus: "approved", deliveryStatus: "assigned",
    })).toBe("buyer_cancel_before_pickup");
    expect(cancellationRefundCause({requestStatus: "selected", orderStatus: "picked_up", deliveryStatus: "en_route_dropoff"})).toBe("buyer_cancel_after_pickup");
    expect(cancellationRefundCause({requestStatus: "completed", orderStatus: "recovery", deliveryStatus: "delivery_exception"})).toBe("buyer_cancel_after_pickup");
    expect(cancellationRefundCause({requestStatus: "completed", orderStatus: "recovery", deliveryStatus: "reattempt_scheduled"})).toBe("buyer_cancel_after_pickup");
    expect(cancellationRefundCause({requestStatus: "completed", orderStatus: "recovery", deliveryStatus: "delivery_exception", pickupOccurred: false})).toBe("buyer_cancel_before_pickup");
  });
});

describe("events, routing, analytics, and timezone boundaries", () => {
  it("separates duplicate/stale/gap events and exposes CAS", () => {
    expect(decideEvent(4, new Set(["dup"]), {
      eventId: "dup", entityVersion: 5, occurredAt: DEMO_NOW,
    }).kind).toBe("duplicate");
    expect(decideEvent(4, new Set(), {
      eventId: "old", entityVersion: 3, occurredAt: DEMO_NOW,
    }).kind).toBe("stale");
    const next = decideEvent(4, new Set(), {
      eventId: "next", entityVersion: 5, occurredAt: DEMO_NOW,
    });
    expect(compareAndSetVersion(4, next)).toBe(5);
    expect(() => compareAndSetVersion(5, next)).toThrow("version_conflict");
  });
  it("filters invalid prices, scores, ETAs, paused merchants, and stale templates", () => {
    const invalid = {
      ...DEMO_CANDIDATES[0]!,
      availability: {...DEMO_CANDIDATES[0]!.availability, paused: false},
      template: {...DEMO_CANDIDATES[0]!.template, itemPriceCents: Number.NaN},
      tagScore: Number.NaN,
      estimatedDeliveryAt: "2026-10-16T23:31:00Z",
    };
    const result = routeRequest({
      candidates: [invalid], nowIso: DEMO_NOW, receivedAt: DEMO_NOW,
      latestAcceptableAt: DEMO_GIFT_REQUEST.latestAcceptableAt,
      budgetCents: 8000, housePickAvailable: false,
    });
    expect(result.eligibleMerchantIds).toEqual([]);
    expect(result.internalReasons.length).toBeGreaterThan(0);
  });
  it("uses field-specific analytics enums", () => {
    expect(sanitizeAnalytics("request_started", {
      occasion: "birthday", budget_bucket: "50-75",
      locality_bucket: "100 Demo Way", token: "opaque-value",
    })?.properties).toEqual({occasion: "birthday", budget_bucket: "50-75"});
    expect(sanitizeAnalytics("payment_state_changed", {from: "authorized", to: "captured", reason_code: "person_name"})?.properties).toEqual({from: "authorized", to: "captured"});
    expect(sanitizeAnalytics("payment_state_changed", {from: "authorized", to: "delivered"})?.properties).toEqual({from: "authorized"});
    expect(sanitizeAnalytics("delivery_state_changed", {from: "assigned", to: "captured"})?.properties).toEqual({from: "assigned"});
  });
  it("handles fall-back and spring-forward DST plus cutoff seconds", () => {
    const fallA = evaluateServiceWindow(
      new Date("2026-11-01T08:30:00Z"), "America/Los_Angeles", "02:00", [],
    );
    const fallB = evaluateServiceWindow(
      new Date("2026-11-01T09:30:00Z"), "America/Los_Angeles", "02:00", [],
    );
    expect([fallA.localTime, fallB.localTime]).toEqual(["01:30:00", "01:30:00"]);
    const beforeSpring = evaluateServiceWindow(
      new Date("2026-03-08T09:59:59Z"), "America/Los_Angeles", "03:00", [],
    );
    const afterSpring = evaluateServiceWindow(
      new Date("2026-03-08T10:00:00Z"), "America/Los_Angeles", "03:00", [],
    );
    expect(beforeSpring.localTime).toBe("01:59:59");
    expect(afterSpring.localTime).toBe("03:00:00");
    expect(captureAllowed("delivered", "authorized", "completed", "delivered")).toBe(true);
  });
});