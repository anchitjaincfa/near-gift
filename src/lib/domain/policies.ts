import type {DeliveryStatus,OrderStatus,PaymentStatus,GiftRequestStatus} from "./types";
export type PhotoDecision="approved"|"rejected";
export interface TimedDecision{readonly decision:PhotoDecision;readonly source:"buyer"|"auto";readonly decidedAt:string;}
export function decidePhoto(current:TimedDecision|undefined,incoming:TimedDecision,deadlineIso:string):{readonly accepted:boolean;readonly value:TimedDecision}{
 if(current)return{accepted:false,value:current};
 const at=Date.parse(incoming.decidedAt),deadline=Date.parse(deadlineIso);if(!Number.isFinite(at)||!Number.isFinite(deadline))throw new RangeError("timestamps must be ISO-8601");
 if(incoming.source==="buyer"&&at>=deadline)return{accepted:false,value:Object.freeze({decision:"approved",source:"auto",decidedAt:deadlineIso})};
 return{accepted:true,value:Object.freeze(incoming)};
}
export function autoApprovePhoto(current:TimedDecision|undefined,nowIso:string,deadlineIso:string):TimedDecision|undefined{
 if(current)return current;const now=Date.parse(nowIso),deadline=Date.parse(deadlineIso);
 if(!Number.isFinite(now)||!Number.isFinite(deadline))throw new RangeError("timestamps must be ISO-8601");
 return now>=deadline?Object.freeze({decision:"approved",source:"auto",decidedAt:deadlineIso}as const):undefined;
}
export type ReadyByDecision={readonly route:"accept_late";readonly newReadyBy:string}|{readonly route:"cancel_and_refund"};
export function decideMissedReadyBy(choice:"accept_late"|"cancel",newReadyBy?:string,latestAcceptableAt?:string):ReadyByDecision{
 if(choice==="cancel")return{route:"cancel_and_refund"};
 const proposed=Date.parse(newReadyBy??""),latest=latestAcceptableAt?Date.parse(latestAcceptableAt):Infinity;
 if(!Number.isFinite(proposed)||!Number.isFinite(latest)||proposed>latest)throw new RangeError("newReadyBy must be valid and no later than latestAcceptableAt");
 return{route:"accept_late",newReadyBy:newReadyBy!};
}
export type SafetyDecision={readonly route:"allow"|"review"|"suspend";readonly publicCode?:"request_needs_review"|"request_blocked"};
export function assessRequestSafety(input:{readonly recipientBlocked:boolean;readonly priorRefusals:number;readonly fraudScore:number;readonly moderationFlag:boolean}):SafetyDecision{
 if(!Number.isFinite(input.fraudScore)||input.fraudScore<0||input.fraudScore>1||!Number.isSafeInteger(input.priorRefusals)||input.priorRefusals<0)return{route:"review",publicCode:"request_needs_review"};
 if(input.recipientBlocked||input.priorRefusals>=2)return{route:"suspend",publicCode:"request_blocked"};
 if(input.moderationFlag||input.fraudScore>=0.8)return{route:"review",publicCode:"request_needs_review"};
 return{route:"allow"};
}
const POST_PICKUP:readonly DeliveryStatus[]=["picked_up","en_route_dropoff","delivered","left_safe"];
export function captureAllowed(deliveryState:DeliveryStatus,paymentState:PaymentStatus,requestStatus:GiftRequestStatus="selected",orderStatus:OrderStatus="picked_up"):boolean{
 return POST_PICKUP.includes(deliveryState)&&paymentState==="authorized"&&requestStatus!=="under_review"&&requestStatus!=="suspended"&&orderStatus!=="cancelled"&&orderStatus!=="recovery";
}
