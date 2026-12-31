import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { resolveWalletUser } from "./pi-wallet-session";

// External Mainnet contracts are isolated from the generated Cloud schema.
export type MainnetDataClient = SupabaseClient<Database & { public: {
  Views: { wallet_balances_view: { Row: Record<string, unknown>; Relationships: [] } };
  Functions: { set_pi_wallet_address: { Args: { p_address: string }; Returns: unknown } };
} }>;
export const piAddressSchema = z.string().regex(/^G[A-Z2-7]{55}$/, "Alamat harus diawali G dan terdiri dari 56 karakter A–Z atau 2–7.");

export function parseWalletBalances(raw: unknown, userId: string) {
  const balance = z.union([z.number(), z.string().min(1)]).pipe(z.coerce.number().finite().nonnegative());
  const row = z.object({
    user_id: z.string(), id: z.string().optional(), wallet_id: z.string().optional(),
    pi_wallet_address: z.string().nullable().optional(),
    pi_balance: balance,
    idpoints_balance: balance.optional(),
    idpoints_reward: balance.optional(),
    idpoints_deposit: balance.optional(),
  }).passthrough().parse(raw);
  if (row.user_id !== userId) throw new Error("Wallet ownership not confirmed");
  const id = row.wallet_id ?? row.id;
  if (!id) throw new Error("Wallet identifier unavailable");
  const points = row.idpoints_balance ?? (
    row.idpoints_reward !== undefined && row.idpoints_deposit !== undefined
      ? row.idpoints_reward + row.idpoints_deposit : undefined
  );
  if (points === undefined) throw new Error("Verified IDPoints balance unavailable");
  return { ...row, id, idpoints_balance: points };
}

export async function readWalletBalances(client: SupabaseClient<Database>, piUid?: string) {
  const userId = await resolveWalletUser(client, piUid);
  const external = client as MainnetDataClient;
  const { data, error } = await external.from("wallet_balances_view").select("*").eq("user_id", userId).single();
  if (error) throw new Error("Saldo Mainnet belum tersedia dari wallet_balances_view.");
  const wallet = parseWalletBalances(data, userId);
  if (await resolveWalletUser(client, piUid) !== userId) throw new Error("Sesi wallet berubah.");
  return wallet;
}

export async function savePiWalletAddress(client: SupabaseClient<Database>, address: string, userId: string, piUid?: string) {
  const clean = piAddressSchema.parse(address);
  if (await resolveWalletUser(client, piUid) !== userId) throw new Error("Sesi wallet berubah.");
  const { error } = await (client as MainnetDataClient).rpc("set_pi_wallet_address", { p_address: clean });
  if (error) throw new Error("Alamat belum tersimpan. Periksa sesi dan izin RPC Mainnet.");
  const wallet = await readWalletBalances(client, piUid);
  if (wallet.pi_wallet_address !== clean) throw new Error("Alamat tersimpan belum terkonfirmasi. Muat ulang sebelum mencoba lagi.");
  return clean;
}