import {CURATION_FEE_CENTS,DELIVERY_FEE_CENTS,assertCents} from "./money";
import type {ResponsibleParty} from "./types";
export type RefundCause="buyer_cancel_before_selection"|"buyer_cancel_before_confirmation"|"buyer_cancel_before_pickup"|"buyer_cancel_after_pickup"|"merchant_declined"|"merchant_missed_ready_by"|"merchant_wrong_or_damaged"|"courier_late"|"courier_damaged"|"wrong_address"|"recipient_unavailable"|"no_match"|"platform_failure"|"fraud_rejected";
export interface RefundDecision{readonly refundable:boolean;readonly amountCents:number;readonly itemRefundCents:number;readonly curationRefundCents:number;readonly deliveryRefundCents:number;readonly responsibleParty:ResponsibleParty;readonly requiresManualApproval:boolean;readonly remedy:"none"|"void"|"refund"|"partial_refund"|"reattempt"|"redelivery";readonly reasonCode:string;}
export interface RefundInput{readonly cause:RefundCause;readonly itemCents:number;readonly paymentCaptured:boolean;readonly highValueThresholdCents?:number;}
export function decideRefund(input:RefundInput):RefundDecision{
 const item=assertCents(input.itemCents,"itemCents"),threshold=assertCents(input.highValueThresholdCents??20_000,"highValueThresholdCents");
 const result=(i:number,c:number,d:number,p:ResponsibleParty,remedy:RefundDecision["remedy"],reasonCode:string):RefundDecision=>{const amountCents=i+c+d;return Object.freeze({refundable:amountCents>0,amountCents,itemRefundCents:i,curationRefundCents:c,deliveryRefundCents:d,responsibleParty:p,requiresManualApproval:amountCents>=threshold,remedy:input.paymentCaptured&&remedy==="void"?"refund":remedy,reasonCode});};
 switch(input.cause){
 case"buyer_cancel_before_selection":case"no_match":case"fraud_rejected":return result(item,CURATION_FEE_CENTS,DELIVERY_FEE_CENTS,"platform",input.paymentCaptured?"refund":"void",input.cause);
 case"buyer_cancel_before_confirmation":return result(item,0,DELIVERY_FEE_CENTS,"buyer",input.paymentCaptured?"refund":"void",input.cause);
 case"buyer_cancel_before_pickup":return result(item,0,DELIVERY_FEE_CENTS,"buyer",input.paymentCaptured?"partial_refund":"void",input.cause);
 case"buyer_cancel_after_pickup":return result(0,0,0,"buyer","none",input.cause);
 case"merchant_declined":case"merchant_missed_ready_by":case"merchant_wrong_or_damaged":return result(item,CURATION_FEE_CENTS,DELIVERY_FEE_CENTS,"merchant",input.paymentCaptured?"refund":"void",input.cause);
 case"courier_late":return result(0,0,DELIVERY_FEE_CENTS,"courier","partial_refund",input.cause);
 case"courier_damaged":return result(item,CURATION_FEE_CENTS,DELIVERY_FEE_CENTS,"courier","redelivery",input.cause);
 case"wrong_address":case"recipient_unavailable":return result(0,0,0,"buyer","reattempt",input.cause);
 case"platform_failure":return result(item,CURATION_FEE_CENTS,DELIVERY_FEE_CENTS,"platform",input.paymentCaptured?"refund":"void",input.cause);
 }}
