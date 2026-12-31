import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getPiMainnetClient } from "./pi-mainnet-client";
import { readTopupWallet } from "./pi-topup-client";

/** Both stores share a session-scoped, server-authoritative view snapshot. */
export function useMainnetBalances(piUid?: string) {
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};
    void getPiMainnetClient().then(async client => {
      if (!alive) return;
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (alive) setUserId(session?.user.id ?? null);
      });
      unsubscribe = () => data.subscription.unsubscribe();
      const session = await client.auth.getSession();
      if (alive) setUserId(session.data.session?.user.id ?? null);
    }).catch(() => { if (alive) setUserId(null); });
    return () => { alive = false; unsubscribe(); };
  }, []);
  const queryKey = ["pi-mainnet-balances", userId, piUid ?? null];
  const query = useQuery({
    queryKey, enabled: !!userId, retry: false, staleTime: 15_000,
    queryFn: async () => {
      const snapshot = await readTopupWallet(piUid);
      if (snapshot.wallet.user_id !== userId) throw new Error("Sesi wallet berubah.");
      return snapshot;
    },
  });
  return { ...query, queryKey, hasSession: !!userId };
}