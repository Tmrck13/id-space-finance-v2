/**
 * Client hook for the server-side Daily Check-In.
 *
 * Nothing here decides eligibility, streak or reward — it only renders what
 * the server returned and asks the server to claim. localStorage is NOT
 * consulted for balance, streak or last-claim time.
 */
import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import type { CheckinDataClient } from "./account-contracts";
import {
  claimDailyCheckin,
  getCheckinStatus,
  type CheckinStatus,
  type ClaimCheckinInput,
  type ClaimResult,
} from "@/lib/checkin.functions";

const DEFAULT_REWARDS = [180, 360, 540, 900, 1350, 2070, 3600];
export const CYCLE_7_TOTAL = 9000;
export const DAY_30_STREAK_BONUS = 10000;

function seededRandom(seed: number): () => number {
  let x = (seed >>> 0) || 1;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 0xffffffff;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

/**
 * Menghasilkan 7 nilai reward acak (tinggi/rendah) dengan total 9.000 IDPoints
 * untuk siklus 7-hari berkelanjutan (Hari 8–30).
 */
export function buildCycle7Rewards(cycleIndex: number, userKey = "default"): number[] {
  if (cycleIndex <= 1) return [...DEFAULT_REWARDS];

  const rand = seededRandom(hashSeed(`${userKey}:cycle:${cycleIndex}`));
  const weights = Array.from({ length: 7 }, () => {
    const base = 0.35 + rand() * 1.85;
    return rand() > 0.7 ? base * 1.85 : base;
  });
  const sumW = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => Math.max(100, Math.floor((w / sumW) * CYCLE_7_TOTAL)));

  let diff = CYCLE_7_TOTAL - raw.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (diff !== 0 && guard < 500) {
    const idx = guard % 7;
    if (diff > 0) {
      const step = Math.min(50, diff);
      raw[idx] += step;
      diff -= step;
    } else if (raw[idx] > 150) {
      const step = Math.min(50, -diff, raw[idx] - 150);
      raw[idx] -= step;
      diff += step;
    }
    guard++;
  }
  if (diff !== 0) raw[6] = Math.max(100, raw[6] + diff);
  return raw;
}

/**
 * Preview reward tampilan di UI: Hari ke-30 tanpa putus = 10.000 IDPoints,
 * blok 7 hari lainnya total 9.000 IDPoints. Otoritas klaim tetap di server.
 */
export function getDisplayRewardsForDay(
  nextDay: number,
  streak: number,
  userKey = "default",
): { rewards: number[]; cycleIndex: number; cycleStartDay: number; day30BonusActive: boolean } {
  const safeDay = Math.max(1, nextDay);
  const cycleIndex = Math.ceil(safeDay / 7);
  const cycleStartDay = (cycleIndex - 1) * 7 + 1;
  const baseRewards = buildCycle7Rewards(cycleIndex, userKey);
  const day30BonusActive = safeDay === 30 && streak >= 29;

  const rewards = baseRewards.map((amt, i) => {
    const dayNum = cycleStartDay + i;
    if (dayNum === 30 && (streak >= 29 || safeDay === 30)) {
      return DAY_30_STREAK_BONUS;
    }
    return amt;
  });

  return { rewards, cycleIndex, cycleStartDay, day30BonusActive };
}

export const GUEST_STATUS: CheckinStatus = {
  signedIn: false,
  canClaim: false,
  streak: 0,
  nextDay: 1,
  nextReward: DEFAULT_REWARDS[0]!,
  cyclesCompleted: 0,
  idpointsBalance: 0,
  lastClaimAt: null,
  nextClaimAt: null,
  serverNow: new Date().toISOString(),
  rewards: DEFAULT_REWARDS,
  cycleDays: 7,
  history: [],
};

function normalizeCheckinStatus(raw: unknown): CheckinStatus {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<CheckinStatus>;
  const nextDay = Number(obj.nextDay ?? 1) || 1;
  const cycleDays = Number(obj.cycleDays ?? 7) || 7;
  const cycleIndex = Number(obj.cycleIndex ?? Math.ceil(nextDay / cycleDays)) || 1;
  const cycleStartDay = Number(obj.cycleStartDay ?? (cycleIndex - 1) * cycleDays + 1) || 1;

  return {
    signedIn: Boolean(obj.signedIn ?? true),
    canClaim: Boolean(obj.canClaim),
    streak: Number(obj.streak ?? 0) || 0,
    uninterruptedStreak: Number(obj.uninterruptedStreak ?? obj.streak ?? 0) || 0,
    nextDay,
    nextReward: Number(obj.nextReward ?? 0) || 0,
    cyclesCompleted: Number(obj.cyclesCompleted ?? 0) || 0,
    cycleIndex,
    cycleStartDay,
    day30BonusActive: Boolean(
      obj.day30BonusActive ?? (nextDay === 30 && Number(obj.streak ?? 0) >= 29),
    ),
    idpointsBalance: Number(obj.idpointsBalance ?? 0) || 0,
    lastClaimAt: obj.lastClaimAt ?? null,
    nextClaimAt: obj.nextClaimAt ?? null,
    serverNow: obj.serverNow ?? new Date().toISOString(),
    rewards: Array.isArray(obj.rewards) ? obj.rewards.map((n) => Number(n) || 0) : [],
    cycleDays,
    history: Array.isArray(obj.history) ? obj.history : [],
  };
}

async function fetchStatusWithFallback(
  fetchStatus: () => Promise<CheckinStatus>,
): Promise<CheckinStatus> {
  try {
    return await fetchStatus();
  } catch {
    const { data, error } = await supabase.rpc("daily_checkin_status");
    if (error) throw new Error(error.message);
    return normalizeCheckinStatus(data);
  }
}

async function claimWithFallback(
  claimFn: (input?: ClaimCheckinInput) => Promise<ClaimResult>,
  adSessionId?: string | null,
): Promise<ClaimResult> {
  const cleanAdSessionId =
    typeof adSessionId === "string" && adSessionId.trim().length > 0
      ? adSessionId.trim()
      : null;

  try {
    return await claimFn({ adSessionId: cleanAdSessionId });
  } catch {
    const { data, error } = await (supabase as unknown as CheckinDataClient).rpc("claim_daily_checkin", {
      p_ad_session_id: cleanAdSessionId,
    });
    if (error) throw new Error(error.message);
    const normalized = normalizeCheckinStatus(data);
    const raw = (data && typeof data === "object" ? data : {}) as Partial<ClaimResult>;
    return {
      ...normalized,
      claimed: Boolean(raw.claimed),
      reason: raw.reason,
      day: raw.day !== undefined ? Number(raw.day) : undefined,
      amount: raw.amount !== undefined ? Number(raw.amount) : undefined,
      cycleCompleted: Boolean(raw.cycleCompleted),
    };
  }
}

function useSessionUserId(): string | null | undefined {
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setUserId(data.session?.user.id ?? null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (alive) setUserId(session?.user.id ?? null);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);
  return userId;
}

export function useServerCheckin() {
  const userId = useSessionUserId();
  const hasSession = !!userId;
  const fetchStatus = useServerFn(getCheckinStatus);
  const claimFn = useServerFn(claimDailyCheckin);
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["checkin-status", userId],
    queryFn: () => fetchStatusWithFallback(() => fetchStatus()),
    enabled: hasSession === true,
    staleTime: 15_000,
    retry: 1,
  });

  const mutation = useMutation({
    mutationFn: (adSessionId?: string | null) =>
      claimWithFallback(
        (input) => claimFn({ data: input }) as Promise<ClaimResult>,
        adSessionId,
      ),
    onSuccess: (res) => {
      qc.setQueryData(["checkin-status", userId], res);
      // wallet balance changed -> refresh the account view too
      void qc.invalidateQueries({ queryKey: ["my-account"] });
    },
  });

  const rawStatus: CheckinStatus =
    hasSession === true && query.data
      ? query.data
      : { ...GUEST_STATUS, signedIn: hasSession === true };

  const schedule = getDisplayRewardsForDay(
    rawStatus.nextDay || 1,
    rawStatus.streak || 0,
    userId ?? "guest",
  );

  const status: CheckinStatus = {
    ...rawStatus,
    cycleDays: rawStatus.cycleDays || 7,
    rewards: rawStatus.rewards?.length ? rawStatus.rewards : schedule.rewards,
  };

  const claim = useCallback(
    async (adSessionId?: string | null) => mutation.mutateAsync(adSessionId),
    [mutation],
  );

  return {
    signedIn: hasSession === true,
    loading: userId === undefined || (hasSession && query.isPending),
    error: query.error instanceof Error ? query.error.message : null,
    status,
    schedule,
    claiming: mutation.isPending,
    claim,
    refetch: query.refetch,
  };
}

/** ms until the server-provided next claim time, measured against the server clock offset. */
export function msUntil(nextClaimAt: string | null, serverNow: string): number {
  if (!nextClaimAt) return 0;
  const offset = Date.now() - new Date(serverNow).getTime();
  return Math.max(0, new Date(nextClaimAt).getTime() - (Date.now() - offset));
}
