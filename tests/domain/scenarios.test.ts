import {describe, expect, it} from "vitest";
import {
  DEMO_SCENARIOS, assessRequestSafety, autoApprovePhoto, calculateQuote, cancellationRefundCause,
  captureAllowed, compareAndSetVersion, decideEvent, decideFirstWrite,
  decideMissedReadyBy, decidePhoto, decideRefund, decideRefundApplication,
  evaluateServiceWindow, mayCancel, offerTransitions, orderTransitions, paymentTransitions,
  projectPublicOutcome, routeDeliveryException, routeRequest, sanitizeAnalytics,
  scenarioById, toPublicRoutingDecision, transition,
} from "../../src/lib/domain";
import type {FulfillmentAttempt, Payment, Refund} from "../../src/lib/domain";

const q = (orders = 0, item = 5000) => calculateQuote({
  id: "q" as any, requestId: "r" as any, offerId: "o" as any,
  merchantId: "m" as any, templateId: "t" as any, templateVersion: 1,
  pricedAt: "2026-10-16T17:00:00Z",
  expiresAt: "2026-10-16T17:10:00Z",
  itemSubtotalCents: item, merchantCompletedOrders: orders,
  ...(orders < 3 ? {
    commissionWaiver: {
      reservationId: `waiver_${orders + 1}`,
      slot: (orders + 1) as 1 | 2 | 3,
      expectedLedgerVersion: 1,
    },
  } : {}),
});
const pay = (overrides: Partial<Payment> = {}): Payment => ({
  id: "p" as any, version: 1, orderId: "order" as any,
  quoteId: q().id, status: "captured",
  authorizedCents: 7100, capturedCents: 7100, refundedCents: 0,
  ...overrides,
});
const photoAttempt: FulfillmentAttempt = {
  orderId: "order" as any, attempt: 1, kind: "initial", photoRef: "photo_initial",
};
const routeEmpty = (housePickAvailable: boolean) => routeRequest({
  candidates: [], nowIso: "2026-10-16T17:00:00Z", receivedAt: "2026-10-16T17:00:00Z",
  latestAcceptableAt: "2026-10-16T23:00:00Z",
  budgetCents: 8000, housePickAvailable,
});

const behavior: Record<number, () => readonly string[]> = {
  1: () => {
    expect(q(2).commissionWaived).toBe(true);
    expect(captureAllowed("picked_up", "authorized", "selected", "picked_up")).toBe(true);
    expect(transition("order", orderTransitions, "picked_up", "delivered")).toBe("delivered");
    return ["commission_waived", "captured_on_pickup", "delivered"];
  },
  2: () => {
    expect(q(3)).toMatchObject({merchantCommissionCents: 600, merchantPayoutCents: 4400});
    return ["commission_12_percent", "merchant_payout_net"];
  },
  3: () => {
    expect(transition("offer", offerTransitions, "selected", "superseded")).toBe("superseded");
    expect(transition("offer", offerTransitions, "proposed", "selected")).toBe("selected");
    return ["offer_superseded", "next_offer_selected"];
  },
  4: () => {
    expect(decideFirstWrite("selected", "confirmed")).toEqual({accepted: false, value: "selected"});
    expect(decideEvent(2, new Set(), {eventId: "late", entityVersion: 2, occurredAt: "2026-10-16T17:00:00Z"}).kind).toBe("stale");
    return ["first_write_wins", "late_event_ignored"];
  },
  5: () => {
    expect(transition("offer", offerTransitions, "selected", "expired")).toBe("expired");
    expect(() => transition("offer", offerTransitions, "expired", "merchant_confirmed")).toThrow();
    expect(() => transition("payment", paymentTransitions, "captured", "captured")).toThrow();
    expect(() => transition("payment", paymentTransitions, "authorized", "authorization_pending")).toThrow();
    expect(decideEvent(3, new Set(), {eventId: "late-confirm", entityVersion: 3, occurredAt: "2026-10-16T17:01:00Z"}).kind).toBe("stale");
    return ["expired_offer_ignored", "buyer_not_double_charged"];
  },
  6: () => {
    expect(routeEmpty(true).code).toBe("house_pick");
    return ["house_pick"];
  },
  7: () => {
    const route = routeEmpty(false);
    expect(route.code).toBe("no_match");
    const decision = decideRefund({cause: "no_match", quote: q(), paymentStatus: "authorized"});
    expect(decideRefundApplication({
      payment: pay({status: "authorized", capturedCents: 0}),
      decision, idempotencyKey: "idem_no_match",
      existingRefunds: [], existingSettlements: [],
    }).kind).toBe("void");
    return ["no_match", "authorization_voided"];
  },
  8: () => {
    expect(transition("order", orderTransitions, "awaiting_approval", "awaiting_photo")).toBe("awaiting_photo");
    const replacement = {...photoAttempt, attempt: 2, kind: "replacement" as const, photoRef: "photo_replacement"};
    const result = decidePhoto(undefined, 2, replacement, {
      decision: "approved", source: "buyer", decidedAt: "2026-10-16T17:01:00Z",
    }, "2026-10-16T17:05:00Z");
    expect(result.value).toMatchObject(replacement);
    return ["awaiting_photo", "replacement_photo"];
  },
  9: () => {
    expect(transition("order", orderTransitions, "awaiting_approval", "cancelled")).toBe("cancelled");
    expect(decideRefund({
      cause: "photo_rejected_no_remedy", quote: q(), paymentStatus: "captured",
    }).amountCents).toBe(7100);
    return ["cancelled", "full_refund"];
  },
  10: () => {
    const auto = autoApprovePhoto(undefined, 1, photoAttempt, "2026-10-16T17:05:01Z", "2026-10-16T17:05:00Z")!;
    expect(decidePhoto(auto, 2, photoAttempt, {decision: "rejected", source: "buyer", decidedAt: "2026-10-16T17:05:02Z"}, "2026-10-16T17:05:00Z")).toMatchObject({accepted: false, reason: "already_decided", value: {decision: "approved"}});
    const reject = decidePhoto(undefined, 1, photoAttempt, {decision: "rejected", source: "buyer", decidedAt: "2026-10-16T17:04:00Z"}, "2026-10-16T17:05:00Z").value;
    expect(autoApprovePhoto(reject, 2, photoAttempt, "2026-10-16T17:05:01Z", "2026-10-16T17:05:00Z")).toEqual(reject);
    expect(decidePhoto(undefined, 1, photoAttempt, {decision: "rejected", source: "buyer", decidedAt: "2026-10-16T17:05:00Z"}, "2026-10-16T17:05:00Z")).toMatchObject({accepted: false, reason: "deadline_elapsed"});
    return ["first_write_wins"];
  },
  11: () => {
    expect(decideMissedReadyBy(
      "accept_late", "2026-10-16T17:00:00Z",
      "2026-10-16T18:00:00Z", "2026-10-16T19:00:00Z",
    ).route).toBe("accept_late");
    expect(decideMissedReadyBy("cancel", "2026-10-16T17:00:00Z").route).toBe("cancel_and_refund");
    expect(decideRefund({
      cause: "merchant_missed_ready_by", quote: q(), paymentStatus: "authorized",
    }).remedy).toBe("void_authorization");
    return ["buyer_choice", "refund_available"];
  },
  12: () => {
    expect(decideRefund({
      cause: "courier_late", quote: q(), paymentStatus: "captured",
    })).toMatchObject({amountCents: 1200, responsibleParty: "courier"});
    return ["delivery_fee_refund", "courier_responsible"];
  },
  13: () => {
    expect(decideRefund({
      cause: "courier_damaged", quote: q(), paymentStatus: "captured",
      damageResolution: "redelivery",
    }).remedy).toBe("redelivery");
    expect(decideRefund({
      cause: "courier_damaged", quote: q(), paymentStatus: "captured",
      damageResolution: "refund",
    }).amountCents).toBe(7100);
    return ["redelivery", "full_refund_available"];
  },
  14: () => {
    expect(decideEvent(2, new Set(["x"]), {
      eventId: "x", entityVersion: 3, occurredAt: "2026-10-16T17:00:00Z",
    }).kind).toBe("duplicate");
    const next = decideEvent(2, new Set(), {
      eventId: "y", entityVersion: 3, occurredAt: "2026-10-16T17:00:00Z",
    });
    expect(compareAndSetVersion(2, next)).toBe(3);
    return ["idempotent", "version_guarded"];
  },
  15: () => {
    expect(mayCancel("before_selection", "buyer")).toBe(true);
    expect(mayCancel("before_confirmation", "buyer")).toBe(true);
    expect(mayCancel("before_pickup", "buyer")).toBe(true);
    expect(mayCancel("after_pickup", "buyer")).toBe(false);
    expect(cancellationRefundCause({
      requestStatus: "selected", orderStatus: "picked_up",
    })).toBe("buyer_cancel_after_pickup");
    return ["stage_policy", "post_pickup_restricted"];
  },
  16: () => {
    expect(routeDeliveryException({cause: "wrong_address"}).code).toBe("reattempt");
    expect(decideRefund({
      cause: "wrong_address", quote: q(), paymentStatus: "captured",
    }).responsibleParty).toBe("buyer");
    return ["reattempt", "buyer_responsible"];
  },
  17: () => {
    expect(routeDeliveryException({
      cause: "recipient_unavailable", safeDropAuthorized: true,
    }).code).toBe("leave_safe");
    return ["leave_safe_when_authorized"];
  },
  18: () => {
    const receivedAt = "2026-10-16T17:00:00Z";
    const blocked = projectPublicOutcome({kind: "failure", code: "recipient_blocked", receivedAt});
    const normal = toPublicRoutingDecision(routeEmpty(false));
    expect(blocked).toEqual(normal);
    expect(blocked.notBefore).toBe("2026-10-16T17:00:20.000Z");
    return ["no_match", "indistinguishable_public_outcome", "delayed_response"];
  },
  19: () => {
    const result = assessRequestSafety({
      recipientBlocked: false, priorRefusals: 2, fraudScore: 0,
      moderationFlag: false, receivedAt: "2026-10-16T17:00:00Z",
    });
    expect(result).toEqual({route: "no_match", notBefore: "2026-10-16T17:00:20.000Z"});
    const normal = toPublicRoutingDecision(routeEmpty(false));
    expect(projectPublicOutcome({
      kind: "failure", code: "repeat_refusal", receivedAt: "2026-10-16T17:00:00Z",
    })).toEqual(normal);
    return ["no_match", "indistinguishable_public_outcome", "delayed_response"];
  },
  20: () => {
    expect(assessRequestSafety({
      recipientBlocked: true, priorRefusals: 0, fraudScore: 0.9,
      moderationFlag: false, receivedAt: "2026-10-16T17:00:00Z",
    }).route).toBe("review");
    expect(captureAllowed("picked_up", "authorized", "under_review", "picked_up")).toBe(false);
    return ["manual_review", "no_capture"];
  },
  21: () => {
    expect(assessRequestSafety({
      recipientBlocked: true, priorRefusals: 0, fraudScore: 0,
      moderationFlag: true, receivedAt: "2026-10-16T17:00:00Z",
    }).route).toBe("review");
    expect(projectPublicOutcome({
      kind: "failure", code: "moderation_hold", receivedAt: "2026-10-16T17:00:00Z",
    }).code).toBe("request_needs_review");
    return ["manual_review", "generic_public_failure"];
  },
  22: () => {
    const decision = decideRefund({
      cause: "courier_late", quote: q(), paymentStatus: "captured",
    });
    const prior: Refund = {
      id: "refund" as any, version: 1, idempotencyKey: "idem_same",
      paymentId: pay().id, quoteId: q().id, status: "succeeded",
      amountCents: 1200, createdAt: "2026-10-16T17:00:00Z",
    };
    expect(decideRefundApplication({
      payment: pay(), decision, idempotencyKey: "idem_same",
      existingRefunds: [prior], existingSettlements: [],
    }).kind).toBe("duplicate");
    return ["idempotent", "single_refund"];
  },
  23: () => {
    const high = q(3, 19_000);
    const decision = decideRefund({
      cause: "platform_failure", quote: high, paymentStatus: "captured",
    });
    expect(decision.requiresManualApproval).toBe(true);
    const highPayment = pay({
      quoteId: high.id, authorizedCents: 21_100, capturedCents: 21_100,
    });
    expect(decideRefundApplication({
      payment: highPayment, decision, idempotencyKey: "idem_high",
      existingRefunds: [], existingSettlements: [],
    })).toEqual({kind: "rejected", reason: "manual_approval_required"});
    return ["manual_approval"];
  },
  24: () => {
    const fallA = evaluateServiceWindow(
      new Date("2026-11-01T08:30:00Z"), "America/Los_Angeles", "02:00", [],
    );
    const fallB = evaluateServiceWindow(
      new Date("2026-11-01T09:30:00Z"), "America/Los_Angeles", "02:00", [],
    );
    const springBefore = evaluateServiceWindow(new Date("2026-03-08T09:59:59Z"), "America/Los_Angeles", "02:30", []);
    const springAfter = evaluateServiceWindow(new Date("2026-03-08T10:00:00Z"), "America/Los_Angeles", "02:30", []);
    const friday = evaluateServiceWindow(new Date("2026-10-16T22:59:59Z"), "America/Los_Angeles", "16:00");
    expect([fallA.localTime, fallB.localTime]).toEqual(["01:30:00", "01:30:00"]);
    expect(springBefore).toMatchObject({open: true, reason: "before_cutoff"});
    expect(springAfter).toMatchObject({open: false, reason: "after_cutoff"});
    expect(friday).toMatchObject({open: true, localWeekday: "Fri"});
    const lateCandidate: any = {
      availability: {merchantId: "m", paused: false, completedOrders: 0, cutoffLocalTime: "16:00", timezone: "America/Los_Angeles"},
      template: {id: "t", merchantId: "m", version: 1, active: true, updatedAt: "2026-10-16T16:00:00Z", itemPriceCents: 1000, tags: []},
      distanceMiles: 1, tagScore: 1, estimatedDeliveryAt: "2026-10-16T23:01:00Z",
    };
    expect(routeRequest({
      candidates: [lateCandidate], nowIso: "2026-10-16T17:00:00Z", receivedAt: "2026-10-16T17:00:00Z",
      latestAcceptableAt: "2026-10-16T23:00:00Z",
      budgetCents: 8000, housePickAvailable: false,
    }).internalReasons).toContain("outside_delivery_window");
    return ["timezone_aware", "latest_time_preserved"];
  },
  25: () => {
    const base: any = {
      availability: {merchantId: "m", paused: false, completedOrders: 0, cutoffLocalTime: "16:00", timezone: "America/Los_Angeles"},
      template: {id: "t", merchantId: "m", version: 1, active: true, updatedAt: "2020-01-01T00:00:00Z", itemPriceCents: 1000, tags: []},
      distanceMiles: 1, tagScore: 1, estimatedDeliveryAt: "2026-10-16T22:00:00Z",
    };
    const run = (candidate: any) => routeRequest({
      candidates: [candidate], nowIso: "2026-10-16T17:00:00Z", receivedAt: "2026-10-16T17:00:00Z",
      latestAcceptableAt: "2026-10-16T23:00:00Z",
      budgetCents: 8000, housePickAvailable: false,
    });
    expect(run({...base, availability: {...base.availability, paused: true}}).internalReasons)
      .toContain("merchant_paused");
    expect(run(base).internalReasons).toContain("template_stale");
    return ["merchant_filtered", "template_filtered"];
  },
  26: () => {
    const event = sanitizeAnalytics("request_started", {
      occasion: "birthday", budget_bucket: "50-75",
      locality_bucket: "100 Demo Way", token: "opaque-token",
      workspace: "private-workspace",
    });
    expect(event?.properties).toEqual({occasion: "birthday", budget_bucket: "50-75"});
    return ["allowlist_only", "no_pii", "no_tokens"];
  },
};

describe("26 canonical demo scenarios", () => {
  it("has exactly one behavioral harness for every stable scenario id", () => {
    const ids = Array.from({length: 26}, (_, index) => index + 1);
    expect(DEMO_SCENARIOS.map(item => item.id)).toEqual(ids);
    expect(Object.keys(behavior).map(Number)).toEqual(ids);
  });
  it.each(DEMO_SCENARIOS)(
    "$id $slug proves every declared expected tag",
    scenario => {
      expect(scenarioById(scenario.id)).toBe(scenario);
      expect(behavior[scenario.id]!()).toEqual(scenario.expected);
    },
  );
});