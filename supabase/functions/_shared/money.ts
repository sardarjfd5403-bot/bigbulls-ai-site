export type PositionPnlInput = {
  side: "BUY" | "SELL";
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  contractSize: number;
  conversionRate?: number;
};

export function calculatePositionPnl(input: PositionPnlInput): number {
  const { side, entryPrice, exitPrice, quantity, contractSize } = input;
  const conversionRate = input.conversionRate ?? 1;
  if (side !== "BUY" && side !== "SELL") throw new RangeError("Invalid position side");
  for (const [name, value] of Object.entries({ entryPrice, exitPrice, quantity, contractSize, conversionRate })) {
    if (!Number.isFinite(value)) throw new RangeError(name + " must be finite");
  }
  if (entryPrice <= 0 || exitPrice <= 0 || quantity <= 0 || contractSize <= 0 || conversionRate <= 0) {
    throw new RangeError("Position prices, quantity, contract size and conversion rate must be positive");
  }
  const priceMove = side === "BUY" ? exitPrice - entryPrice : entryPrice - exitPrice;
  return priceMove * quantity * contractSize / conversionRate;
}

export function calculateEquity(balance: number, credit: number, floatingPnl: number): number {
  if (![balance, credit, floatingPnl].every(Number.isFinite)) throw new RangeError("Equity inputs must be finite");
  return balance + credit + floatingPnl;
}

export function calculateMarginLevel(equity: number, margin: number): number {
  if (!Number.isFinite(equity) || !Number.isFinite(margin) || margin < 0) {
    throw new RangeError("Equity and non-negative margin must be finite");
  }
  return margin > 0 ? equity / margin * 100 : 0;
}
