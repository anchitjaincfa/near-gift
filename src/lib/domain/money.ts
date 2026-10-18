export const CURATION_FEE_CENTS=900;
export const DELIVERY_FEE_CENTS=1200;
export const MERCHANT_COMMISSION_BPS=1200;
export const COMMISSION_WAIVER_ORDERS=3;
export interface Quote { readonly currency:"USD"; readonly itemSubtotalCents:number; readonly curationFeeCents:number; readonly deliveryFeeCents:number; readonly buyerTotalCents:number; readonly merchantCommissionCents:number; readonly merchantPayoutCents:number; readonly commissionWaived:boolean; }
export function assertCents(value:number,label="amount"):number { if(!Number.isSafeInteger(value)||value<0)throw new RangeError(`${label} must be a non-negative safe integer number of cents`);return value; }
export function calculateQuote(itemSubtotalCents:number,merchantCompletedOrders:number):Quote {
 const subtotal=assertCents(itemSubtotalCents,"itemSubtotalCents");
 if(!Number.isSafeInteger(merchantCompletedOrders)||merchantCompletedOrders<0)throw new RangeError("merchantCompletedOrders must be a non-negative safe integer");
 const waived=merchantCompletedOrders<COMMISSION_WAIVER_ORDERS;
 const commission=waived?0:Math.round(subtotal*MERCHANT_COMMISSION_BPS/10_000);
 return Object.freeze({currency:"USD",itemSubtotalCents:subtotal,curationFeeCents:CURATION_FEE_CENTS,deliveryFeeCents:DELIVERY_FEE_CENTS,buyerTotalCents:subtotal+CURATION_FEE_CENTS+DELIVERY_FEE_CENTS,merchantCommissionCents:commission,merchantPayoutCents:subtotal-commission,commissionWaived:waived});
}
export function addCents(...amounts:readonly number[]):number{return amounts.reduce((sum,amount,index)=>sum+assertCents(amount,`amounts[${index}]`),0);}
