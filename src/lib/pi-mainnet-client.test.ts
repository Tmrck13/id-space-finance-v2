import { afterEach, describe, expect, it, vi } from "vitest";
import { mainnetPublicConfig } from "./pi-mainnet-config";
import { getPiMainnetClient, MAINNET_SESSION_KEY, mainnetFetch } from "./pi-mainnet-client";
import { PI_TOPUP_ORIGIN } from "./pi-topup";

const mocks = vi.hoisted(() => ({ config: vi.fn(), create: vi.fn() }));
vi.mock("./pi-mainnet.functions", () => ({ getPiMainnetConfig: mocks.config }));
vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.create }));
const key = "sb_publishable_test_only";
const token = (origin: string) => `header.${btoa(JSON.stringify({ iss: `${origin}/auth/v1` }))}.signature`;
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("isolated Mainnet client", () => {
  it("rejects missing, secret, service-role and JWT keys before exposing public config", () => {
    for (const value of [undefined, "", "sb_secret_test", "header.payload.signature", "service_role"]) {
      expect(() => mainnetPublicConfig(value)).toThrow("Publishable Key only");
    }
    expect(mainnetPublicConfig(key)).toEqual({ url: PI_TOPUP_ORIGIN, publishableKey: key });
  });
  it("does not create a browser Auth client during SSR", async () => {
    await expect(getPiMainnetClient()).rejects.toThrow("browser session");
    expect(mocks.config).not.toHaveBeenCalled();
  });
  it("rejects a foreign configured origin before creating a client", async () => {
    vi.stubGlobal("window", {});
    mocks.config.mockResolvedValue({ url: "https://foreign.example", publishableKey: key });
    await expect(getPiMainnetClient()).rejects.toThrow("connection mismatch");
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("blocks foreign bearer tokens and URLs before any request", () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect(() => mainnetFetch(key)(`${PI_TOPUP_ORIGIN}/auth/v1/user`, { headers: { Authorization: `Bearer ${token("https://foreign.example")}` } })).toThrow("different backend");
    expect(() => mainnetFetch(key)("https://foreign.example/rest/v1/wallets")).toThrow("connection mismatch");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends only the Mainnet apikey and matching Auth bearer, never an opaque key as bearer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}")); vi.stubGlobal("fetch", fetchMock);
    await mainnetFetch(key)(`${PI_TOPUP_ORIGIN}/rest/v1/wallets`, { headers: { Authorization: `Bearer ${key}` } });
    const headers = fetchMock.mock.calls[0]?.[1].headers as Headers;
    expect(headers.get("apikey")).toBe(key);
    expect(headers.has("Authorization")).toBe(false);
    const bearer = `Bearer ${token(PI_TOPUP_ORIGIN)}`;
    await mainnetFetch(key)(`${PI_TOPUP_ORIGIN}/auth/v1/user`, { headers: { Authorization: bearer } });
    expect((fetchMock.mock.calls[1]?.[1].headers as Headers).get("Authorization")).toBe(bearer);
  });
  it("uses the Mainnet session namespace and never consumes Cloud OAuth redirects", async () => {
    vi.stubGlobal("window", {});
    mocks.config.mockResolvedValue({ url: PI_TOPUP_ORIGIN, publishableKey: key });
    mocks.create.mockReturnValue({ marker: "mainnet-client" });
    await getPiMainnetClient();
    expect(mocks.create).toHaveBeenCalledWith(PI_TOPUP_ORIGIN, key, expect.objectContaining({ auth: {
      storageKey: MAINNET_SESSION_KEY, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
    } }));
  });
});