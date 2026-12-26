import { supabase } from "@/integrations/supabase/client";
import { PI_TOPUP_ORIGIN, runPiTopup, type TopupRequest, type TopupSDK } from "./pi-topup";

export function isTopupBackendConfigured(): boolean {
  // Same browser environment used by the generated client; do not alter that client.
  return (import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/$/, "") === PI_TOPUP_ORIGIN;
}

export async function readTopupWallet() {
  if (!isTopupBackendConfigured()) throw new Error("Mainnet backend connection mismatch");
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Sign in required");
  const { data: wallet, error } = await supabase.from("wallets").select("*").eq("user_id", auth.user.id).single();
  if (error) throw new Error("Wallet refresh failed");
  const [ledger, payments] = await Promise.all([
    supabase.from("ledger").select("*").eq("wallet_id", wallet.id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
    supabase.from("transactions").select("ledger_id,txid,payment_id,status,amount_pi").eq("user_id", auth.user.id).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
  ]);
  if (ledger.error || payments.error) throw new Error("Ledger refresh failed");
  return { wallet, ledger: ledger.data.map(entry => ({ ...entry, txid: payments.data.find(payment => payment.ledger_id === entry.id)?.txid ?? null })) };
}

/** Uses only the matching project's own session; never forwards Cloud tokens to another project. */
export function createPiTopup(req: TopupRequest, onRefresh: (snapshot: Awaited<ReturnType<typeof readTopupWallet>>) => Promise<void>) {
  let userId: string;
  return runPiTopup(req, {
    prepare: async () => {
      if (!isTopupBackendConfigured()) throw new Error("Mainnet backend connection mismatch");
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new Error("Sign in required");
      const pi = typeof window !== "undefined" ? (window as unknown as { Pi?: TopupSDK }).Pi : undefined;
      if (!pi?.createPayment) throw new Error("Open in Pi Browser");
      userId = data.user.id;
      return { userId, pi };
    },
    invoke: async (name, body) => {
      const { data, error } = await supabase.functions.invoke(name, { body });
      // An HTTP 200 or a pending response is not proof of server approval/settlement.
      if (error || !data || data.ok !== true || data.error || data.status === "pending" || data.status === "failed") throw new Error("Server verification not confirmed");
    },
    verifyAndRefresh: async (paymentId, txid, amount) => {
      const payment = await supabase.from("transactions").select("ledger_id,status,amount_pi,txid").eq("user_id", userId).eq("payment_id", paymentId).eq("txid", txid).single();
      if (payment.error || payment.data.status !== "success" || Number(payment.data.amount_pi) !== amount || !payment.data.ledger_id) throw new Error("Payment settlement not confirmed");
      const entry = await supabase.from("ledger").select("wallet_id,currency,amount,status").eq("id", payment.data.ledger_id).single();
      const snapshot = await readTopupWallet();
      if (entry.error || entry.data.wallet_id !== snapshot.wallet.id || entry.data.currency !== "pi" || entry.data.status !== "success" || Number(entry.data.amount) !== amount) throw new Error("Ledger settlement not confirmed");
      await onRefresh(snapshot);
    },
  });
}