import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getPiMainnetClient } from "./pi-mainnet-client";
import { resolveWalletUser } from "./pi-wallet-session";
import { selectPiAddress, validPiAddress, walletAddressCacheKey } from "./pi-wallet-address";
import { readWalletBalances, savePiWalletAddress } from "./pi-mainnet-data";

export function usePiWalletAddress(piUid?: string) {
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    let alive = true;
    let unsubscribe = () => {};

    void getPiMainnetClient()
      .then(async (client) => {
        if (!alive) return;
        const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
          if (!alive) return;
          setUserId(session?.user.id ?? null);
          if (session?.user.id) setSessionError(null);
        });
        unsubscribe = () => listener.subscription.unsubscribe();

        const { data, error } = await client.auth.getSession();
        if (!alive) return;
        setUserId(data.session?.user.id ?? null);
        setSessionError(error ? "Sesi wallet belum tersedia." : null);
      })
      .catch(() => {
        if (alive) setSessionError("Koneksi wallet Mainnet belum tersedia.");
      });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const queryKey = ["pi-wallet-address", userId, piUid ?? null];

  const query = useQuery({
    queryKey,
    enabled: !!userId,
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      const client = await getPiMainnetClient();
      const verifiedId = await resolveWalletUser(client, piUid);
      if (verifiedId !== userId) {
        throw new Error("Akun wallet berubah. Muat ulang alamat.");
      }

      const wallet = await readWalletBalances(client, piUid);

      let cached = "";
      try {
        cached = localStorage.getItem(walletAddressCacheKey(verifiedId)) ?? "";
      } catch {
        /* Storage can be blocked in WebViews. */
      }

      // A successful server read is authoritative, including a cleared address.
      const address = wallet.pi_wallet_address === undefined
        ? selectPiAddress(cached) : selectPiAddress(wallet.pi_wallet_address);

      if (address) {
        try {
          localStorage.setItem(walletAddressCacheKey(verifiedId), address);
        } catch {
          /* Optional cache only. */
        }
      }

      return address;
    },
  });

  const save = useMutation({
    mutationFn: async (rawAddress: string) => {
      const address = rawAddress.trim();
      if (!validPiAddress(address)) {
        throw new Error(
          "Alamat harus diawali G, sepanjang 56 karakter, dengan huruf A–Z dan angka 2–7."
        );
      }

      const client = await getPiMainnetClient();
      const verifiedId = await resolveWalletUser(client, piUid);
      if (!userId || verifiedId !== userId) {
        throw new Error("Sesi wallet berubah atau belum tervalidasi.");
      }

      await savePiWalletAddress(client, address, verifiedId, piUid);

      if ((await resolveWalletUser(client, piUid)) !== verifiedId) {
        throw new Error("Akun berubah saat menyimpan alamat.");
      }

      try {
        localStorage.setItem(walletAddressCacheKey(verifiedId), address);
      } catch {
        /* Saving the account succeeded even without cache. */
      }

      return address;
    },
    onSuccess: (address) => {
      queryClient.setQueryData(queryKey, address);
      void queryClient.invalidateQueries({ queryKey: ["pi-topup-wallet"] });
      void queryClient.invalidateQueries({ queryKey: ["pi-mainnet-balances"] });
    },
  });

  const bridgePending = !userId && !sessionError;
  const status: "ready" | "needs_bridge" | "error" = sessionError || query.error
    ? "error"
    : bridgePending
      ? "needs_bridge"
      : "ready";

  return {
    address: query.data ?? "",
    loading: query.isFetching,
    canSave: !!userId && query.isSuccess,
    status,
    bridgePending,
    save,
    error:
      sessionError ??
      (query.error
        ? "Alamat memerlukan sesi Auth Mainnet yang cocok dengan akun Pi."
        : bridgePending
          ? "Login Pi saja belum memberi akses akun wallet. Menunggu bridge Pi-to-Auth Mainnet."
          : null),
  };
}
