import {describe,expect,it} from "vitest";
import {ANALYTICS_SCHEMA,autoApprovePhoto,calculateQuote,captureAllowed,decideEvent,decideFirstWrite,decideMissedReadyBy,decidePhoto,decideRefund,deliveryTransitions,evaluateServiceWindow,giftRequestTransitions,mayCancel,orderTransitions,routeDeliveryException,routeRequest,sanitizeAnalytics,toPublicFailure,transition,assessRequestSafety,DEMO_CANDIDATES,DEMO_NOW} from "../../src/lib/domain";

describe("immutable cents pricing",()=>{
 it("waives commission for a merchant's first three completed orders",()=>{const q=calculateQuote(5000,2);expect(q).toEqual({currency:"USD",itemSubtotalCents:5000,curationFeeCents:900,deliveryFeeCents:1200,buyerTotalCents:7100,merchantCommissionCents:0,merchantPayoutCents:5000,commissionWaived:true});expect(Object.isFrozen(q)).toBe(true);});
 it("charges 12% after the waiver without changing buyer fees",()=>{const q=calculateQuote(5001,3);expect(q.merchantCommissionCents).toBe(600);expect(q.merchantPayoutCents).toBe(4401);expect(q.buyerTotalCents).toBe(7101);});
 it.each([-1,1.2,Number.MAX_SAFE_INTEGER+1])("rejects invalid cents: %s",value=>expect(()=>calculateQuote(value,0)).toThrow(RangeError));
});

describe("closed lifecycle transitions",()=>{
 it("supports the happy path and blocks impossible jumps",()=>{expect(transition("request",giftRequestTransitions,"draft","matching")).toBe("matching");expect(transition("order",orderTransitions,"courier_assigned","picked_up")).toBe("picked_up");expect(()=>transition("order",orderTransitions,"confirmed","delivered")).toThrow("Invalid order transition");});
 it("keeps terminal delivery states terminal",()=>expect(deliveryTransitions.delivered).toEqual([]));
 it("limits cancellation by stage",()=>{expect(mayCancel("before_pickup","buyer")).toBe(true);expect(mayCancel("after_pickup","buyer")).toBe(false);expect(mayCancel("after_pickup","platform")).toBe(true);});
});

describe("races and idempotency",()=>{
 it("ignores duplicate and out-of-order events",()=>{expect(decideEvent(4,new Set(["evt_old"]),{eventId:"evt_old",entityVersion:5,occurredAt:DEMO_NOW}).kind).toBe("duplicate");expect(decideEvent(4,new Set(),{eventId:"evt_future",entityVersion:6,occurredAt:DEMO_NOW}).kind).toBe("out_of_order");expect(decideEvent(4,new Set(),{eventId:"evt_next",entityVersion:5,occurredAt:DEMO_NOW}).kind).toBe("apply");});
 it("makes first decision win",()=>expect(decideFirstWrite("approved","rejected")).toEqual({accepted:false,value:"approved"}));
 it("does not let a late reject override auto approval",()=>{const auto=autoApprovePhoto(undefined,"2026-10-16T17:05:01Z","2026-10-16T17:05:00Z")!;expect(decidePhoto(auto,{decision:"rejected",source:"buyer",decidedAt:"2026-10-16T17:05:02Z"})).toEqual({accepted:false,value:auto});});
});

describe("refund responsibility and recovery",()=>{
 it("refunds only the delivery fee for courier lateness",()=>expect(decideRefund({cause:"courier_late",itemCents:5000,paymentCaptured:true})).toMatchObject({amountCents:1200,responsibleParty:"courier",remedy:"partial_refund"}));
 it("offers redelivery and full value after courier damage",()=>expect(decideRefund({cause:"courier_damaged",itemCents:5000,paymentCaptured:true})).toMatchObject({amountCents:7100,responsibleParty:"courier",remedy:"redelivery"}));
 it("requires review at the configured high-value threshold",()=>expect(decideRefund({cause:"platform_failure",itemCents:19_000,paymentCaptured:true})).toMatchObject({requiresManualApproval:true}));
 it("supports accept-late and cancel branches",()=>{expect(decideMissedReadyBy("cancel")).toEqual({route:"cancel_and_refund"});expect(decideMissedReadyBy("accept_late","2026-10-16T19:00:00Z").route).toBe("accept_late");});
});

describe("matching, delivery, and capture",()=>{
 it("returns at most three scored active nearby candidates",()=>{const result=routeRequest(DEMO_CANDIDATES,DEMO_NOW,true);expect(result.code).toBe("merchant_offers");expect(result.eligibleMerchantIds).toEqual(["merchant_botanical","merchant_coffee"]);expect(result.internalReasons).toContain("merchant_paused");});
 it("falls back to house pick, then no match",()=>{expect(routeRequest([],DEMO_NOW,true).code).toBe("house_pick");expect(routeRequest([],DEMO_NOW,false).code).toBe("no_match");});
 it("routes unavailable recipients safely",()=>{expect(routeDeliveryException({cause:"recipient_unavailable",safeDropAuthorized:true}).code).toBe("leave_safe");expect(routeDeliveryException({cause:"wrong_address"}).code).toBe("reattempt");});
 it("allows capture only for authorized payment at pickup",()=>{expect(captureAllowed("picked_up","authorized")).toBe(true);expect(captureAllowed("assigned","authorized")).toBe(false);});
});

describe("privacy and risk",()=>{
 it("emits only event allowlisted primitives",()=>{const event=sanitizeAnalytics("request_started",{occasion:"birthday",budget_bucket:"50-75",address:"100 Demo Way",token:"secret",extra:"drop"});expect(event.properties).toEqual({occasion:"birthday",budget_bucket:"50-75"});expect(Object.keys(ANALYTICS_SCHEMA)).toContain(event.name);});
 it("maps sensitive internal causes to generic public failures",()=>{expect(toPublicFailure("recipient_refused")).toEqual({code:"request_blocked",message:"This request cannot be completed."});expect(toPublicFailure("database_stack_trace").code).toBe("try_again");});
 it("blocks repeats and reviews risk without leaking reasons",()=>{expect(assessRequestSafety({recipientBlocked:true,priorRefusals:0,fraudScore:0,moderationFlag:false})).toEqual({route:"suspend",publicCode:"request_blocked"});expect(assessRequestSafety({recipientBlocked:false,priorRefusals:0,fraudScore:.9,moderationFlag:false}).route).toBe("review");});
});

describe("local cutoff",()=>{
 it("evaluates Friday cutoff in the merchant timezone across DST-capable Intl",()=>{const before=evaluateServiceWindow(new Date("2026-10-16T22:59:00Z"),"America/Los_Angeles","16:00");const after=evaluateServiceWindow(new Date("2026-10-16T23:01:00Z"),"America/Los_Angeles","16:00");expect(before).toMatchObject({open:true,localWeekday:"Fri"});expect(after).toMatchObject({open:false,reason:"after_cutoff"});});
});
