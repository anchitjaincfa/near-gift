export const ANALYTICS_SCHEMA={
 request_started:["occasion","budget_bucket","locality_bucket"],
 request_routed:["route_code","eligible_count"],
 offer_selected:["offer_rank","item_price_bucket"],
 merchant_confirmed:["response_minutes_bucket"],
 photo_decided:["decision","decision_source"],
 payment_state_changed:["from","to","reason_code"],
 delivery_state_changed:["from","to","reason_code"],
 refund_decided:["reason_code","responsible_party","amount_bucket","manual_review"],
}as const;
export type AnalyticsEventName=keyof typeof ANALYTICS_SCHEMA;
export type AnalyticsPrimitive=string|number|boolean|null;
export interface AnalyticsEvent{readonly name:AnalyticsEventName;readonly properties:Readonly<Record<string,AnalyticsPrimitive>>;}
const NEVER_COLLECT=new Set(["email","phone","name","recipient_name","deliveryLine","delivery_line","address","postalCode","postal_code","photoRef","photo_url","whyFit","why_fit","message","interests","dislikes","dietaryNotes","token","session"]);
export function sanitizeAnalytics(name:AnalyticsEventName,input:Readonly<Record<string,unknown>>):AnalyticsEvent{
 const allowed=new Set<string>(ANALYTICS_SCHEMA[name]);const properties:Record<string,AnalyticsPrimitive>={};
 for(const [key,value]of Object.entries(input)){if(NEVER_COLLECT.has(key)||!allowed.has(key))continue;if(value===null||typeof value==="string"||typeof value==="number"||typeof value==="boolean")properties[key]=value;}
 return Object.freeze({name,properties:Object.freeze(properties)});
}
export type PublicFailureCode="not_available"|"payment_not_completed"|"request_needs_review"|"delivery_issue"|"try_again"|"request_blocked";
const PUBLIC_FAILURES:Readonly<Record<string,{readonly code:PublicFailureCode;readonly message:string}>>={
 no_eligible_merchant:{code:"not_available",message:"No suitable same-day option is available for this request."},
 template_stale:{code:"not_available",message:"That option is no longer available."},
 merchant_declined:{code:"not_available",message:"The selected shop could not confirm this order."},
 payment_declined:{code:"payment_not_completed",message:"Payment could not be completed. Try another payment method."},
 fraud_review:{code:"request_needs_review",message:"This request needs a brief review before it can continue."},
 moderation_hold:{code:"request_needs_review",message:"This request needs a brief review before it can continue."},
 courier_late:{code:"delivery_issue",message:"Delivery is taking longer than expected. Recovery options are available."},
 courier_damage:{code:"delivery_issue",message:"There was a delivery problem. Replacement or refund options are available."},
 recipient_blocked:{code:"request_blocked",message:"This request cannot be completed."},
 recipient_refused:{code:"request_blocked",message:"This request cannot be completed."},
};
const FALLBACK={code:"try_again",message:"Something went wrong. Please try again."}as const;
export function toPublicFailure(internalCode:string):{readonly code:PublicFailureCode;readonly message:string}{return PUBLIC_FAILURES[internalCode]??FALLBACK;}
