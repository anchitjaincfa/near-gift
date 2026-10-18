import {CURATION_FEE_CENTS, DELIVERY_FEE_CENTS, assertCents} from "./money";
import {evaluateServiceWindow} from "./time";
import type {MerchantAvailability, VersionedTemplate} from "./types";

export type RouteCode =
  | "merchant_offers" | "house_pick" | "no_match" | "manual_review"
  | "accept_late" | "cancel_and_refund" | "reattempt" | "leave_safe"
  | "redelivery";
export interface RoutingDecision {
  readonly code: RouteCode;
  readonly publicExplanation: string;
  /** Server-only diagnostics: always remove with toPublicRoutingDecision. */
  readonly internalReasons: readonly string[];
  /** Server-only identifiers: always remove with toPublicRoutingDecision. */
  readonly eligibleMerchantIds: readonly string[];
}
export interface PublicRoutingDecision {
  readonly code: RouteCode;
  readonly explanation: string;
}
export function toPublicRoutingDecision(decision: RoutingDecision): PublicRoutingDecision {
  return Object.freeze({code: decision.code, explanation: decision.publicExplanation});
}
export interface MatchCandidate {
  readonly availability: MerchantAvailability;
  readonly template: VersionedTemplate;
  readonly distanceMiles: number;
  readonly tagScore: number;
}
export interface RouteRequestInput {
  readonly candidates: readonly MatchCandidate[];
  readonly nowIso: string;
  readonly latestAcceptableAt: string;
  readonly budgetCents: number;
  readonly housePickAvailable: boolean;
}
export function routeRequest(input: RouteRequestInput): RoutingDecision {
  const now = Date.parse(input.nowIso);
  const latest = Date.parse(input.latestAcceptableAt);
  const budget = assertCents(input.budgetCents, "budgetCents");
  if (!Number.isFinite(now) || !Number.isFinite(latest)) throw new RangeError("request timestamps must be ISO-8601");
  if (latest <= now) return {
    code: "no_match", publicExplanation: "No suitable same-day option is available for this request.",
    internalReasons: ["latest_time_elapsed"], eligibleMerchantIds: [],
  };
  const reasons: string[] = [];
  const eligible = input.candidates.filter(({availability, template, distanceMiles}) => {
    if (availability.paused) { reasons.push("merchant_paused"); return false; }
    if (!template.active) { reasons.push("template_inactive"); return false; }
    if (!Number.isFinite(distanceMiles) || distanceMiles > 15) { reasons.push("outside_radius"); return false; }
    if (template.itemPriceCents + CURATION_FEE_CENTS + DELIVERY_FEE_CENTS > budget) {
      reasons.push("over_budget"); return false;
    }
    const updatedAt = Date.parse(template.updatedAt);
    if (!Number.isFinite(updatedAt) || now - updatedAt > 30 * 86_400_000) {
      reasons.push("template_stale"); return false;
    }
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
  return {
    code: "no_match",
    publicExplanation: "No suitable same-day option is available for this request.",
    internalReasons: [...reasons, "house_pick_unavailable"], eligibleMerchantIds: [],
  };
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
