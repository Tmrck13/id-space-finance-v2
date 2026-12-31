import { isAppWalletUnconfigured, U2A_PENDING_MESSAGE } from "./pi-u2a";
/** Client orchestration only: neither SDK callbacks nor UI actions credit balances. */
export const PI_TOPUP_ORIGIN = "https://qpkxhwijzevijjcbukfj.supabase.co";

export type TopupResult = {
  status: "completed" | "pending" | "cancelled" | "error";
  message: string;
  paymentId?: string;
  txid?: string;
  reason?: "app_wallet_unconfigured";
};
export type TopupRequest = { amount: number; description: string; txType: "deposit" };
export type PiTopupCompletion = {
  ok: true; idempotent: boolean; status: "COMPLETED";
  wallet_id: string; ledger_id: string; payment_id: string; txid: string;
  tx_type: "DEPOSIT_PI"; amount: number;
};
export function parseTopupCompletion(data: unknown, paymentId: string, txid: string, amount: number): PiTopupCompletion {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid completion response");
  const r = data as Record<string, unknown>;
  if (r.ok !== true || r.status !== "COMPLETED" || typeof r.idempotent !== "boolean" || r.error ||
      typeof r.wallet_id !== "string" || !r.wallet_id || typeof r.ledger_id !== "string" || !r.ledger_id ||
      r.payment_id !== paymentId || r.txid !== txid || r.tx_type !== "DEPOSIT_PI" ||
      typeof r.amount !== "number" || !Number.isFinite(r.amount) || r.amount !== amount) throw new Error("Completion does not match the payment");
  return r as PiTopupCompletion;
}
export function verifyTopupLedger(
  completion: PiTopupCompletion,
  wallet: { id: string; user_id: string },
  userId: string,
  entry: Record<string, unknown>,
): void {
  const currency = typeof entry.currency === "string" ? entry.currency.toLowerCase() : "";
  const status = typeof entry.status === "string" ? entry.status.toLowerCase() : "";

  if (
    wallet.user_id !== userId ||
    wallet.id !== completion.wallet_id ||
    entry.id !== completion.ledger_id ||
    entry.wallet_id !== wallet.id ||
    currency !== "pi" ||
    !["success", "completed"].includes(status) ||
    Number(entry.amount) !== completion.amount ||
    entry.transaction_type !== completion.tx_type
  ) {
    throw new Error("Ledger settlement not confirmed");
  }
}

/** Completion JSON is an RPC result, not necessarily an { ok: true } envelope.
 * Passing this check only permits independent ledger verification, never UI success.
 */
export function validateTopupFunctionResponse(
  name: "pi-payment-approve" | "pi-payment-complete",
  data: unknown,
  paymentId: string,
): void {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid payment response");
  }
  const response = data as Record<string, unknown>;

  if (name === "pi-payment-approve") {
    if (
      response.ok !== true ||
      response.status !== "APPROVED" ||
      response.paymentId !== paymentId ||
      response.error
    ) {
      throw new Error("Server approval not confirmed");
    }
    return;
  }
  const status = typeof response.status === "string" ? response.status.toUpperCase() : null;
  const hasWallet = typeof response.wallet_id === "string" && response.wallet_id.length > 0;
  const hasLedger = typeof response.ledger_id === "string" && response.ledger_id.length > 0;
  const hasPayment = typeof response.payment_id === "string" && response.payment_id.length > 0;
  const hasTxid = typeof response.txid === "string" && response.txid.length > 0;

  if (
    response.ok === false ||
    response.success === false ||
    response.error ||
    !hasWallet ||
    !hasLedger ||
    !hasPayment ||
    !hasTxid ||
    response.payment_id !== paymentId ||
    (status !== null && !["SUCCESS", "COMPLETED", "COMPLETE", "SETTLED"].includes(status)) ||
    (response.paymentId !== undefined && response.paymentId !== paymentId)
  ) {
    throw new Error("Server settlement not confirmed");
  }
}
export interface TopupSDK {
  createPayment(data: { amount: number; memo: string; metadata: Record<string, unknown> }, callbacks: {
    onReadyForServerApproval(paymentId: string): void;
    onReadyForServerCompletion(paymentId: string, txid: string): void;
    onCancel(paymentId: string): void;
    onError(error: Error, payment?: { identifier?: string }): void;
  }): unknown;
}
export interface TopupDependencies {
  prepare(): Promise<{ userId: string; pi: TopupSDK }>;
  invoke(name: "pi-payment-approve" | "pi-payment-complete", body: Record<string, unknown>): Promise<unknown>;
  verifyAndRefresh(paymentId: string, txid: string, amount: number, completion: PiTopupCompletion): Promise<void>;
  recordUnconfigured?(paymentId: string): Promise<void>;
}

export async function runPiTopup(req: TopupRequest, deps: TopupDependencies): Promise<TopupResult> {
  if (!Number.isFinite(req.amount) || req.amount <= 0) return { status: "error", message: "Invalid Pi amount" };
  let prepared: Awaited<ReturnType<TopupDependencies["prepare"]>>;
  try { prepared = await deps.prepare(); }
  catch (error) { return isAppWalletUnconfigured(error)
    ? { status: "pending", message: U2A_PENDING_MESSAGE, reason: "app_wallet_unconfigured" }
    : { status: "error", message: "Mainnet top-up unavailable. Check the backend connection and sign in to the matching Mainnet account." }; }

  return new Promise((resolve) => {
    let settled = false;
    let paymentId: string | undefined;
    let txid: string | undefined;
    let approval: Promise<boolean> | undefined;
    let approvedId: string | undefined;
    let completing = false;
    const done = (status: TopupResult["status"], message: string) => {
      if (settled) return;
      settled = true;
      resolve({ status, message, paymentId, txid });
    };
    const unconfigured = (error: unknown) => {
      if (settled || !isAppWalletUnconfigured(error)) return false;
      settled = true;
      // Logging failure must never prevent a terminal, retry-safe UI state.
      if (paymentId) void Promise.resolve().then(() => deps.recordUnconfigured?.(paymentId!)).catch(() => {});
      resolve({ status: "pending", message: U2A_PENDING_MESSAGE, reason: "app_wallet_unconfigured", paymentId, txid });
      return true;
    };
    try {
      Promise.resolve(prepared.pi.createPayment({ amount: req.amount, memo: req.description, metadata: { txType: req.txType } }, {
        onReadyForServerApproval: (id) => {
          if (settled || approval) return;
          paymentId = id;
          approvedId = id;
          approval = deps.invoke("pi-payment-approve", { paymentId: id, expectedAmount: req.amount, txType: req.txType, note: req.description })
            .then(() => true)
            .catch(error => { if (!unconfigured(error)) done("error", "Server approval failed. Payment stopped; no balance was credited."); return false; });
        },
        onReadyForServerCompletion: async (id, chainTxid) => {
          if (settled || completing) return;
          completing = true;
          paymentId = id;
          txid = chainTxid;
          if (!approval || approvedId !== id || !await approval || settled) {
            done("pending", "Pending Verification — payment approval could not be confirmed.");
            return;
          }
          try {
            const response = await deps.invoke("pi-payment-complete", { paymentId: id, txid: chainTxid, userId: prepared.userId, txType: req.txType, amount: req.amount, description: req.description });
            const completion = parseTopupCompletion(response, id, chainTxid, req.amount);
            await deps.verifyAndRefresh(id, chainTxid, req.amount, completion);
            done("completed", "Mainnet top-up verified. Wallet and ledger refreshed.");
          } catch (error) { if (!unconfigured(error)) done("pending", "Pending Verification — server settlement or wallet refresh is not confirmed. Do not pay again."); }
        },
        onCancel: (id) => {
          paymentId = id;
          done(completing ? "pending" : "cancelled", completing ? "Pending Verification — completion must be checked. Do not pay again." : "Payment cancelled. No balance was credited.");
        },
        onError: (error, payment) => {
          if (settled) return;
          paymentId ??= payment?.identifier;
          if (!unconfigured(error)) done(completing ? "pending" : "error", completing ? "Pending Verification — completion must be checked. Do not pay again." : "Pi payment failed. No balance was credited.");
        },
      })).catch(error => { if (!unconfigured(error)) done(completing ? "pending" : "error", completing ? "Pending Verification — check settlement before paying again." : "Pi payment could not start. No balance was credited."); });
    } catch (error) { if (!unconfigured(error)) done("error", "Pi payment could not start. No balance was credited."); }
  });
}
