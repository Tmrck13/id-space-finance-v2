/**
 * Single source of truth for "who is signed in" on the client.
 *
 * Every surface that shows the user's name, username, membership level or
 * on-chain/ledger balances MUST read from here — never from a hardcoded demo
 * object. When nobody is signed in the hook returns `signedIn: false` and the
 * UI is expected to render a neutral guest state (not a fake production user).
 *
 * Data path: browser session (Supabase) -> getMyAccount() server fn -> RLS.
 */
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getMyAccount } from "@/lib/idpi.functions";

export const MEMBERSHIP_TIER_ORDER = [
  "Explorer",
  "Pioneer",
  "Builder",
  "Visionary",
  "Legend",
] as const;

export type MembershipTier = (typeof MEMBERSHIP_TIER_ORDER)[number];

export function normalizeMembershipTier(level?: string | null): MembershipTier {
  const cleaned = (level ?? "").trim();
  if (!cleaned || cleaned.toLowerCase() === "bronze") return "Explorer";
  const matched = MEMBERSHIP_TIER_ORDER.find(
    (t) => t.toLowerCase() === cleaned.toLowerCase()
  );
  return matched ?? "Explorer";
}

export function getMembershipTierIndex(level?: string | null): number {
  return MEMBERSHIP_TIER_ORDER.indexOf(normalizeMembershipTier(level));
}

export type AccountView = {
  loading: boolean;
  error: string | null;
  signedIn: boolean;
  /** Display name — prefers full_name, then username, never a demo person. */
  displayName: string;
  fullName: string | null;
  username: string | null;
  piUsername: string | null;
  avatar: string | null;
  /** Alias for consumers expecting `avatarUrl` (e.g. ProfilePage). */
  avatarUrl: string | null;
  membership: MembershipTier;
  tierIndex: number;
  memberCode: string | null;
  memberId: string | null;
  roles: string[];
  isAdmin: boolean;
  isStaff: boolean;
  /** Authoritative balances from the ledger-backed wallet row. */
  piBalance: number;
  idpointsBalance: number;
  cashbackBalance: number;
  ledger: Array<Record<string, unknown>>;
  /** Forces re-fetching the account row (including `profiles.avatar` & `full_name`). */
  refresh: () => Promise<void>;
};

const NOOP_REFRESH = async () => {};

const GUEST: AccountView = {
  loading: false,
  error: null,
  signedIn: false,
  displayName: "Guest",
  fullName: null,
  username: null,
  piUsername: null,
  avatar: null,
  avatarUrl: null,
  membership: "Explorer",
  tierIndex: 0,
  memberCode: null,
  memberId: null,
  roles: [],
  isAdmin: false,
  isStaff: false,
  piBalance: 0,
  idpointsBalance: 0,
  cashbackBalance: 0,
  ledger: [],
  refresh: NOOP_REFRESH,
};

/** True once a Supabase session exists in this browser. */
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

export function useAccount(): AccountView {
  const userId = useSessionUserId();
  const fetchAccount = useServerFn(getMyAccount);

  const query = useQuery({
    queryKey: ["my-account", userId],
    queryFn: () => fetchAccount(),
    enabled: !!userId,
    staleTime: 30_000,
    retry: 1,
  });

  const refresh = useCallback(async () => {
    if (!userId) return;
    await query.refetch();
  }, [query, userId]);

  if (!userId) {
    return { ...GUEST, loading: userId === undefined, refresh: NOOP_REFRESH };
  }
  if (query.isPending) {
    return { ...GUEST, loading: true, signedIn: true, refresh };
  }
  if (query.error || !query.data) {
    return {
      ...GUEST,
      signedIn: true,
      error: query.error instanceof Error ? query.error.message : "Failed to load account",
      refresh,
    };
  }

  const profile = (query.data.profile ?? {}) as Record<string, unknown>;
  const { wallet, roles, ledger } = query.data;
  const roleList = (roles ?? []).map(String);

  const fullName =
    typeof profile.full_name === "string" && profile.full_name.trim()
      ? profile.full_name.trim()
      : null;
  const username =
    typeof profile.username === "string" && profile.username.trim()
      ? profile.username.trim()
      : null;
  const piUsername =
    typeof profile.pi_username === "string" && profile.pi_username.trim()
      ? profile.pi_username.trim()
      : null;
  const memberCode =
    typeof profile.member_code === "string" && profile.member_code.trim()
      ? profile.member_code.trim()
      : null;
  const emailPrefix =
    typeof profile.email === "string" && profile.email.includes("@")
      ? profile.email.split("@")[0]
      : null;

  const avatar =
    (typeof profile.avatar_url === "string" && profile.avatar_url.trim()
      ? profile.avatar_url.trim()
      : null) ??
    (typeof profile.avatar === "string" && profile.avatar.trim()
      ? profile.avatar.trim()
      : null);

  const membership = normalizeMembershipTier(
    typeof profile.membership_level === "string" ? profile.membership_level : null
  );
  const tierIndex = getMembershipTierIndex(membership);

  return {
    loading: false,
    error: null,
    signedIn: true,
    displayName: fullName ?? username ?? piUsername ?? emailPrefix ?? "Member",
    fullName,
    username,
    piUsername,
    avatar,
    avatarUrl: avatar,
    membership,
    tierIndex,
    memberCode,
    memberId: typeof profile.id === "string" ? profile.id : null,
    roles: roleList,
    isAdmin: roleList.includes("admin"),
    isStaff: roleList.includes("admin") || roleList.includes("moderator"),
    piBalance: Number(wallet?.pi_balance ?? 0),
    idpointsBalance: Number(wallet?.idpoints_balance ?? 0),
    cashbackBalance: Number(wallet?.cashback_balance ?? 0),
    ledger: (ledger ?? []) as Array<Record<string, unknown>>,
    refresh,
  };
}
