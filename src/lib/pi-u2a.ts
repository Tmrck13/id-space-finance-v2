export const U2A_PENDING_MESSAGE = "U2A Pending — App Wallet Mainnet belum aktif";

/** Classifies provider failures only; no raw provider data is displayed or logged. */
export function isAppWalletUnconfigured(error: unknown): boolean {
  if (typeof error === "string") return /app[ _-]*wallet.*(misconfigured|unconfigured|not.?active|inactive|belum aktif)|\b404\b/i.test(error);
  if (!error || typeof error !== "object") return false;
  const e = error as { message?: unknown; error?: unknown; status?: unknown; statusCode?: unknown; context?: { status?: unknown } };
  return e.status === 404 || e.statusCode === 404 || e.context?.status === 404 ||
    isAppWalletUnconfigured(e.message) || (e.error !== error && isAppWalletUnconfigured(e.error));
}

// No client insert for app_wallet_unconfigured: the verified Mainnet RLS contract
// accepts only created/submitted with an owned transaction_id. Server functions
// remain responsible for any later diagnostic or settlement event.
