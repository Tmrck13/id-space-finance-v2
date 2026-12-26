export type PiAdType = "interstitial" | "rewarded";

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
      result: "AD_CLOSED" | "AD_DISPLAY_ERROR" | "AD_NETWORK_ERROR" | "AD_NOT_AVAILABLE";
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

export function isPiBrowserContext(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const isPiBrowser = /PiBrowser|Pi Browser/i.test(navigator.userAgent);
  const ads = window.Pi?.Ads;

  return (
    isPiBrowser &&
    typeof ads?.isAdReady === "function" &&
    typeof ads.requestAd === "function" &&
    typeof ads.showAd === "function"
  );
}

export async function triggerPiAd(type: PiAdType): Promise<boolean> {
  try {
    if (!isPiBrowserContext()) return false;

    const ads = window.Pi?.Ads;
    if (!ads) return false;

    const readiness = await ads.isAdReady(type);
    if (readiness.type !== type) return false;

    if (!readiness.ready) {
      const request = await ads.requestAd(type);
      if (request.type !== type || request.result !== "AD_LOADED") return false;
    }

    const result = await ads.showAd(type);
    if (result.type !== type) return false;

    // This is only an ad-display status; IDPoints rewards remain server-authoritative.
    return result.result === "AD_CLOSED" || result.result === "AD_REWARDED";
  } catch {
    return false;
  }
}