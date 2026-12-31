export const U2A_PENDING_MESSAGE = "U2A Pending — App Wallet Mainnet belum aktif";

/** Classifies provider failures only; no raw provider data is displayed or logged. */
export function isAppWalletUnconfigured(error: unknown): boolean {
  if (typeof error === "string") return /app[ _-]*wallet.*(misconfigured|unconfigured|not.?active|inactive|belum aktif)|\b404\b/i.test(error);
  if (!error || typeof error !== "object") return false;
  const e = error as { message?: unknown; error?: unknown; status?: unknown; statusCode?: unknown; context?: { status?: unknown } };
  return e.status === 404 || e.statusCode === 404 || e.context?.status === 404 ||
    isAppWalletUnconfigured(e.message) || (e.error !== error && isAppWalletUnconfigured(e.error));
}

export async function recordAppWalletUnconfigured(paymentId: string, piUid?: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{1,200}$/.test(paymentId)) return;
  try {
    const { getPiMainnetClient } = await import("./pi-mainnet-client");
    const { resolveWalletUser } = await import("./pi-wallet-session");
    const client = await getPiMainnetClient();
    await resolveWalletUser(client, piUid);
    // Diagnostic only: RLS must authorize the user's own payment. Never assert settlement.
    const { error } = await client.from("pi_payment_events").insert({
      payment_id: paymentId, event: "app_wallet_unconfigured", source: "client", detail: {},
    });
    if (error) console.warn("[pi-u2a] diagnostic event not recorded; check Mainnet event permissions");
  } catch { console.warn("[pi-u2a] diagnostic event unavailable; wallet balances unchanged"); }
}