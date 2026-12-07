export function outcome(pct: number, threshold = 0.2) {
  const units = Math.round(pct * 1000),
    limit = Math.round(threshold * 1000);
  return units > limit ? "Win" : units < -limit ? "Loss" : "Breakeven";
}
