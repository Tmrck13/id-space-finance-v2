import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { adoptPiWalletSession, assertSessionOrigin, resolveWalletUser, resolvePiBridgeSession } from "./pi-wallet-session";

const origin = "https://mainnet-test.example";
const session = { access_token: `test.${btoa(JSON.stringify({ iss: `${origin}/auth/v1` }))}.test`, refresh_token: "synthetic-refresh" };
function setup(piUid = "pi-member") {
  const profile = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), single: vi.fn().mockResolvedValue({ data: { id: "auth-member", pi_uid: piUid }, error: null }) };
  const auth = {
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "auth-member" } }, error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: "auth-member" } } }, error: null }),
    verifyOtp: vi.fn().mockResolvedValue({ data: { session: {} }, error: null }),
    setSession: vi.fn().mockResolvedValue({ error: null }), signOut: vi.fn().mockResolvedValue({ error: null }),
  };
  const from = vi.fn().mockReturnValue(profile);
  return { client: { auth, from } as unknown as SupabaseClient<Database>, auth, from, profile };
}

describe("Pi wallet Auth session", () => {
  it("reuses a matching Mainnet session without requiring bridge OTP", async () => {
    const { client, auth } = setup();
    await resolvePiBridgeSession(client, "pi-member");
    expect(auth.verifyOtp).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });
  it("clears a stale Pi account before adopting and checking the bridge session", async () => {
    const { client, auth, profile } = setup();
    profile.single.mockResolvedValueOnce({ data: { id: "auth-member", pi_uid: "old-pi" }, error: null });
    await resolvePiBridgeSession(client, "pi-member", "synthetic-otp");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ type: "magiclink", token_hash: "synthetic-otp" });
    expect(auth.signOut.mock.invocationCallOrder[0]).toBeLessThan(auth.verifyOtp.mock.invocationCallOrder[0]!);
    expect(auth.getUser).toHaveBeenCalledTimes(2);
  });
  it("clears a mismatched session even when no bridge credential is available", async () => {
    const { client, auth } = setup("old-pi");
    await expect(resolvePiBridgeSession(client, "pi-member")).rejects.toThrow("belum menyediakan");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
  it("adopts a backend-issued matching session and verifies its Pi owner", async () => {
    const { client, auth, profile } = setup();
    await adoptPiWalletSession(client, origin, "pi-member", session);
    expect(auth.setSession).toHaveBeenCalledWith(session);
    expect(auth.getUser).toHaveBeenCalled();
    expect(profile.eq).toHaveBeenCalledWith("id", "auth-member");
  });
  it("rejects foreign project and malformed tokens before sending any credentials", async () => {
    const { client, auth } = setup();
    await expect(adoptPiWalletSession(client, "https://another.example", "pi-member", session)).rejects.toThrow("different backend");
    expect(auth.setSession).not.toHaveBeenCalled();
    for (const token of ["", "not-jwt", "a.invalid.c"]) expect(() => assertSessionOrigin(token, origin)).toThrow();
  });
  it("reports installation failure instead of silently permitting wallet access", async () => {
    const { client, auth } = setup();
    auth.setSession.mockResolvedValue({ error: new Error("expired") });
    await expect(adoptPiWalletSession(client, origin, "pi-member", session)).rejects.toThrow("could not be installed");
    expect(auth.getUser).not.toHaveBeenCalled();
  });
  it("supports an existing verified Auth session without requiring an email login", async () => {
    const { client, auth } = setup();
    expect(await resolveWalletUser(client, "pi-member")).toBe("auth-member");
    expect(auth.setSession).not.toHaveBeenCalled();
  });
  it("requires real Auth for Pi-only login, never substitutes the Pi UID", async () => {
    const { client, auth, from } = setup();
    auth.getUser.mockResolvedValue({ data: { user: null }, error: null } as never);
    await expect(resolveWalletUser(client, "pi-member")).rejects.toThrow("bridge is required");
    expect(from).not.toHaveBeenCalled();
  });
  it("rejects another Pi account and removes an incorrectly adopted session", async () => {
    const { client, auth } = setup("other-pi-account");
    await expect(adoptPiWalletSession(client, origin, "pi-member", session)).rejects.toThrow("does not match");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("fails closed if RLS hides the identity mapping", async () => {
    const { client, profile } = setup();
    profile.single.mockResolvedValue({ data: null, error: new Error("RLS denied") } as never);
    await expect(resolveWalletUser(client, "pi-member")).rejects.toThrow("does not match");
  });
});
