import { createServerFn } from "@tanstack/react-start";
import { mainnetPublicConfig } from "./pi-mainnet-config";

/** Public config only; never returns a server API key or a privileged credential. */
export const getPiMainnetConfig = createServerFn({ method: "GET" })
  .handler(async () => mainnetPublicConfig(process.env["MAINNET_SUPABASE_PUBLISHABLE_KEY"]));