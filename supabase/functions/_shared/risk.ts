export type StopOutState = {
  positionCount: number;
  margin: number;
  equity: number;
  marginLevel: number;
  threshold: number;
};

export function normalizeStopOutThreshold(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(100, parsed));
}

export function shouldTriggerStopOut(state: StopOutState): boolean {
  if (state.positionCount <= 0) return false;
  const threshold = normalizeStopOutThreshold(state.threshold);
  return threshold > 0
    ? state.margin > 0 && state.marginLevel <= threshold
    : state.equity <= 0;
}

export function shouldContinueStopOut(state: StopOutState): boolean {
  if (state.margin <= 0) return false;
  const threshold = normalizeStopOutThreshold(state.threshold);
  return threshold > 0
    ? state.marginLevel <= threshold
    : state.equity <= 0;
}

export function shouldFinalizeStopOut(margin: number, equity: number): boolean {
  return margin <= 0 && equity <= 0;
}
