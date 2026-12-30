import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { getPiMainnetConfig } from "./pi-mainnet.functions";
import { mainnetPublicConfig } from "./pi-mainnet-config";
import { assertSessionOrigin } from "./pi-wallet-session";
import { PI_TOPUP_ORIGIN } from "./pi-topup";

/**
 * Storage key terpisah agar tidak bentrok dengan GoTrueClient utama
 * (`sb-qpkxhwijzevijjcbukfj-auth-token`) di browser yang sama.
 */
export const MAINNET_SESSION_KEY = "sb-qpkxhwijzevijjcbukfj-mainnet-wallet-token";

/** Defense in depth: never send Cloud/foreign bearer tokens to Mainnet. */
export function mainnetFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
    const authorization = headers.get("Authorization");
    if (authorization === `Bearer ${key}`) headers.delete("Authorization");
    else if (authorization) {
      if (!authorization.startsWith("Bearer ")) throw new Error("Invalid Mainnet authorization");
      assertSessionOrigin(authorization.slice(7), PI_TOPUP_ORIGIN);
    }
    const target = new URL(input instanceof Request ? input.url : String(input));
    if (target.origin !== PI_TOPUP_ORIGIN) throw new Error("Mainnet backend connection mismatch");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

let client: SupabaseClient<Database> | undefined;
let pendingClient: Promise<SupabaseClient<Database>> | undefined;

/** Lazy, browser-only, project-scoped session; never copies the managed Cloud session. */
export async function getPiMainnetClient(): Promise<SupabaseClient<Database>> {
  if (typeof window === "undefined") throw new Error("Mainnet wallet requires a browser session");
  if (client) return client;
  if (pendingClient) return pendingClient;

  pendingClient = (async () => {
    const config = await getPiMainnetConfig();
    if (config.url !== PI_TOPUP_ORIGIN) throw new Error("Mainnet backend connection mismatch");
    const { publishableKey } = mainnetPublicConfig(config.publishableKey);

    client ??= createClient<Database>(PI_TOPUP_ORIGIN, publishableKey, {
      global: { fetch: mainnetFetch(publishableKey) },
      auth: {
        storageKey: MAINNET_SESSION_KEY,
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    return client;
  })();

  try {
    return await pendingClient;
  } finally {
    pendingClient = undefined;
  }
}
