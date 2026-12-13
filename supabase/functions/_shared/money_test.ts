import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { calculateEquity, calculateMarginLevel, calculatePositionPnl } from "./money.ts";

Deno.test("long and short P/L use direction, quantity and contract size", () => {
  assertEquals(calculatePositionPnl({side:"BUY",entryPrice:2000,exitPrice:2005,quantity:0.1,contractSize:100}),50);
  assertEquals(calculatePositionPnl({side:"SELL",entryPrice:2005,exitPrice:2000,quantity:0.1,contractSize:100}),50);
  assertEquals(calculatePositionPnl({side:"BUY",entryPrice:2000,exitPrice:1995,quantity:0.1,contractSize:100}),-50);
});

Deno.test("JPY quote P/L is converted to account currency using exit quote", () => {
  assertEquals(calculatePositionPnl({side:"BUY",entryPrice:150,exitPrice:151,quantity:0.1,contractSize:100000,conversionRate:151}),Number((10000/151).toFixed(10)));
});

Deno.test("equity includes balance, credit and floating P/L", () => {
  assertEquals(calculateEquity(1000,100,-250),850);
});

Deno.test("margin level handles zero margin and computes percentage", () => {
  assertEquals(calculateMarginLevel(900,300),300);
  assertEquals(calculateMarginLevel(900,0),0);
});

Deno.test("invalid money inputs are rejected instead of producing NaN or Infinity", () => {
  assertThrows(()=>calculatePositionPnl({side:"BUY",entryPrice:1,exitPrice:2,quantity:0,contractSize:1}),RangeError);
  assertThrows(()=>calculatePositionPnl({side:"BUY",entryPrice:1,exitPrice:2,quantity:1,contractSize:1,conversionRate:0}),RangeError);
  assertThrows(()=>calculateEquity(Number.NaN,0,0),RangeError);
  assertThrows(()=>calculateMarginLevel(100,-1),RangeError);
});
