export function buildSiteLimitSweep(baseLimitKw, stepKw, pointCount) {
  const base = Number(baseLimitKw);
  const step = Number(stepKw);
  const count = Number(pointCount);
  if (!Number.isFinite(base) || base <= 0) throw new Error("Base site limit must be a finite positive number.");
  if (!Number.isFinite(step) || step <= 0) throw new Error("Sensitivity step must be a finite positive number.");
  if (![3, 5, 7].includes(count)) throw new Error("Sensitivity analysis supports 3, 5 or 7 points.");
  const midpoint = Math.floor(count / 2);
  return Array.from({ length: count }, (_, index) =>
    Number(Math.max(0.1, base + (index - midpoint) * step).toFixed(2))
  );
}
