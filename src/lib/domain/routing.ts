import {DomainError} from "./errors";
import {CURATION_FEE_CENTS, DELIVERY_FEE_CENTS, assertCents, parseIsoInstant} from "./money";
import {projectPublicOutcome, type PublicOutcome} from "./privacy";
import {evaluateServiceWindow} from "./time";
import type {MerchantAvailability, VersionedTemplate} from "./types";

export type RouteCode =
  | "merchant_offers" | "house_pick" | "no_match" | "manual_review"
  | "accept_late" | "cancel_and_refund" | "reattempt" | "leave_safe" | "redelivery";
export interface RoutingDecision {
  readonly code: RouteCode;
  readonly publicExplanation: string;
  readonly receivedAt?: string;
  readonly internalReasons: readonly string[];
  readonly eligibleMerchantIds: readonly string[];
}
export function toPublicRoutingDecision(decision: RoutingDecision): PublicOutcome {
  if (decision.code === "no_match") {
    if (!decision.receivedAt) throw new DomainError("public_projection_invalid", "no-match route requires receivedAt");
    return projectPublicOutcome({kind: "no_match", receivedAt: decision.receivedAt});
  }
  if (decision.code === "manual_review") {
    if (!decision.receivedAt) throw new DomainError("public_projection_invalid", "manual-review route requires receivedAt");
    return projectPublicOutcome({kind: "failure", code: "moderation_hold", receivedAt: decision.receivedAt});
  }
  return projectPublicOutcome({kind: "route", code: decision.code, message: decision.publicExplanation});
}
export interface MatchCandidate {
  readonly availability: MerchantAvailability;
  readonly template: VersionedTemplate;
  readonly distanceMiles: number;
  readonly tagScore: number;
  readonly estimatedDeliveryAt: string;
}
export interface RouteRequestInput {
  readonly candidates: readonly MatchCandidate[];
  readonly nowIso: string;
  readonly receivedAt: string;
  readonly latestAcceptableAt: string;
  readonly budgetCents: number;
  readonly housePickAvailable: boolean;
}
function delayedNoMatch(receivedAt: string, reasons: readonly string[]): RoutingDecision {
  return {
    code: "no_match",
    publicExplanation: "No suitable same-day option is available for this request.",
    receivedAt, internalReasons: reasons, eligibleMerchantIds: [],
  };
}
export function routeRequest(input: RouteRequestInput): RoutingDecision {
  const now = parseIsoInstant(input.nowIso, "nowIso");
  parseIsoInstant(input.receivedAt, "receivedAt");
  const latest = parseIsoInstant(input.latestAcceptableAt, "latestAcceptableAt");
  const budget = assertCents(input.budgetCents, "budgetCents");
  if (latest <= now) return delayedNoMatch(input.receivedAt, ["latest_time_elapsed"]);
  const reasons: string[] = [];
  const eligible = input.candidates.filter(({availability, template, distanceMiles, tagScore, estimatedDeliveryAt}) => {
    if (availability.paused) { reasons.push("merchant_paused"); return false; }
    if (!template.active) { reasons.push("template_inactive"); return false; }
    if (!Number.isFinite(distanceMiles) || distanceMiles < 0 || distanceMiles > 15) {
      reasons.push("outside_radius"); return false;
    }
    if (!Number.isFinite(tagScore) || tagScore < 0) { reasons.push("score_invalid"); return false; }
    try {
      if (assertCents(template.itemPriceCents, "template.itemPriceCents")
          + CURATION_FEE_CENTS + DELIVERY_FEE_CENTS > budget) {
        reasons.push("over_budget"); return false;
      }
    } catch {
      reasons.push("price_invalid"); return false;
    }
    let eta: number;
    let updatedAt: number;
    try {
      eta = parseIsoInstant(estimatedDeliveryAt, "estimatedDeliveryAt");
      updatedAt = parseIsoInstant(template.updatedAt, "template.updatedAt");
    } catch {
      reasons.push("time_invalid"); return false;
    }
    if (eta < now || eta > latest) { reasons.push("outside_delivery_window"); return false; }
    if (now - updatedAt > 30 * 86_400_000) { reasons.push("template_stale"); return false; }
    try {
      if (!evaluateServiceWindow(new Date(now), availability.timezone, availability.cutoffLocalTime).open) {
        reasons.push("merchant_closed"); return false;
      }
    } catch {
      reasons.push("merchant_schedule_invalid"); return false;
    }
    return true;
  }).sort((a, b) => b.tagScore - a.tagScore).slice(0, 3);

  if (eligible.length) return {
    code: "merchant_offers",
    publicExplanation: "Nearby shops are preparing up to three gift options.",
    internalReasons: reasons,
    eligibleMerchantIds: eligible.map(item => item.availability.merchantId),
  };
  if (input.housePickAvailable) return {
    code: "house_pick", publicExplanation: "We can prepare a curated backup option.",
    internalReasons: [...reasons, "no_eligible_merchant_offer"], eligibleMerchantIds: [],
  };
  return delayedNoMatch(input.receivedAt, [...reasons, "house_pick_unavailable"]);
}
export function routeDeliveryException(input: {
  readonly cause: "late" | "damage" | "wrong_address" | "recipient_unavailable";
  readonly safeDropAuthorized?: boolean;
}): RoutingDecision {
  const base = {internalReasons: [input.cause], eligibleMerchantIds: [] as readonly string[]};
  if (input.cause === "damage") return {
    ...base, code: "redelivery",
    publicExplanation: "The gift was damaged in transit. We will arrange a replacement or refund.",
  };
  if (input.cause === "recipient_unavailable" && input.safeDropAuthorized) return {
    ...base, code: "leave_safe",
    publicExplanation: "The recipient was unavailable, so the gift was left in the authorized safe location.",
  };
  if (input.cause === "wrong_address" || input.cause === "recipient_unavailable") return {
    ...base, code: "reattempt",
    publicExplanation: "Delivery could not be completed. A reattempt can be arranged.",
  };
  return {
    ...base, code: "accept_late",
    publicExplanation: "Delivery is taking longer than promised. The delivery fee will be refunded.",
  };
}