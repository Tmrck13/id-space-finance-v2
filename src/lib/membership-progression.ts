export const REPUTATION_TIERS = [
  { name: "Explorer", threshold: 0 },
  { name: "Pioneer", threshold: 1000 },
  { name: "Builder", threshold: 5000 },
  { name: "Visionary", threshold: 15000 },
  { name: "Legend", threshold: 50000 },
] as const;

/** Explorer is the base tier for an authenticated account, even before verified balances load. */
export function isReputationTierActive({
  authenticated,
  ready,
  index,
  current,
}: {
  authenticated: boolean;
  ready: boolean;
  index: number;
  current: number;
}): boolean {
  if (!authenticated) return false;
  if (index === 0) return true;
  return ready && index <= current;
}

/** Presentation only: never changes membership, points or permissions. */
export function reputationProgress(points: number, legendEvaluated = false) {
  const value = Number.isFinite(points) ? Math.max(0, points) : 0;
  const eligible = REPUTATION_TIERS.reduce((index, tier, i) => value >= tier.threshold ? i : index, 0);
  const current = eligible === 4 && !legendEvaluated ? 3 : eligible;
  const start = REPUTATION_TIERS[current]!.threshold;
  const next = REPUTATION_TIERS[current + 1];
  const percent = next ? Math.min(100, Math.max(0, (value - start) / (next.threshold - start) * 100)) : 100;
  return { current, percent, points: value, evaluationPending: eligible === 4 && !legendEvaluated, next };
}