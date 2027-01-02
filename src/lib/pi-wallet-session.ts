import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Routing guard only. Auth still verifies the token; decoding never authenticates it. */
export function assertSessionOrigin(token: string, backendUrl: string): void {
  try {
    const payload = token.split(".")[1];
    if (!payload || !backendUrl) throw new Error();
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { iss?: unknown };
    if (claims.iss !== `${backendUrl.replace(/\/$/, "")}/auth/v1`) throw new Error();
  } catch {
    throw new Error("Pi wallet session belongs to a different backend or is invalid");
  }
}

/** Use Auth's verified UUID, never the Pi UID or a client-supplied wallet owner. */
export async function resolveWalletUser(client: SupabaseClient<Database>, piUid?: string): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Wallet Auth session unavailable; a validated Pi session bridge is required");
  if (piUid) {
    const profile = await client.from("profiles").select("id, pi_uid").eq("id", data.user.id).single();
    if (profile.error || profile.data?.pi_uid !== piUid) {
      throw new Error("Wallet session does not match the signed-in Pi account");
    }
  }
  return data.user.id;
}

/** Reuse only a matching session; discard stale accounts before bridge OTP adoption. */
export async function resolvePiBridgeSession(
  client: SupabaseClient<Database>, piUid: string, tokenHash?: string,
): Promise<void> {
  const existing = await client.auth.getSession();
  if (existing.data.session?.user?.id) {
    try {
      await resolveWalletUser(client, piUid);
      return;
    } catch {
      const signedOut = await client.auth.signOut({ scope: "local" });
      if (signedOut.error) throw new Error("Sesi akun lama belum dapat dihapus.");
    }
  }
  if (!tokenHash) throw new Error("Bridge Mainnet belum menyediakan sesi Auth yang cocok.");
  const verified = await client.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (verified.error || !verified.data.session) throw new Error("Sesi bridge Mainnet belum terverifikasi.");
  try {
    await resolveWalletUser(client, piUid);
  } catch (error) {
    await client.auth.signOut({ scope: "local" });
    throw error;
  }
}

/** Accept only a server-issued session for this client; never forward it across projects. */
export async function adoptPiWalletSession(
  client: SupabaseClient<Database>, backendUrl: string, piUid: string,
  session: { access_token: string; refresh_token: string },
): Promise<void> {
  assertSessionOrigin(session.access_token, backendUrl);
  const { error } = await client.auth.setSession(session);
  if (error) throw new Error("Pi wallet session could not be installed");
  try {
    await resolveWalletUser(client, piUid);
  } catch (error) {
    await client.auth.signOut({ scope: "local" });
    throw error;
  }
}
