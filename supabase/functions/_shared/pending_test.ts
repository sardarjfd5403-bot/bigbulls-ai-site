import { assertEquals, assertThrows } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { shouldTriggerPendingOrder } from "./pending.ts";

Deno.test("Buy Limit triggers on ask at or below target",()=>{
 assertEquals(shouldTriggerPendingOrder("BUY_LIMIT","BUY",1.0998,1.1000,1.1000),true);
 assertEquals(shouldTriggerPendingOrder("BUY_LIMIT","BUY",1.1001,1.1003,1.1000),false);
});
Deno.test("Sell Limit triggers on bid at or above target",()=>{
 assertEquals(shouldTriggerPendingOrder("SELL_LIMIT","SELL",1.1000,1.1002,1.1000),true);
 assertEquals(shouldTriggerPendingOrder("SELL_LIMIT","SELL",1.0997,1.0999,1.1000),false);
});
Deno.test("Buy Stop and Sell Stop trigger on the correct quote side",()=>{
 assertEquals(shouldTriggerPendingOrder("BUY_STOP","BUY",1.1000,1.1002,1.1002),true);
 assertEquals(shouldTriggerPendingOrder("SELL_STOP","SELL",1.0998,1.1000,1.0998),true);
});
Deno.test("invalid quote and side/type combinations are rejected",()=>{
 assertThrows(()=>shouldTriggerPendingOrder("BUY_LIMIT","SELL",1.1,1.1002,1.1),RangeError);
 assertThrows(()=>shouldTriggerPendingOrder("BUY_STOP","BUY",0,1.1,1.1),RangeError);
});
