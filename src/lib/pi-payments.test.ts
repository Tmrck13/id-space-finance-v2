import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ client: vi.fn(), readWallet: vi.fn() }));
vi.mock("./pi-mainnet-client", () => ({ getPiMainnetClient: mocks.client }));
vi.mock("./pi-topup-client", () => ({ readTopupWallet: mocks.readWallet }));

import { PiPayments } from "./pi-payments";
import { U2A_PENDING_MESSAGE } from "./pi-u2a";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("Premium Store U2A fail-soft", () => {
  it("shows pending for an inactive app wallet without settlement or client event writes", async () => {
    const invoke = vi.fn();
    const from = vi.fn((table: string) => {
      if (table !== "profiles") throw new Error(`Unexpected table: ${table}`);
      const single = vi.fn().mockResolvedValue({ data: { id: "auth-owner", pi_uid: "pi-owner" }, error: null });
      const eq = vi.fn().mockReturnValue({ single });
      return { select: vi.fn().mockReturnValue({ eq }) };
    });
    const client = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: { id: "auth-owner" } }, error: null }) },
      from,
      functions: { invoke },
    };
    mocks.client.mockResolvedValue(client);
    const createPayment = vi.fn((_data: unknown, callbacks: {
      onError(error: Error, payment?: { identifier?: string }): void;
    }) => {
      callbacks.onError(new Error("App Wallet Misconfigured"), { identifier: "payment-1" });
    });
    vi.stubGlobal("window", { Pi: { createPayment } });

    const result = await PiPayments.createPayment({ productId: "idpoints_starter", userUid: "pi-owner" });

    expect(result).toMatchObject({ status: "pending", message: U2A_PENDING_MESSAGE, paymentId: "payment-1" });
    expect(invoke).not.toHaveBeenCalled();
    expect(mocks.readWallet).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalledWith("pi_payment_events");
  });
});
