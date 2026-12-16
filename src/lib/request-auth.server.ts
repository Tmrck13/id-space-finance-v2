/**
 * Bearer-token verification for public server routes — SERVER ONLY.
 *
 * Routes under /api/public/* bypass the platform sign-in, so every handler
 * that acts on a user's data must verify the caller itself. This helper
 * validates the Supabase access token from the `Authorization` header and
 * returns the verified user id plus a user-scoped (RLS-enforced) client.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type VerifiedCaller = {
  userId: string;
  supabase: SupabaseClient<Database>;
};

export async function verifyBearer(request: Request): Promise<VerifiedCaller | null> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;

  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token || token.split(".").length !== 3) return null;

  const supabase = createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });

  const { data, error } = await supabase.auth.getClaims(token);
  const sub = data?.claims?.sub;
  if (error || !sub) return null;
  return { userId: sub, supabase };
}

/** The Pi uid linked to a verified account (never taken from the request). */
export async function piUidForUser(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("pi_uid")
    .eq("id", userId)
    .maybeSingle();
  return data?.pi_uid ?? null;
}

/** Owner of a recorded Pi payment, if a transaction row exists. */
export async function transactionOwner(paymentId: string): Promise<
  { exists: false } | { exists: true; userId: string; productId: string | null }
> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("transactions")
    .select("user_id, product_id")
    .eq("payment_id", paymentId)
    .maybeSingle();
  if (!data) return { exists: false };
  return { exists: true, userId: data.user_id, productId: data.product_id };
}

export const unauthorized = () =>
  Response.json({ ok: false, error: "Sign in required" }, { status: 401 });
export const forbidden = () =>
  Response.json({ ok: false, error: "This payment does not belong to you" }, { status: 403 });
