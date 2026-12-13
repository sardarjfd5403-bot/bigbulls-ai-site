export type PendingOrderType = "BUY_LIMIT"|"SELL_LIMIT"|"BUY_STOP"|"SELL_STOP";

export function shouldTriggerPendingOrder(
  orderType: PendingOrderType,
  side: "BUY"|"SELL",
  bid: number,
  ask: number,
  target: number,
): boolean {
  if (![bid,ask,target].every(Number.isFinite) || bid<=0 || ask<bid || target<=0) {
    throw new RangeError("Pending order quotes and target must be finite positive prices");
  }
  if ((orderType.startsWith("BUY") && side!=="BUY") || (orderType.startsWith("SELL") && side!=="SELL")) {
    throw new RangeError("Pending order side and type do not match");
  }
  const triggerPrice=side==="BUY"?ask:bid;
  if(orderType==="BUY_LIMIT")return triggerPrice<=target;
  if(orderType==="SELL_LIMIT")return triggerPrice>=target;
  if(orderType==="BUY_STOP")return triggerPrice>=target;
  if(orderType==="SELL_STOP")return triggerPrice<=target;
  return false;
}
