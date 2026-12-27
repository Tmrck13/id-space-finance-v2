import { PI_TOPUP_ORIGIN } from "./pi-topup";

/** Only a public, opaque publishable key may cross the server/browser boundary. */
export function mainnetPublicConfig(key: string | undefined) {
  if (!key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error("MAINNET_SUPABASE_PUBLISHABLE_KEY missing or invalid; use a Publishable Key only");
  }
  return { url: PI_TOPUP_ORIGIN, publishableKey: key };
}