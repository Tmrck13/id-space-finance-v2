import { describe, expect, it } from "vitest";
import { isReputationTierActive, reputationProgress, REPUTATION_TIERS } from "./membership-progression";
import { selectPiAddress, validPiAddress, walletAddressCacheKey } from "./pi-wallet-address";

describe("Reputation from verified IDPoints", () => {
  it.each([[0,0],[1000,1],[5000,2],[15000,3]])("uses threshold %i for tier %i", (points, current) => {
    expect(reputationProgress(points).current).toBe(current);
  });
  it("requires evaluation at 50000, even above the threshold", () => {
    expect(reputationProgress(50000)).toMatchObject({current:3, percent:100, evaluationPending:true});
    expect(reputationProgress(80000).current).toBe(3);
    expect(reputationProgress(50000, true)).toMatchObject({current:4, percent:100, evaluationPending:false});
  });
  it("shows growth within the next interval and clamps invalid values", () => {
    expect(reputationProgress(500).percent).toBe(50);
    expect(reputationProgress(3000).percent).toBe(50);
    expect(reputationProgress(10000).percent).toBe(50);
    expect(reputationProgress(-1).percent).toBe(0);
    expect(reputationProgress(NaN).points).toBe(0);
    expect(REPUTATION_TIERS.map(tier => tier.name)).toEqual(["Explorer","Pioneer","Builder","Visionary","Legend"]);
  });
});
describe("Membership tier availability", () => {
  it("opens Explorer for an authenticated account while verified balances are unavailable", () => {
    expect(isReputationTierActive({ authenticated: true, ready: false, index: 0, current: 0 })).toBe(true);
  });
  it("keeps Explorer locked for a guest", () => {
    expect(isReputationTierActive({ authenticated: false, ready: false, index: 0, current: 0 })).toBe(false);
  });
  it.each([1, 2, 3, 4])("keeps tier index %i locked while verified balances are unavailable", (index) => {
    expect(isReputationTierActive({ authenticated: true, ready: false, index, current: 0 })).toBe(false);
  });
  it("preserves earned tiers when verified balances are ready", () => {
    expect(isReputationTierActive({ authenticated: true, ready: true, index: 1, current: 1 })).toBe(true);
  });
});

describe("Pi wallet address", () => {
  const address = `G${"A".repeat(55)}`;
  it("requires G, exactly 56 characters and Stellar base32 alphabet", () => {
    expect(validPiAddress(address)).toBe(true);
    for (const value of ["G", address + "A", "A".repeat(56), `G${"0".repeat(55)}`, address.toLowerCase()]) expect(validPiAddress(value)).toBe(false);
  });
  it("prefers account data over per-user fallback and rejects invalid values", () => {
    const cached = `G${"B".repeat(55)}`;
    expect(selectPiAddress(address, cached)).toBe(address);
    expect(selectPiAddress(null, "invalid", cached)).toBe(cached);
    expect(selectPiAddress(null, "")).toBe("");
    expect(walletAddressCacheKey("user-a")).not.toBe(walletAddressCacheKey("user-b"));
  });
});
