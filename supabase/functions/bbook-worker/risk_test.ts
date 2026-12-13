import {
  normalizeStopOutThreshold,
  shouldContinueStopOut,
  shouldFinalizeStopOut,
  shouldTriggerStopOut,
} from "../_shared/risk.ts";

Deno.test("zero threshold disables percentage trigger but preserves equity-zero protection", () => {
  if (normalizeStopOutThreshold(0) !== 0) throw new Error("zero threshold was not preserved");
  if (shouldTriggerStopOut({positionCount:2,margin:100,equity:50,marginLevel:50,threshold:0})) throw new Error("positive equity triggered disabled percentage stop-out");
  if (!shouldTriggerStopOut({positionCount:2,margin:100,equity:0,marginLevel:0,threshold:0})) throw new Error("equity-zero protection was lost");
});

Deno.test("configured threshold triggers at or below margin level only", () => {
  const base={positionCount:2,margin:100,equity:49,threshold:50};
  if (!shouldTriggerStopOut({...base,marginLevel:49})) throw new Error("below-threshold account did not trigger");
  if (!shouldTriggerStopOut({...base,marginLevel:50})) throw new Error("at-threshold account did not trigger");
  if (shouldTriggerStopOut({...base,marginLevel:50.01})) throw new Error("above-threshold account triggered");
});

Deno.test("liquidation stops when margin level recovers", () => {
  if (shouldContinueStopOut({positionCount:1,margin:60,equity:33,marginLevel:55,threshold:50})) throw new Error("liquidation continued after recovery");
  if (!shouldContinueStopOut({positionCount:1,margin:60,equity:30,marginLevel:50,threshold:50})) throw new Error("liquidation stopped at threshold");
  if (shouldContinueStopOut({positionCount:0,margin:0,equity:-10,marginLevel:0,threshold:50})) throw new Error("liquidation continued with no margin");
});

Deno.test("zero-wash is only allowed after all margin is closed and equity is non-positive", () => {
  if (shouldFinalizeStopOut(10,-5)) throw new Error("finalized while margin remained");
  if (shouldFinalizeStopOut(0,5)) throw new Error("zero-washed positive balance");
  if (!shouldFinalizeStopOut(0,-5)) throw new Error("failed to finalize non-positive equity after all positions closed");
});

Deno.test("threshold is bounded to supported range", () => {
  if (normalizeStopOutThreshold(-1)!==0) throw new Error("negative threshold not clamped");
  if (normalizeStopOutThreshold(150)!==100) throw new Error("high threshold not clamped");
});
