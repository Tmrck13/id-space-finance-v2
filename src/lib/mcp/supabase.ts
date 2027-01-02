import { createClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";
import { PI_TOPUP_ORIGIN } from "../pi-topup";
import { mainnetFetch } from "../pi-mainnet-client";
import { assertSessionOrigin } from "../pi-wallet-session";
import { mainnetPublicConfig } from "../pi-mainnet-config";

type RuntimeGlobals = typeof globalThis & {
  Deno?: { env?: { get?: (name: string) => string | undefined } };
  process?: { env?: Record<string, string | undefined> };
};

function runtimeEnv(name: string): string | undefined {
  const runtime = globalThis as RuntimeGlobals;
  return runtime.Deno?.env?.get?.(name) ?? runtime.process?.env?.[name];
}

function configuredEnv(names: readonly string[]): string | undefined {
  for (const name of names) {
    const value = runtimeEnv(name)?.trim();
    if (value) return value;
  }
  return undefined;
}

function supabaseProjectUrl(): string {
  return PI_TOPUP_ORIGIN;
}

function supabasePublishableKey(): string {
  return mainnetPublicConfig(configuredEnv(["MAINNET_SUPABASE_PUBLISHABLE_KEY"])).publishableKey;
}

/** No caller identity — RLS runs as `anon`. Public data only. */
export function supabaseAnon() {
  const key = supabasePublishableKey();
  return createClient(supabaseProjectUrl(), key, {
    global: { fetch: mainnetFetch(key) },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Forwards the verified bearer token so RLS runs as the signed-in user. */
export function supabaseForUser(ctx: ToolContext) {
  const token = ctx.getToken();
  if (!token) throw new Error("supabaseForUser requires a verified OAuth token");
  assertSessionOrigin(token, PI_TOPUP_ORIGIN);
  const key = supabasePublishableKey();
  return createClient(supabaseProjectUrl(), key, {
    global: { fetch: mainnetFetch(key), headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
