import { describe, it, expect, vi } from "vitest";
import { parseWalletBalances, savePiWalletAddress } from "./pi-mainnet-data";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const address = `G${"A".repeat(55)}`;
const row = {
  wallet_id: "wallet", user_id: "owner", pi_balance: "1.25", idpoints_balance: "1330",
  reward_idpoints: 1080, deposit_idpoints: 250, cashback_balance: 0,
  pi_wallet_address: address, updated_at: "2027-01-01T00:00:00Z",
};
function setup(data: unknown = row) {
  const single = vi.fn().mockResolvedValue({ data, error: null });
  const eq = vi.fn().mockReturnValue({ single });
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
  const from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ eq }) });
  const client = { auth: { getUser }, rpc, from } as unknown as SupabaseClient<Database>;
  return { client, rpc, from, eq, getUser, single };
}
describe("Mainnet address RPC and balance view", () => {
  it("reads the two server buckets without changing reward 1080 or deposit", () => {
    const snapshot = parseWalletBalances(row, "owner");
    expect(snapshot).toMatchObject({ id: "wallet", wallet_id: "wallet", idpoints_balance: 1330, reward_idpoints: 1080, deposit_idpoints: 250, cashback_balance: 0, pi_balance: 1.25 });
    expect(row.reward_idpoints).toBe(1080);
    expect(row.deposit_idpoints).toBe(250);
  });
  it("rejects foreign owners and missing or invalid balances rather than inventing zero", () => {
    for (const patch of [{ user_id: "other" }, { reward_idpoints: undefined }, { deposit_idpoints: undefined }, { idpoints_balance: undefined }, { cashback_balance: undefined }, { pi_balance: null }, { pi_balance: "" }, { pi_balance: -1 }, { wallet_id: undefined }]) {
      expect(() => parseWalletBalances({ ...row, ...patch }, "owner")).toThrow();
    }
  });
  it("does not replace the view total with a client-side bucket sum", () => {
    const snapshot = parseWalletBalances({ ...row, idpoints_balance: 1200 }, "owner");
    expect(snapshot.idpoints_balance).toBe(1200);
    expect(snapshot.reward_idpoints).toBe(1080);
    expect(snapshot.deposit_idpoints).toBe(250);
  });
  it("saves only via set_pi_wallet_address and confirms the owned view", async () => {
    const s = setup();
    expect(await savePiWalletAddress(s.client, address, "owner")).toBe(address);
    expect(s.rpc).toHaveBeenCalledWith("set_pi_wallet_address", { p_address: address });
    expect(s.from).toHaveBeenCalledWith("wallet_balances_view");
    expect(s.eq).toHaveBeenCalledWith("user_id", "owner");
  });
  it.each(["G123", address.toLowerCase(), `G${"0".repeat(55)}`, address + "A"])("rejects invalid address %s before RPC", async value => {
    const s = setup();
    await expect(savePiWalletAddress(s.client, value, "owner")).rejects.toThrow();
    expect(s.rpc).not.toHaveBeenCalled();
  });
  it("does not call RPC for another account", async () => {
    const s = setup();
    await expect(savePiWalletAddress(s.client, address, "other")).rejects.toThrow();
    expect(s.rpc).not.toHaveBeenCalled();
  });
  it("does not claim save success when RPC fails or stored address mismatches", async () => {
    const s = setup({ ...row, pi_wallet_address: null });
    await expect(savePiWalletAddress(s.client, address, "owner")).rejects.toThrow("belum terkonfirmasi");
    s.rpc.mockResolvedValue({ error: new Error("denied") });
    await expect(savePiWalletAddress(s.client, address, "owner")).rejects.toThrow("belum tersimpan");
  });
});
