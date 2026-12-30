export type PiAdType = "interstitial" | "rewarded";

export type PiAdOutcome =
  | "rewarded"
  | "closed"
  | "no_fill"
  | "unavailable"
  | "cancelled";

export interface PiAdReadyResponse {
  type: PiAdType;
  ready: boolean;
}

export interface PiAdRequestResponse {
  type: PiAdType;
  result: "AD_LOADED" | "AD_FAILED_TO_LOAD" | "AD_NOT_AVAILABLE";
}

export type PiAdShowResponse =
  | {
      type: "interstitial";
      result:
        | "AD_CLOSED"
        | "AD_DISPLAY_ERROR"
        | "AD_NETWORK_ERROR"
        | "AD_NOT_AVAILABLE";
    }
  | {
      type: "rewarded";
      result:
        | "AD_REWARDED"
        | "AD_CLOSED"
        | "AD_DISPLAY_ERROR"
        | "AD_NETWORK_ERROR"
        | "AD_NOT_AVAILABLE"
        | "ADS_NOT_SUPPORTED"
        | "USER_UNAUTHENTICATED";
      adId?: string;
    };

export interface PiAdsApi {
  isAdReady: (type: PiAdType) => Promise<PiAdReadyResponse>;
  requestAd: (type: PiAdType) => Promise<PiAdRequestResponse>;
  showAd: (type: PiAdType) => Promise<PiAdShowResponse>;
}

export interface PiAdGateResult {
  allowed: boolean;
  outcome: PiAdOutcome;
  adId?: string;
  detail?: string;
}

function logPiAd(stage: string, payload?: unknown): void {
  console.info(`[piAds] ${stage}`, payload ?? "");
}

function getPiAdsApi(): PiAdsApi | null {
  if (typeof window === "undefined") return null;
  const ads = window.Pi?.Ads;
  if (
    !ads ||
    typeof ads.isAdReady !== "function" ||
    typeof ads.requestAd !== "function" ||
    typeof ads.showAd !== "function"
  ) {
    return null;
  }
  return ads;
}

export function isPiBrowserContext(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  const hasAdsApi = getPiAdsApi() !== null;
  if (!hasAdsApi) return false;

  const isPiBrowserUa = /PiBrowser|Pi Browser/i.test(navigator.userAgent);
  return isPiBrowserUa || hasAdsApi;
}

export async function showRewardedAdWithGate(
  type: PiAdType = "rewarded",
): Promise<PiAdGateResult> {
  const ads = getPiAdsApi();

  if (!ads) {
    logPiAd("unavailable", { type, reason: "Pi.Ads API not found" });
    return {
      allowed: true,
      outcome: "unavailable",
      detail: "sdk_unavailable",
    };
  }

  try {
    const readiness = await ads.isAdReady(type);
    logPiAd("ready", readiness);

    if (readiness.type !== type) {
      logPiAd("unavailable", { type, readiness });
      return { allowed: true, outcome: "unavailable", detail: "type_mismatch" };
    }

    if (!readiness.ready) {
      const request = await ads.requestAd(type);
      logPiAd("requestAd", request);

      if (request.type !== type) {
        return { allowed: true, outcome: "unavailable", detail: "request_mismatch" };
      }

      if (request.result === "AD_NOT_AVAILABLE" || request.result === "AD_FAILED_TO_LOAD") {
        logPiAd("no_fill", request);
        return { allowed: true, outcome: "no_fill", detail: request.result };
      }
    }

    const result = await ads.showAd(type);
    logPiAd("shown", result);

    if (result.type !== type) {
      return { allowed: true, outcome: "unavailable", detail: "show_mismatch" };
    }

    if (result.result === "AD_REWARDED") {
      logPiAd("rewarded", result);
      return { allowed: true, outcome: "rewarded", adId: result.adId };
    }

    if (result.result === "AD_CLOSED") {
      logPiAd("closed", result);
      return { allowed: true, outcome: "closed", ...("adId" in result ? { adId: result.adId } : {}) };
    }

    if (
      result.result === "AD_NOT_AVAILABLE" ||
      result.result === "ADS_NOT_SUPPORTED"
    ) {
      logPiAd("no_fill", result);
      return { allowed: true, outcome: "no_fill", detail: result.result };
    }

    // USER_UNAUTHENTICATED, AD_DISPLAY_ERROR, AD_NETWORK_ERROR
    logPiAd("cancelled", result);
    return { allowed: false, outcome: "cancelled", detail: result.result };
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    logPiAd("no_fill", { type, detail });
    // Fail-open terkontrol agar klaim tetap bisa diuji saat sandbox/inventori kosong
    return { allowed: true, outcome: "no_fill", detail };
  }
}

export async function triggerPiAd(type: PiAdType): Promise<boolean> {
  // This is only an ad-display status; IDPoints rewards remain server-authoritative.
  const gate = await showRewardedAdWithGate(type);
  return gate.allowed && (gate.outcome === "rewarded" || gate.outcome === "closed");
}
