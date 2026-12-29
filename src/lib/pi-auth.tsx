import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { PiAdsApi } from "./piAds";
import { adoptPiWalletSession, resolveWalletUser } from "./pi-wallet-session";

type PiAuthResult = {
  accessToken: string;
  user: { uid: string; username: string };
};
type PiSDK = {
  init: (opts: { version: string; sandbox?: boolean }) => Promise<void> | void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: unknown) => void,
  ) => Promise<PiAuthResult>;
  Ads?: PiAdsApi;
};
declare global {
  interface Window { Pi?: PiSDK }
}

export type PiUser = { uid: string; username: string };
export type PiSessionStatus =
  | "idle" | "loading" | "authenticating" | "authenticated"
  | "unauthenticated" | "error";

type PiAuthCtx = {
  status: PiSessionStatus;
  user: PiUser | null;
  accessToken: string | null;
  error: string | null;
  walletError: string | null;
  sdkReady: boolean;
  signIn: () => Promise<void>;
  signOut: () => void;
};

const STORAGE_KEY = "idspace.pi.session";
const SDK_URL = "https://sdk.minepi.com/pi-sdk.js";
const BRIDGE_URL =
  "https://qpkxhwijzevijjcbukfj.supabase.co/functions/v1/pi-auth-bridge";

type PiConfig = { sandbox: boolean; version: string };
let cachedConfig: PiConfig | null = null;

async function loadConfig(): Promise<PiConfig> {
  if (cachedConfig) return cachedConfig;
  try {
    const res = await fetch("/api/pi-config", { method: "GET" });
    if (res.ok) {
      const c = (await res.json()) as PiConfig;
      cachedConfig = { sandbox: !!c.sandbox, version: c.version || "2.0" };
      return cachedConfig;
    }
  } catch { /* ignore */ }
  cachedConfig = { sandbox: false, version: "2.0" };
  return cachedConfig;
}

const Ctx = createContext<PiAuthCtx | null>(null);

function loadSdk(): Promise<PiSDK | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.Pi) return Promise.resolve(window.Pi);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SDK_URL}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.Pi ?? null), { once: true });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = SDK_URL;
    s.async = true;
    s.onload = () => resolve(window.Pi ?? null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

type Persisted = { user: PiUser; accessToken: string; validatedAt: string };

function readStored(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Persisted;
    if (!p?.user?.uid || !p?.accessToken) return null;
    return p;
  } catch { return null; }
}

async function tryBridgeAuth(
  accessToken: string,
  claimedUid?: string,
): Promise<{ user: PiUser; walletError: string | null }> {
  const res = await fetch(BRIDGE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ accessToken, piUid: claimedUid }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    piUid?: string;
    username?: string;
    email?: string;
    password?: string;
    session?: { access_token: string; refresh_token: string } | null;
    error?: string;
  };
  if (!res.ok || !data.ok || !data.piUid) {
    throw new Error(data.error || `Bridge failed (${res.status})`);
  }

  const verifiedUser: PiUser = { uid: data.piUid, username: data.username || "" };
  let walletError: string | null = null;

  try {
    const { supabase } = await import("@/integrations/supabase/client");

    const existing = await supabase.auth.getSession();
    if (!existing.data.session?.user?.id) {
      if (data.session?.access_token && data.session?.refresh_token) {
        const setRes = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (setRes.error || !setRes.data?.session) {
          throw new Error(setRes.error?.message || "Supabase setSession failed");
        }
      } else if (data.email && data.password) {
        const signed = await supabase.auth.signInWithPassword({
          email: data.email,
          password: data.password,
        });
        if (signed.error || !signed.data?.session) {
          throw new Error(signed.error?.message || "Supabase signInWithPassword failed");
        }
      } else {
        throw new Error("Bridge returned no session or credentials");
      }
    }

    await supabase.auth.getSession();

    try {
      await resolveWalletUser(supabase, verifiedUser.uid);
    } catch { /* trigger handle_new_user menangani wallet */ }
  } catch (err) {
    walletError = err instanceof Error ? err.message : "Supabase session unavailable";
    toast.error(`Session error: ${walletError}`);
  }

  return { user: verifiedUser, walletError };
}

async function validateOnBackend(
  accessToken: string,
  claimedUid?: string,
): Promise<{ user: PiUser; walletError: string | null }> {
  try {
    return await tryBridgeAuth(accessToken, claimedUid);
  } catch (bridgeErr) {
    const res = await fetch("/api/auth/pi", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: PiUser;
      session?: { access_token: string; refresh_token: string } | null;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.user) {
      throw bridgeErr;
    }
    let walletError: string | null =
      bridgeErr instanceof Error ? bridgeErr.message : "Bridge unavailable";
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      try {
        await resolveWalletUser(supabase, data.user.uid);
        walletError = null;
      } catch (existingSessionError) {
        if (data.session?.access_token && data.session.refresh_token) {
          await adoptPiWalletSession(
            supabase,
            import.meta.env["VITE_SUPABASE_URL"] ?? "",
            data.user.uid,
            data.session,
          );
          walletError = null;
        } else {
          throw existingSessionError;
        }
      }
    } catch (err) {
      walletError = err instanceof Error ? err.message : walletError;
    }
    return { user: data.user, walletError };
  }
}

export function PiAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<PiSessionStatus>("idle");
  const [user, setUser] = useState<PiUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const sdkRef = useRef<PiSDK | null>(null);
  const autoRan = useRef(false);

  const clearSession = useCallback(() => {
    setUser(null); setAccessToken(null); setWalletError(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }, []);

  const doAuthenticate = useCallback(async (sdk: PiSDK) => {
    setStatus("authenticating"); setError(null);
    try {
      let pendingPayment: unknown = null;
      const result = await sdk.authenticate(["username", "payments"], (payment) => {
        pendingPayment = payment;
      });
      if (!result?.accessToken) throw new Error("Authentication cancelled");
      const validation = await validateOnBackend(result.accessToken, result.user?.uid);
      setWalletError(validation.walletError);
      if (pendingPayment && !validation.walletError) {
        const p = pendingPayment as { identifier?: string; transaction?: { txid: string } | null };
        if (p.identifier) {
          void import("./pi-payments").then(({ resumeIncompletePayment }) =>
            resumeIncompletePayment(p as Parameters<typeof resumeIncompletePayment>[0]),
          ).catch(() => { /* ignore */ });
        }
      }
      const persisted: Persisted = {
        user: validation.user, accessToken: result.accessToken,
        validatedAt: new Date().toISOString(),
      };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(persisted)); } catch { /* ignore */ }
      setUser(validation.user); setAccessToken(result.accessToken);
      setStatus("authenticated");
      toast.success(`Welcome, @${validation.user.username}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Authentication failed";
      const friendly =
        /cancel/i.test(msg) ? "Authentication was cancelled." :
        /timeout/i.test(msg) ? "Network timeout — please try again." :
        /invalid/i.test(msg) ? "Invalid access token — please sign in again." :
        msg;
      setError(friendly); setStatus("error");
      clearSession();
      toast.error(friendly);
    }
  }, [clearSession]);

  const signIn = useCallback(async () => {
    if (typeof window === "undefined") return;
    setStatus("loading"); setError(null);
    let sdk = sdkRef.current;
    if (!sdk) {
      sdk = await loadSdk();
      if (!sdk) {
        const msg = "Pi SDK unavailable — please open this app inside the Pi Browser.";
        setError(msg); setStatus("error"); toast.error(msg);
        return;
      }
      try {
        const cfg = await loadConfig();
        await sdk.init({ version: cfg.version, sandbox: cfg.sandbox });
      } catch {
        const msg = "Pi SDK failed to initialize.";
        setError(msg); setStatus("error"); toast.error(msg);
        return;
      }
      sdkRef.current = sdk;
      setSdkReady(true);
    }
    await doAuthenticate(sdk);
  }, [doAuthenticate]);

  const signOut = useCallback(() => {
    clearSession();
    void import("@/integrations/supabase/client")
      .then(({ supabase }) => supabase.auth.signOut())
      .catch(() => { /* ignore */ });
    setStatus("unauthenticated"); setError(null);
    toast("Signed out");
  }, [clearSession]);

  useEffect(() => {
    if (autoRan.current) return;
    autoRan.current = true;
    let cancelled = false;

    (async () => {
      setStatus("loading");
      const stored = readStored();
      if (stored) {
        try {
          const validation = await validateOnBackend(stored.accessToken, stored.user.uid);
          if (cancelled) return;
          setUser(validation.user); setWalletError(validation.walletError); setAccessToken(stored.accessToken);
          setStatus("authenticated");
          return;
        } catch {
          clearSession();
        }
      }
      const sdk = await loadSdk();
      if (cancelled) return;
      if (!sdk) {
        setStatus("unauthenticated");
        return;
      }
      try {
        const cfg = await loadConfig();
        await sdk.init({ version: cfg.version, sandbox: cfg.sandbox });
      } catch {
        setStatus("unauthenticated");
        return;
      }
      sdkRef.current = sdk;
      setSdkReady(true);
      await doAuthenticate(sdk);
    })();

    return () => { cancelled = true; };
  }, [clearSession, doAuthenticate]);

  const value = useMemo<PiAuthCtx>(() => ({
    status, user, accessToken, error, walletError, sdkReady, signIn, signOut,
  }), [status, user, accessToken, error, walletError, sdkReady, signIn, signOut]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePiAuth(): PiAuthCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePiAuth must be used within <PiAuthProvider>");
  return v;
}
