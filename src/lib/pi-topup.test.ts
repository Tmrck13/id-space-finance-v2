import { describe, expect, it, vi } from "vitest";
import { runPiTopup, parseTopupCompletion, verifyTopupLedger, validateTopupFunctionResponse, type TopupDependencies, type TopupSDK } from "./pi-topup";
import { confirmDeposit } from "./idpoints-store";
import { U2A_PENDING_MESSAGE } from "./pi-u2a";

const request = { amount: 0.74, txType: "deposit" as const, description: "Mainnet Top-Up 0.74 Pi" };
const completion = (paymentId = "p", txid = "tx", amount = 0.74) => ({ ok: true as const, idempotent: false, status: "COMPLETED" as const, wallet_id: "wallet-1", ledger_id: "ledger-1", payment_id: paymentId, txid, tx_type: "DEPOSIT_PI" as const, amount });
type Callbacks = Parameters<TopupSDK["createPayment"]>[1];
function setup(action: (callbacks: Callbacks) => void | Promise<void>, overrides: Partial<TopupDependencies> = {}) {
  const deps: TopupDependencies = {
    prepare: vi.fn().mockResolvedValue({ userId: "verified-session-user", pi: { createPayment: (_data: unknown, callbacks: Callbacks) => action(callbacks) } }),
    invoke: vi.fn(async (name, body) => name === "pi-payment-complete" ? completion(String(body.paymentId), String(body.txid), Number(body.amount)) : undefined),
    verifyAndRefresh: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return { deps, result: runPiTopup(request, deps) };
}

describe("Server-authoritative Pi top-up", () => {
  it.each(["App Wallet Misconfigured", "Request failed (404)", "App Wallet Mainnet not active"])("fails soft for %s without settlement", async message => {
    const record = vi.fn().mockResolvedValue(undefined);
    const { deps, result } = setup(cb => { cb.onError(new Error(message), { identifier: "payment-a" }); cb.onReadyForServerCompletion("payment-a", "tx"); }, { recordUnconfigured: record });
    expect(await result).toMatchObject({ status: "pending", message: U2A_PENDING_MESSAGE, paymentId: "payment-a", reason: "app_wallet_unconfigured" });
    expect(record).toHaveBeenCalledOnce();
    expect(deps.invoke).not.toHaveBeenCalled();
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it("keeps misconfigured approval pending even if event logging fails", async () => {
    const { deps, result } = setup(cb => { cb.onReadyForServerApproval("p"); cb.onReadyForServerCompletion("p", "tx"); }, {
      invoke: vi.fn().mockRejectedValue({ context: { status: 404 } }),
      recordUnconfigured: vi.fn().mockRejectedValue(new Error("RLS denied")),
    });
    expect(await result).toMatchObject({ status: "pending", message: U2A_PENDING_MESSAGE });
    expect(deps.invoke).toHaveBeenCalledOnce();
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it("does not log a diagnostic without paymentId and preserves pending on synchronous SDK failure", async () => {
    const record = vi.fn();
    const { result } = setup(() => { throw new Error("App Wallet Misconfigured"); }, { recordUnconfigured: record });
    expect(await result).toMatchObject({ status: "pending", message: U2A_PENDING_MESSAGE });
    expect(record).not.toHaveBeenCalled();
  });
  it("accepts the exact supplied completion example and an idempotent retry", () => {
    const sample = { ...completion("pi_pay_sample_0001", "txid_sample_mainnet_0001", 1.25), wallet_id: "00000000-0000-0000-0000-000000000001", ledger_id: "00000000-0000-0000-0000-000000000002" };
    expect(parseTopupCompletion(sample, sample.payment_id, sample.txid, 1.25)).toEqual(sample);
    expect(parseTopupCompletion({ ...sample, idempotent: true }, sample.payment_id, sample.txid, 1.25).idempotent).toBe(true);
  });
  it("rejects mismatched payment, chain transaction, amount, missing IDs and incomplete results", () => {
    for (const response of [{}, { ...completion(), payment_id: "other" }, { ...completion(), txid: "other" }, { ...completion(), amount: 1.25 }, { ...completion(), ledger_id: "" }, { ...completion(), wallet_id: "" }, { ...completion(), status: "PENDING" }, { ...completion(), tx_type: "WITHDRAW" }]) {
      expect(() => parseTopupCompletion(response, "p", "tx", 0.74)).toThrow();
    }
  });
  it("requires the completion ledger to belong to the signed-in wallet with the exact Pi credit", () => {
    const wallet = { id: "wallet-1", user_id: "member-1" };
    const entry = { id: "ledger-1", wallet_id: "wallet-1", currency: "pi", amount: 0.74, status: "success", transaction_type: "DEPOSIT_PI" };
    expect(() => verifyTopupLedger(completion(), wallet, "member-1", entry)).not.toThrow();
    expect(() => verifyTopupLedger(completion(), wallet, "member-1", { ...entry, currency: "PI", status: "COMPLETED" })).not.toThrow();
    expect(() => verifyTopupLedger(completion(), wallet, "other-member", entry)).toThrow();
    for (const patch of [{ id: "other" }, { wallet_id: "other" }, { amount: 1.25 }, { currency: "idpoints" }, { status: "pending" }, { transaction_type: "OTHER" }]) {
      expect(() => verifyTopupLedger(completion(), wallet, "member-1", { ...entry, ...patch })).toThrow();
    }
  });
  it("requires the exact APPROVED response for the current payment", () => {
    expect(() => validateTopupFunctionResponse("pi-payment-approve", { ok: true, status: "APPROVED", paymentId: "p" }, "p")).not.toThrow();
    for (const response of [{ ok: true }, { ok: true, status: "APPROVED", paymentId: "other" }, { ok: true, status: "PENDING", paymentId: "p" }]) {
      expect(() => validateTopupFunctionResponse("pi-payment-approve", response, "p")).toThrow();
    }
  });
  it("permits object RPC results without an ok envelope only for further ledger verification", () => {
    expect(() => validateTopupFunctionResponse("pi-payment-complete", {}, "p")).toThrow();
    const deps = setup(cb => { cb.onReadyForServerApproval("p"); cb.onReadyForServerCompletion("p", "tx"); }, {
      invoke: async (name, body) => validateTopupFunctionResponse(name, name === "pi-payment-approve" ? { ok: true, status: "APPROVED", paymentId: "p" } : {}, String(body.paymentId)),
      verifyAndRefresh: vi.fn().mockRejectedValue(new Error("No verified ledger")),
    });
    return expect(deps.result).resolves.toMatchObject({ status: "pending" });
  });
  it("rejects uppercase pending/failed and explicit RPC failures", () => {
    for (const response of [null, [], { status: "PENDING" }, { status: "FAILED" }, { status: "APPROVED" }, { ok: false }, { success: false }, { error: "failed" }, { paymentId: "other" }]) {
      expect(() => validateTopupFunctionResponse("pi-payment-complete", response, "p")).toThrow();
    }
  });
  it("sends the requested approval/completion bodies and refreshes before reporting success", async () => {
    const { deps, result } = setup(async cb => {
      cb.onReadyForServerApproval("payment-a");
      cb.onReadyForServerCompletion("payment-a", "tx-a");
    });
    expect(await result).toMatchObject({ status: "completed", paymentId: "payment-a", txid: "tx-a" });
    expect(deps.invoke).toHaveBeenNthCalledWith(1, "pi-payment-approve", { paymentId: "payment-a", expectedAmount: 0.74, txType: "deposit", note: request.description });
    expect(deps.invoke).toHaveBeenNthCalledWith(2, "pi-payment-complete", { paymentId: "payment-a", txid: "tx-a", userId: "verified-session-user", txType: "deposit", amount: 0.74, description: request.description });
    expect(deps.verifyAndRefresh).toHaveBeenNthCalledWith(1, "payment-a", "tx-a", 0.74, completion("payment-a", "tx-a"));
  });
  it("stops on approval failure even if the SDK calls completion", async () => {
    const invoke = vi.fn().mockRejectedValue(new Error("approval unavailable"));
    const { deps, result } = setup(cb => { cb.onReadyForServerApproval("p"); cb.onReadyForServerCompletion("p", "tx"); }, { invoke });
    expect((await result).status).toBe("error");
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it("keeps completion errors pending rather than claiming success", async () => {
    const invoke = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("timeout"));
    const { deps, result } = setup(cb => { cb.onReadyForServerApproval("p"); cb.onReadyForServerCompletion("p", "tx"); }, { invoke });
    expect((await result).status).toBe("pending");
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it("keeps a failed ledger/wallet refresh pending", async () => {
    const { result } = setup(cb => { cb.onReadyForServerApproval("p"); cb.onReadyForServerCompletion("p", "tx"); }, { verifyAndRefresh: vi.fn().mockRejectedValue(new Error("not settled")) });
    expect((await result).status).toBe("pending");
  });
  it("does not complete a mismatched or unapproved payment", async () => {
    const { deps, result } = setup(cb => cb.onReadyForServerCompletion("foreign", "tx"));
    expect((await result).status).toBe("pending");
    expect(deps.invoke).not.toHaveBeenCalled();
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it.each(["cancel", "error"])("records %s without invoking settlement or changing balances", async kind => {
    const { deps, result } = setup(cb => kind === "cancel" ? cb.onCancel("p") : cb.onError(new Error("SDK failed")));
    expect((await result).status).toBe(kind === "cancel" ? "cancelled" : "error");
    expect(deps.invoke).not.toHaveBeenCalled();
    expect(deps.verifyAndRefresh).not.toHaveBeenCalled();
  });
  it("deduplicates SDK approval and completion callbacks", async () => {
    const { deps, result } = setup(cb => {
      cb.onReadyForServerApproval("p"); cb.onReadyForServerApproval("p");
      cb.onReadyForServerCompletion("p", "tx"); cb.onReadyForServerCompletion("p", "tx");
    });
    expect((await result).status).toBe("completed");
    expect(deps.invoke).toHaveBeenCalledTimes(2);
    expect(deps.verifyAndRefresh).toHaveBeenCalledTimes(1);
  });
  it("blocks incompatible connection/session before opening Pi payment", async () => {
    const { deps, result } = setup(() => { throw new Error("must not run"); }, { prepare: vi.fn().mockRejectedValue(new Error("wrong project")) });
    expect((await result).status).toBe("error");
    expect(deps.invoke).not.toHaveBeenCalled();
  });
  it("blocks the legacy manual deposit credit function", () => {
    expect(confirmDeposit("any-pending-deposit")).toBe(false);
  });
});
