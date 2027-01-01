import { afterEach, describe, expect, it, vi } from "vitest";
import { PI_TOPUP_ORIGIN } from "./pi-topup";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn(), invoke: vi.fn(), client: vi.fn() }));
vi.mock("./pi-mainnet-client", () => ({ getPiMainnetClient: mocks.client }));
import { readTopupWallet, createPiTopup } from "./pi-topup-client";

function rows(data: unknown, error: unknown = null) {
  return { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), single: vi.fn().mockResolvedValue({ data, error }), limit: vi.fn().mockResolvedValue({ data, error }) };
}
function setup() {
  mocks.client.mockResolvedValue({ auth: { getUser: mocks.getUser }, from: mocks.from, functions: { invoke: mocks.invoke } });
  mocks.getUser.mockResolvedValue({ data: { user: { id: "auth-owner" } }, error: null });
  const profile = rows({ id: "auth-owner", pi_uid: "pi-owner" });
  const wallet = rows({
    wallet_id: "wallet-owned", user_id: "auth-owner", pi_balance: 1.25,
    idpoints_balance: 1330, reward_idpoints: 1080, deposit_idpoints: 250,
    cashback_balance: 0, pi_wallet_address: null, updated_at: "2027-01-01T00:00:00Z",
  });
  const ledger = rows([{ id: "ledger-owned", wallet_id: "wallet-owned" }]);
  mocks.from.mockImplementation((table: string) => ({ profiles: profile, wallet_balances_view: wallet, ledger })[table]);
  return { profile, wallet, ledger };
}
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

describe("Mainnet wallet session reads", () => {
  it("reads only the wallet and ledger linked to a verified Auth UUID", async () => {
    const { wallet, ledger } = setup();
    const result = await readTopupWallet("pi-owner");
    expect(wallet.eq).toHaveBeenCalledWith("user_id", "auth-owner");
    expect(ledger.eq).toHaveBeenCalledWith("wallet_id", "wallet-owned");
    expect(result.wallet.pi_balance).toBe(1.25);
    expect(result.wallet.idpoints_balance).toBe(1330);
    expect(result.wallet.reward_idpoints).toBe(1080);
    expect(result.wallet.deposit_idpoints).toBe(250);
    expect(mocks.from).not.toHaveBeenCalledWith("wallets");
  });
  it("blocks another backend before requesting Auth or private data", async () => {
    setup(); mocks.client.mockRejectedValue(new Error("Mainnet backend connection mismatch"));
    await expect(readTopupWallet("pi-owner")).rejects.toThrow("connection mismatch");
    expect(mocks.getUser).not.toHaveBeenCalled();
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("does not invoke payment functions when only a Pi identity exists", async () => {
    setup(); mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const result = await createPiTopup({ amount: 1.25, description: "Top-up", txType: "deposit" }, vi.fn(), "pi-owner");
    expect(result.status).toBe("error");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
  it("rejects mismatched owners even when a wallet row is returned", async () => {
    const { wallet } = setup();
    wallet.single.mockResolvedValue({ data: {
      wallet_id: "other-wallet", user_id: "another-user", pi_balance: 0,
      idpoints_balance: 0, reward_idpoints: 0, deposit_idpoints: 0,
      cashback_balance: 0, pi_wallet_address: null,
    }, error: null });
    await expect(readTopupWallet("pi-owner")).rejects.toThrow("ownership not confirmed");
    expect(mocks.from).not.toHaveBeenCalledWith("ledger");
  });
  it("does not synthesize a balance if wallet or ledger RLS prevents a read", async () => {
    const { ledger } = setup();
    ledger.limit.mockResolvedValue({ data: null, error: new Error("RLS denied") });
    await expect(readTopupWallet("pi-owner")).rejects.toThrow("Ledger refresh failed");
  });
});
