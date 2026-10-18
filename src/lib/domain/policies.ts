export type PhotoDecision="approved"|"rejected";
export interface TimedDecision{readonly decision:PhotoDecision;readonly source:"buyer"|"auto";readonly decidedAt:string;}
export function decidePhoto(current:TimedDecision|undefined,incoming:TimedDecision):{readonly accepted:boolean;readonly value:TimedDecision}{
 if(current)return{accepted:false,value:current};return{accepted:true,value:Object.freeze(incoming)};
}
export function autoApprovePhoto(current:TimedDecision|undefined,nowIso:string,deadlineIso:string):TimedDecision|undefined{
 if(current)return current;const now=Date.parse(nowIso),deadline=Date.parse(deadlineIso);
 if(!Number.isFinite(now)||!Number.isFinite(deadline))throw new RangeError("timestamps must be ISO-8601");
 return now>=deadline?Object.freeze({decision:"approved",source:"auto",decidedAt:nowIso}as const):undefined;
}
export type ReadyByDecision={readonly route:"accept_late";readonly newReadyBy:string}|{readonly route:"cancel_and_refund"};
export function decideMissedReadyBy(choice:"accept_late"|"cancel",newReadyBy?:string):ReadyByDecision{
 if(choice==="cancel")return{route:"cancel_and_refund"};
 if(!newReadyBy||!Number.isFinite(Date.parse(newReadyBy)))throw new RangeError("newReadyBy is required to accept late");
 return{route:"accept_late",newReadyBy};
}
export type SafetyDecision={readonly route:"allow"|"review"|"suspend";readonly publicCode?:"request_needs_review"|"request_blocked"};
export function assessRequestSafety(input:{readonly recipientBlocked:boolean;readonly priorRefusals:number;readonly fraudScore:number;readonly moderationFlag:boolean}):SafetyDecision{
 if(input.recipientBlocked||input.priorRefusals>=2)return{route:"suspend",publicCode:"request_blocked"};
 if(input.moderationFlag||input.fraudScore>=0.8)return{route:"review",publicCode:"request_needs_review"};
 return{route:"allow"};
}
export function captureAllowed(deliveryState:string,paymentState:string):boolean{return deliveryState==="picked_up"&&paymentState==="authorized";}
