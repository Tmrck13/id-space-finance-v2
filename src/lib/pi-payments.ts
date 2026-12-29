// Path: src/lib/pi-payments.ts
/**
 * PiPayments — production client for Pi Network U2A payments (Mainnet-ready).
 * Wraps Pi SDK v2 `Pi.createPayment()` and coordinates with backend
 * endpoints under `/api/public/pi/*`.
 */
import { getProduct, type PiProduct } from "./pi-products";

export const PI_U2A_RECEIVER_WALLET =
  "GDNZEHMRZCCU5XES2AJJKBHI34GJSMRZB3X7SCC5ZZNJ36X5KP45YRJP";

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
  | { status: "error"; message: string; paymentId?: string };

export type PiPurchaseOutcome = PiPaymentResult;

export function isPiBrowser(): boolean {
  return getPi() !== null;
}

async function getAccessToken(): Promise<string | null> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function authHeader(): Promise<Record<string, string>> {
  const token = await getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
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

/** Resume an incomplete payment via backend. */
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
      console.warn("[pi-payments] Pi SDK unavailable in current browser context");
      return { status: "error", message: "Pi SDK unavailable. Open in Pi Browser." };
    }

    const product: PiProduct | undefined = getProduct(req.productId);
    if (!product) {
      return { status: "error", message: "Unknown product" };
    }

    const mergedMetadata: Record<string, unknown> = {
      ...(product.metadata ?? {}),
      productId: product.id,
      userUid: req.userUid,
      username: req.username ?? null,
      expectedReceiverWallet: PI_U2A_RECEIVER_WALLET,
      network: "mainnet",
    };

    return new Promise<PiPaymentResult>((resolve) => {
      let currentPaymentId: string | undefined;
      let resolved = false;
      const done = (r: PiPaymentResult) => {
        if (!resolved) {
          resolved = true;
          resolve(r);
        }
      };

      console.info("[pi-payments] creating U2A payment", {
        productId: product.id,
        amount: product.amount,
        receiverWallet: PI_U2A_RECEIVER_WALLET,
      });

      const callbacks = {
        onReadyForServerApproval: async (paymentId: string) => {
          currentPaymentId = paymentId;
          console.info("[pi-payments] ready for server approval", { paymentId });
          try {
            await postJson("/api/public/pi/approve", {
              paymentId,
              productId: product.id,
              username: req.username,
              userUid: req.userUid,
              expectedReceiverWallet: PI_U2A_RECEIVER_WALLET,
            });
          } catch (err) {
            done({
              status: "error",
              paymentId,
              message: err instanceof Error ? err.message : "Approval failed",
            });
          }
        },
        onReadyForServerCompletion: async (paymentId: string, txid: string) => {
          currentPaymentId = paymentId;
          console.info("[pi-payments] ready for server completion", { paymentId, txid });
          try {
            const res = await postJson<{ ok: true; reward?: { idpoints: number } }>(
              "/api/public/pi/complete",
              {
                paymentId,
                txid,
                userUid: req.userUid,
                expectedReceiverWallet: PI_U2A_RECEIVER_WALLET,
              },
            );
            done({ status: "completed", paymentId, txid, reward: res.reward });
          } catch (err) {
            done({
              status: "error",
              paymentId,
              message: err instanceof Error ? err.message : "Completion failed",
            });
          }
        },
        onCancel: (paymentId: string) => {
          console.info("[pi-payments] payment cancelled", { paymentId });
          done({ status: "cancelled", paymentId, message: "Payment cancelled" });
        },
        onError: (error: Error) => {
          console.error("[pi-payments] payment error", { paymentId: currentPaymentId, error });
          done({
            status: "error",
            paymentId: currentPaymentId,
            message: error?.message || "Payment error",
          });
        },
      };

      try {
        const sdkPromise = pi.createPayment(
          { amount: product.amount, memo: product.memo, metadata: mergedMetadata },
          callbacks,
        );
        if (sdkPromise && typeof (sdkPromise as Promise<unknown>).catch === "function") {
          (sdkPromise as Promise<unknown>).catch((err: unknown) => {
            done({
              status: "error",
              paymentId: currentPaymentId,
              message: err instanceof Error ? err.message : "Payment failed to start",
            });
          });
        }
      } catch (err: unknown) {
        done({
          status: "error",
          paymentId: currentPaymentId,
          message: err instanceof Error ? err.message : "Payment failed to start",
        });
      }
    });
  },

  async getRewardBalance(userUid: string): Promise<number> {
    try {
      const headers = await authHeader();
      if (!headers.Authorization) return 0;

      const res = await fetch(
        `/api/public/pi/rewards?userUid=${encodeURIComponent(userUid)}`,
        { headers },
      );
      if (!res.ok) return 0;
      const json = (await res.json()) as { ok?: boolean; balance?: { idpoints: number } };
      return Number(json?.balance?.idpoints ?? 0) || 0;
    } catch {
      return 0;
    }
  },
};

export default PiPayments;
