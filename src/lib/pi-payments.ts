// Path: src/lib/pi-payments.ts
import { getProduct, type PiProduct } from "./pi-products";
import { getPiMainnetClient } from "./pi-mainnet-client";
import { resolveWalletUser } from "./pi-wallet-session";
import { readTopupWallet } from "./pi-topup-client";
import { parseTopupCompletion, verifyTopupLedger, validateTopupFunctionResponse } from "./pi-topup";
import { isAppWalletUnconfigured, recordAppWalletUnconfigured, U2A_PENDING_MESSAGE } from "./pi-u2a";

export const PI_U2A_RECEIVER_WALLET =
  "GDNZEHMRZCCU5XES2AJJKBHI34GJSMRZB3X7SCC5ZZNJ36X5KP45YRJP";

export const FALLBACK_PRODUCTS: Record<string, PiProduct> = {
  idpoints_starter: {
    id: "idpoints_starter",
    name: "IDPoints Starter Pack",
    description: "Kickstart your journey with 100 IDPoints.",
    amount: 0.01,
    memo: "Purchase IDPoints Starter Pack",
    kind: "idpoints",
    reward: { idpoints: 100 },
    metadata: { type: "idpoints", amount: 100 },
  },
};

type PiPaymentDTO = {
  identifier: string;
  user_uid: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  transaction?: { txid: string } | null;
};

interface PiCreatePaymentSDK {
  createPayment: (
    data: { amount: number; memo: string; metadata: Record<string, unknown> },
    callbacks: {
      onReadyForServerApproval: (paymentId: string) => void;
      onReadyForServerCompletion: (paymentId: string, txid: string) => void;
      onCancel: (paymentId: string) => void;
      onError: (error: Error, payment?: PiPaymentDTO) => void;
    },
  ) => Promise<unknown> | unknown;
}

function resolveProduct(productId: string): PiProduct | undefined {
  return getProduct(productId) ?? FALLBACK_PRODUCTS[productId];
}

function getPi(): PiCreatePaymentSDK | null {
  if (typeof window === "undefined") return null;
  const pi = (window as unknown as { Pi?: PiCreatePaymentSDK }).Pi;
  if (!pi || typeof pi.createPayment !== "function") return null;
  return pi;
}

async function waitForPiSdk(timeoutMs = 3500): Promise<PiCreatePaymentSDK | null> {
  const existing = getPi();
  if (existing) return existing;

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    const found = getPi();
    if (found) return found;
  }
  return null;
}

export interface PiPaymentRequest {
  productId: string;
  userUid: string;
  username?: string;
}

export type PiPaymentResult =
  | { status: "completed"; paymentId: string; txid: string; reward?: { idpoints: number } }
  | { status: "cancelled"; paymentId?: string; message: string }
  | { status: "error"; message: string; paymentId?: string }
  | { status: "pending"; message: string; paymentId?: string };

export type PiPurchaseOutcome = PiPaymentResult;

export function isPiBrowser(): boolean {
  return getPi() !== null;
}

async function authHeader(): Promise<Record<string, string>> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const headers = await authHeader();
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || (json as { ok?: boolean }).ok === false) {
    throw new Error((json as { error?: string }).error || `Request failed (${res.status})`);
  }
  return json;
}

export async function resumeIncompletePayment(payment: PiPaymentDTO): Promise<void> {
  try {
    await postJson("/api/public/pi/incomplete", {
      paymentId: payment.identifier,
      txid: payment.transaction?.txid,
      expectedReceiverWallet: PI_U2A_RECEIVER_WALLET,
    });
  } catch (err) {
    console.warn("[pi-payments] resume failed", err);
  }
}

export const PiPayments = {
  isReady: isPiBrowser,

  async createPayment(req: PiPaymentRequest): Promise<PiPaymentResult> {
    const pi = await waitForPiSdk(3500);
    if (!pi) {
      return { status: "error", message: "Pi SDK unavailable. Open in Pi Browser." };
    }

    const product = resolveProduct(req.productId);
    if (!product) {
      return { status: "error", message: "Unknown product" };
    }

    let client: Awaited<ReturnType<typeof getPiMainnetClient>>;
    let userId: string;
    try {
      client = await getPiMainnetClient();
      userId = await resolveWalletUser(client, req.userUid);
    } catch {
      return { status: "error", message: "Pembayaran ditahan: menunggu sesi Auth Mainnet tervalidasi." };
    }
    const invoke = async (name: "pi-payment-approve" | "pi-payment-complete", body: Record<string, unknown>) => {
      if (await resolveWalletUser(client, req.userUid) !== userId) throw new Error("Wallet account changed");
      const { data, error } = await client.functions.invoke(name, { body });
      if (error) {
        if (isAppWalletUnconfigured(error)) throw error;
        const response = (error as { context?: Response }).context;
        if (response instanceof Response && isAppWalletUnconfigured(await response.clone().json().catch(() => null))) {
          throw new Error("App Wallet Misconfigured");
        }
        throw new Error("Server verification unavailable");
      }
      if (isAppWalletUnconfigured(data)) throw new Error("App Wallet Misconfigured");
      validateTopupFunctionResponse(name, data, String(body.paymentId));
      return data;
    };
    return new Promise<PiPaymentResult>((resolve) => {
      let currentPaymentId: string | undefined;
      let approvedId: string | undefined;
      let approval: Promise<boolean> | undefined;
      let completing = false;
      let resolved = false;
      const done = (result: PiPaymentResult) => { if (!resolved) { resolved = true; resolve(result); } };
      const failure = (error: unknown, afterCompletion = false) => {
        if (resolved) return;
        if (isAppWalletUnconfigured(error)) {
          if (currentPaymentId) void recordAppWalletUnconfigured(currentPaymentId, req.userUid);
          done({ status: "pending", message: U2A_PENDING_MESSAGE, paymentId: currentPaymentId });
        } else done({ status: afterCompletion ? "pending" : "error", paymentId: currentPaymentId,
          message: afterCompletion ? "Pending Verification — verifikasi server belum selesai. Jangan bayar ulang." : "Pembayaran tidak dapat diproses. Saldo tidak berubah." });
      };
      try {
        Promise.resolve(pi.createPayment({ amount: product.amount, memo: product.memo, metadata: {
          ...product.metadata, productId: product.id, network: "mainnet", expectedReceiverWallet: PI_U2A_RECEIVER_WALLET,
        } }, {
          onReadyForServerApproval: paymentId => {
            if (resolved || approval) return;
            currentPaymentId = paymentId;
            approvedId = paymentId;
            approval = invoke("pi-payment-approve", { paymentId, expectedAmount: product.amount, txType: product.kind, note: product.memo })
              .then(() => true).catch(error => { failure(error); return false; });
          },
          onReadyForServerCompletion: async (paymentId, txid) => {
            if (resolved || completing) return;
            completing = true;
            currentPaymentId = paymentId;
            if (!approval || approvedId !== paymentId || !await approval || resolved) {
              done({ status: "pending", paymentId, message: "Pending Verification — approval belum terkonfirmasi." });
              return;
            }
            try {
              const raw = await invoke("pi-payment-complete", { paymentId, txid, userId, txType: product.kind, amount: product.amount, description: product.memo });
              const completion = parseTopupCompletion(raw, paymentId, txid, product.amount);
              const entry = await client.from("ledger").select("*").eq("id", completion.ledger_id).eq("wallet_id", completion.wallet_id).single();
              if (entry.error) throw new Error("Ledger unavailable");
              const snapshot = await readTopupWallet(req.userUid);
              verifyTopupLedger(completion, snapshot.wallet, userId, entry.data);
              // Product rewards are never inferred from the local catalog.
              const reward = (raw as { reward?: { idpoints?: unknown } }).reward;
              const points = typeof reward?.idpoints === "number" && Number.isFinite(reward.idpoints) && reward.idpoints >= 0 ? reward.idpoints : undefined;
              done({ status: "completed", paymentId, txid, ...(points === undefined ? {} : { reward: { idpoints: points } }) });
            } catch (error) { failure(error, true); }
          },
          onCancel: paymentId => done({ status: completing ? "pending" : "cancelled", paymentId, message: completing ? "Pending Verification — jangan bayar ulang." : "Payment cancelled" }),
          onError: (error, payment) => { if (resolved) return; currentPaymentId ??= payment?.identifier; failure(error, completing); },
        })).catch(error => failure(error, completing));
      } catch (error) { failure(error, completing); }
    });
  },

  async getRewardBalance(userUid: string): Promise<number> {
    const snapshot = await readTopupWallet(userUid);
    return snapshot.wallet.idpoints_balance;
  },
};

export default PiPayments;
