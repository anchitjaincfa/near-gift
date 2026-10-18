import type {MatchCandidate} from "./routing";
import type {GiftRequest, GiftRequestId, MerchantId, TemplateId} from "./types";

const merchantId = (value: string) => value as MerchantId;
const templateId = (value: string) => value as TemplateId;
export const DEMO_NOW = "2026-10-16T17:00:00.000Z";
export const DEMO_GIFT_REQUEST: GiftRequest = Object.freeze({
  id: "req_demo_birthday" as GiftRequestId,
  version: 1,
  status: "matching",
  occasion: "birthday",
  traits: {ageBand: "adult", interests: ["plants", "coffee"], dislikes: ["perfume"]},
  budgetCents: 8000,
  address: {
    deliveryLine: "100 Demo Way", locality: "Demo City",
    region: "CA", postalCode: "00000", country: "US",
  },
  latestAcceptableAt: "2026-10-16T23:30:00.000Z",
  createdAt: DEMO_NOW,
} satisfies GiftRequest);
export const DEMO_CANDIDATES: readonly MatchCandidate[] = Object.freeze([
  {
    availability: {merchantId: merchantId("merchant_botanical"), paused: false, completedOrders: 1, cutoffLocalTime: "16:00", timezone: "America/Los_Angeles"},
    template: {id: templateId("tpl_plant"), merchantId: merchantId("merchant_botanical"), version: 3, active: true, updatedAt: "2026-10-10T12:00:00.000Z", itemPriceCents: 5200, tags: ["plants", "birthday"]},
    distanceMiles: 2.4, tagScore: 0.94, estimatedDeliveryAt: "2026-10-16T22:30:00.000Z",
  },
  {
    availability: {merchantId: merchantId("merchant_coffee"), paused: false, completedOrders: 8, cutoffLocalTime: "17:00", timezone: "America/Los_Angeles"},
    template: {id: templateId("tpl_coffee"), merchantId: merchantId("merchant_coffee"), version: 7, active: true, updatedAt: "2026-10-12T12:00:00.000Z", itemPriceCents: 4700, tags: ["coffee", "thank_you"]},
    distanceMiles: 4.1, tagScore: 0.86, estimatedDeliveryAt: "2026-10-16T23:00:00.000Z",
  },
  {
    availability: {merchantId: merchantId("merchant_paused"), paused: true, completedOrders: 2, cutoffLocalTime: "16:00", timezone: "America/Los_Angeles"},
    template: {id: templateId("tpl_paused"), merchantId: merchantId("merchant_paused"), version: 1, active: true, updatedAt: "2026-10-15T12:00:00.000Z", itemPriceCents: 3900, tags: ["birthday"]},
    distanceMiles: 1.1, tagScore: 0.99, estimatedDeliveryAt: "2026-10-16T21:30:00.000Z",
  },
] satisfies readonly MatchCandidate[]);