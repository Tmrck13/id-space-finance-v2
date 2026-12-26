import { supabase } from "@/integrations/supabase/client";
import { PI_TOPUP_ORIGIN, runPiTopup, validateTopupFunctionResponse, verifyTopupLedger, type TopupRequest, type TopupSDK } from "./pi-topup";
import { resolveWalletUser } from "./pi-wallet-session";

export function isTopupBackendConfigured(): boolean {
  // Same browser environment used by the generated client; do not alter that client.
  return (import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/$/, "") === PI_TOPUP_ORIGIN;
}

export async function readTopupWallet(piUid?: string) {
  if (!isTopupBackendConfigured()) throw new Error("Mainnet backend connection mismatch");
  const userId = await resolveWalletUser(supabase, piUid);
  const { data: wallet, error } = await supabase.from("wallets").select("*").eq("user_id", userId).single();
  if (error) throw new Error("Wallet refresh failed");
  if (!wallet || wallet.user_id !== userId) throw new Error("Wallet ownership not confirmed");
  const ledger = await supabase.from("ledger").select("*").eq("wallet_id", wallet.id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (ledger.error) throw new Error("Ledger refresh failed");
  return { wallet, ledger: ledger.data.map(entry => ({ ...entry, txid: typeof (entry as Record<string, unknown>).txid === "string" ? String((entry as Record<string, unknown>).txid) : null })) };
}

/** Uses only the matching project's own session; never forwards Cloud tokens to another project. */
export function createPiTopup(req: TopupRequest, onRefresh: (snapshot: Awaited<ReturnType<typeof readTopupWallet>>) => Promise<void>, piUid?: string) {
  let userId: string;
  return runPiTopup(req, {
    prepare: async () => {
      if (!isTopupBackendConfigured()) throw new Error("Mainnet backend connection mismatch");
      userId = await resolveWalletUser(supabase, piUid);
      const pi = typeof window !== "undefined" ? (window as unknown as { Pi?: TopupSDK }).Pi : undefined;
      if (!pi?.createPayment) throw new Error("Open in Pi Browser");
      return { userId, pi };
    },
    invoke: async (name, body) => {
      if (await resolveWalletUser(supabase, piUid) !== userId) throw new Error("Wallet account changed during payment");
      const { data, error } = await supabase.functions.invoke(name, { body });
      if (error) throw new Error("Server verification not confirmed");
      validateTopupFunctionResponse(name, data, String(body.paymentId));
      return data;
    },
    verifyAndRefresh: async (_paymentId, txid, _amount, completion) => {
      const entry = await supabase.from("ledger").select("*").eq("id", completion.ledger_id).eq("wallet_id", completion.wallet_id).single();
      const snapshot = await readTopupWallet(piUid);
      if (entry.error) throw new Error("Ledger settlement not confirmed");
      verifyTopupLedger(completion, snapshot.wallet, userId, entry.data);
      // The current payment's txid comes from the verified completion response.
      const verifiedEntry = { ...entry.data, txid };
      const listed = snapshot.ledger.some(row => row.id === completion.ledger_id);
      snapshot.ledger = listed ? snapshot.ledger.map(row => row.id === completion.ledger_id ? verifiedEntry : row) : [verifiedEntry, ...snapshot.ledger].slice(0, 50);
      await onRefresh(snapshot);
    },
  });
}