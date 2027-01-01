import { describe, expect, it } from "vitest";
import { isAppWalletUnconfigured, U2A_PENDING_MESSAGE } from "./pi-u2a";

describe("U2A app-wallet fail-soft classification", () => {
  it.each([
    "App Wallet Misconfigured",
    "Request failed (404)",
    "App Wallet Mainnet not active",
    "App Wallet Mainnet belum aktif",
  ])("recognizes %s without exposing provider details", message => {
    expect(isAppWalletUnconfigured(new Error(message))).toBe(true);
    expect(U2A_PENDING_MESSAGE).toBe("U2A Pending — App Wallet Mainnet belum aktif");
  });

  it("recognizes HTTP 404 in function error context", () => {
    expect(isAppWalletUnconfigured({ context: { status: 404 } })).toBe(true);
  });

  it("does not classify unrelated failures as an inactive app wallet", () => {
    expect(isAppWalletUnconfigured(new Error("Network timeout"))).toBe(false);
    expect(isAppWalletUnconfigured({ context: { status: 401 } })).toBe(false);
    expect(isAppWalletUnconfigured(null)).toBe(false);
  });
});
