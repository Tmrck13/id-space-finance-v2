/**
 * Daily Check-In / IDPoints — server-side source of truth.
 *
 * The frontend never sends day, streak, reward amount or timestamps.
 * All of that is decided by the SECURITY DEFINER database routines
 * `daily_checkin_status()` and `claim_daily_checkin(p_ad_session_id text)`,
 * which record the claim in `ledger` + `daily_checkin` and update
 * `wallets` (idempotent per user per UTC day via advisory lock).
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { CheckinDataClient } from "./account-contracts";

export type CheckinHistoryEntry = { day: number; amount: number; at: string };

export type CheckinStatus = {
  signedIn: boolean;
  canClaim: boolean;
  streak: number;
  uninterruptedStreak?: number;
  nextDay: number;
  nextReward: number;
  cyclesCompleted: number;
  cycleIndex?: number;
  cycleStartDay?: number;
  day30BonusActive?: boolean;
  idpointsBalance: number;
  lastClaimAt: string | null;
  nextClaimAt: string | null;
  serverNow: string;
  rewards: number[];
  cycleDays: number;
  history: CheckinHistoryEntry[];
};

export type ClaimResult = CheckinStatus & {
  claimed: boolean;
  reason?: string;
  day?: number;
  amount?: number;
  cycleCompleted?: boolean;
};

export type ClaimCheckinInput = {
  adSessionId?: string | null;
};

function normalizeStatus(raw: unknown): CheckinStatus {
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

export const getCheckinStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("daily_checkin_status");
    if (error) throw new Error(error.message);
    return normalizeStatus(data);
  });

export const claimDailyCheckin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: ClaimCheckinInput) => ({
    adSessionId:
      typeof input?.adSessionId === "string" && input.adSessionId.trim().length > 0
        ? input.adSessionId.trim()
        : null,
  }))
  .handler(async ({ context, data: input }) => {
    const { data, error } = await (context.supabase as unknown as CheckinDataClient).rpc("claim_daily_checkin", {
      p_ad_session_id: input.adSessionId,
    });
    if (error) throw new Error(error.message);
    const normalized = normalizeStatus(data);
    const raw = (data && typeof data === "object" ? data : {}) as Partial<ClaimResult>;
    return {
      ...normalized,
      claimed: Boolean(raw.claimed),
      reason: raw.reason,
      day: raw.day !== undefined ? Number(raw.day) : undefined,
      amount: raw.amount !== undefined ? Number(raw.amount) : undefined,
      cycleCompleted: Boolean(raw.cycleCompleted),
    } satisfies ClaimResult;
  });
