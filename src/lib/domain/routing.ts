import type {MerchantAvailability,VersionedTemplate} from "./types";
export type RouteCode="merchant_offers"|"house_pick"|"no_match"|"manual_review"|"accept_late"|"cancel_and_refund"|"reattempt"|"leave_safe"|"redelivery"|"suspend";
export interface RoutingDecision{readonly code:RouteCode;readonly publicExplanation:string;readonly internalReasons:readonly string[];readonly eligibleMerchantIds:readonly string[];}
export interface MatchCandidate{readonly availability:MerchantAvailability;readonly template:VersionedTemplate;readonly distanceMiles:number;readonly fitsBudget:boolean;readonly tagScore:number;}
export function routeRequest(candidates:readonly MatchCandidate[],nowIso:string,housePickAvailable:boolean):RoutingDecision{
 const now=Date.parse(nowIso);if(!Number.isFinite(now))throw new RangeError("nowIso must be ISO-8601");const reasons:string[]=[];
 const eligible=candidates.filter(({availability,template,distanceMiles,fitsBudget})=>{if(availability.paused){reasons.push("merchant_paused");return false}if(!template.active){reasons.push("template_inactive");return false}if(distanceMiles>15){reasons.push("outside_radius");return false}if(!fitsBudget){reasons.push("over_budget");return false}if(now-Date.parse(template.updatedAt)>30*86400000){reasons.push("template_stale");return false}return true;}).sort((a,b)=>b.tagScore-a.tagScore).slice(0,3);
 if(eligible.length)return{code:"merchant_offers",publicExplanation:"Nearby shops are preparing up to three gift options.",internalReasons:reasons,eligibleMerchantIds:eligible.map(x=>x.availability.merchantId)};
 if(housePickAvailable)return{code:"house_pick",publicExplanation:"We can prepare a curated backup option.",internalReasons:[...reasons,"no_eligible_merchant_offer"],eligibleMerchantIds:[]};
 return{code:"no_match",publicExplanation:"We could not find a suitable same-day gift within the requested constraints.",internalReasons:[...reasons,"house_pick_unavailable"],eligibleMerchantIds:[]};
}
export function routeDeliveryException(input:{readonly cause:"late"|"damage"|"wrong_address"|"recipient_unavailable";readonly safeDropAuthorized?:boolean}):RoutingDecision{
 const base={internalReasons:[input.cause],eligibleMerchantIds:[]as readonly string[]};
 if(input.cause==="damage")return{...base,code:"redelivery",publicExplanation:"The gift was damaged in transit. We will arrange a replacement or refund."};
 if(input.cause==="recipient_unavailable"&&input.safeDropAuthorized)return{...base,code:"leave_safe",publicExplanation:"The recipient was unavailable, so the gift was left in the authorized safe location."};
 if(input.cause==="wrong_address"||input.cause==="recipient_unavailable")return{...base,code:"reattempt",publicExplanation:"Delivery could not be completed. A reattempt can be arranged."};
 return{...base,code:"cancel_and_refund",publicExplanation:"Delivery is later than promised. The delivery fee will be refunded."};
}
