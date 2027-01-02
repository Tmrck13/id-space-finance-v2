import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  User, Edit3, CreditCard, Crown, Wallet, Shield, Lock, Bell,
  Globe, Moon, HelpCircle, MessageCircle, FileText, ChevronRight,
  LogOut, Camera, Check, QrCode, Star, Sparkles, Settings,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, SectionTitle, GoldRing } from "@/components/idspace/shell";
import { useSettings, useTap } from "@/lib/app-settings";
import { useIdpointsBalance } from "@/lib/idpoints-store";
import { useAccount } from "@/lib/account-store";
import { useDisplayAvatar } from "@/lib/use-display-avatar";
import {
  clearGuestAvatarAndNotify,
  writeGuestAvatarAndNotify,
} from "@/lib/avatar-sync";
import defaultAvatar from "@/assets/avatar.jpg";
import { isReputationTierActive, REPUTATION_TIERS, reputationProgress } from "@/lib/membership-progression";
import { PiWalletAddress } from "@/components/idspace/pi-wallet-address";
import { MemberCardDialog, MemberScannerDialog } from "@/components/idspace/member-card";
import { memberPayload } from "@/lib/member-card";
import { usePiAuth } from "@/lib/pi-auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/profile")({
  component: ProfilePage,
  head: () => ({
    meta: [
      { title: "Profile — IDPI" },
      { name: "description", content: "Your ID·SPACE Finance profile, membership, and settings." },
      { property: "og:title", content: "Profile — ID•SPACE Finance" },
      { property: "og:description", content: "Membership progression, internal member card and Pi wallet information." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const MEMBERSHIP_LEVELS: string[] = REPUTATION_TIERS.map((tier) => tier.name);
const LEVEL_COLORS: Record<string, string> = {
  Explorer: "#56FF76",
  Pioneer: "#8AE8A2",
  Builder: "#FFD76A",
  Visionary: "#E5E4E2",
  Legend: "#FFD76A",
};

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const AVATAR_BUCKET = "avatars";
const IDP_PER_IDR = 9;

const PROFILE_CACHE_PREFIX = "idspace_mainnet_profile_v1:";
const GUEST_PROFILE_KEY = "idspace_mainnet_guest_profile_v1";
const REGISTERED_CACHE_PREFIX = "idspace_registered_at_v1:";
const OPEN_SETTINGS_EVENT = "idspace:open-settings";

const EXPECTED_PI_NETWORK = "Pi Mainnet";
const EXPECTED_PI_API_URL = "https://api.minepi.com/v2";
const EXPECTED_PI_HORIZON_URL = "https://api.mainnet.minepi.com";

const envPiNetwork =
  (import.meta.env?.VITE_PI_NETWORK_PASSPHRASE as string | undefined) ?? EXPECTED_PI_NETWORK;
const envPiApiUrl =
  (import.meta.env?.VITE_PI_API_URL as string | undefined) ?? EXPECTED_PI_API_URL;
const envPiHorizonUrl =
  (import.meta.env?.VITE_PI_HORIZON_URL as string | undefined) ?? EXPECTED_PI_HORIZON_URL;

const isMainnetConfigValid =
  envPiNetwork === EXPECTED_PI_NETWORK &&
  envPiApiUrl.startsWith("https://api.minepi.com") &&
  envPiHorizonUrl.startsWith("https://api.mainnet.minepi.com");

interface UserProfileView {
  name: string;
  username: string;
  bio: string;
  memberId: string;
  walletAddress: string;
  fullWallet: string;
  membership: string;
  level: number;
  rank: string;
  registeredAt: string;
  piBalance: string;
  avatarUrl: string;
}

const DEMO_USER: UserProfileView = {
  name: "Guest",
  username: "—",
  bio: "Pi Pioneer · Islamic Finance Enthusiast",
  memberId: "—",
  walletAddress: "—",
  fullWallet: "",
  membership: "Explorer",
  level: 1,
  rank: "Member",
  registeredAt: "—",
  piBalance: "0.00000000",
  avatarUrl: defaultAvatar,
};

type Section = "overview" | "edit" | "card" | "membership" | "wallet" | "security" | "help" | "about";

interface ProfileOverrides {
  name: string | null;
  username: string | null;
  bio: string | null;
  avatarUrl: string | null;
}

const EMPTY_OVERRIDES: ProfileOverrides = {
  name: null,
  username: null,
  bio: null,
  avatarUrl: null,
};

function readProfileCache(key: string): Partial<Pick<ProfileOverrides, "name" | "username" | "bio">> {
  if (typeof window === "undefined") return {};
  try {
    const storageKey = key && key !== "guest" ? `${PROFILE_CACHE_PREFIX}${key}` : GUEST_PROFILE_KEY;
    const rawProfile = window.localStorage.getItem(storageKey);
    if (!rawProfile) return {};
    return JSON.parse(rawProfile) as Partial<Pick<ProfileOverrides, "name" | "username" | "bio">>;
  } catch {
    return {};
  }
}

function readOverridesForKey(key: string): ProfileOverrides {
  const parsed = readProfileCache(key);
  return {
    name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim() : null,
    username: typeof parsed.username === "string" && parsed.username.trim() ? parsed.username.trim() : null,
    bio: typeof parsed.bio === "string" && parsed.bio.trim() ? parsed.bio.trim() : null,
    avatarUrl: null,
  };
}

function writeProfileCache(
  key: string,
  payload: { name: string; username: string; bio: string }
): void {
  if (typeof window === "undefined") return;
  try {
    const storageKey = key && key !== "guest" ? `${PROFILE_CACHE_PREFIX}${key}` : GUEST_PROFILE_KEY;
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

function clearGuestStorage(key?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_PROFILE_KEY);
    if (key && key !== "guest") {
      window.localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${key}`);
    }
  } catch {
    // Abaikan error storage
  }
  clearGuestAvatarAndNotify();
}

function resolveFirstRegisteredAt(key: string, serverDate?: string | null): string {
  const normalizedServer = serverDate && serverDate !== "—" ? serverDate : null;
  if (typeof window === "undefined") return normalizedServer ?? "—";
  const storageKey = `${REGISTERED_CACHE_PREFIX}${key || "default"}`;
  try {
    const existing = window.localStorage.getItem(storageKey);
    if (existing) return existing;
    if (normalizedServer) {
      window.localStorage.setItem(storageKey, normalizedServer);
      return normalizedServer;
    }
    if (key && key !== "guest") {
      const nowIso = new Date().toISOString();
      window.localStorage.setItem(storageKey, nowIso);
      return nowIso;
    }
  } catch {
    // Abaikan error storage
  }
  return normalizedServer ?? "—";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Gagal membaca file gambar."));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

function formatDate(value?: string | null): string {
  if (!value || value === "—") return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("id-ID");
}

function getExt(file: File): string {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && ["jpg", "jpeg", "png", "webp"].includes(fromName)) return fromName;
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}

function isBlobUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith("blob:"));
}

async function requireActiveAuthUid(): Promise<string | null> {
  if (!isMainnetConfigValid) {
    toast.error("Konfigurasi Pi Mainnet belum sesuai. Periksa environment sebelum menyimpan.");
    return null;
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.id) {
    return null;
  }
  return data.user.id;
}

function ProfilePage() {
  const settings = useSettings() as ReturnType<typeof useSettings> & {
    openSettings?: () => void;
    setSettingsOpen?: (open: boolean) => void;
  };
  const { t } = settings;
  const tap = useTap();
  const { balance: localBalance } = useIdpointsBalance();
  const account = useAccount() as ReturnType<typeof useAccount> & {
    bio?: string;
    fullName?: string | null;
    memberCode?: string | null;
    avatar?: string;
    avatarUrl?: string;
    registeredAt?: string;
    walletAddress?: string;
    refresh?: () => Promise<void> | void;
  };
  const { status: piStatus, user: piUser, signOut: piSignOut } = usePiAuth() as ReturnType<typeof usePiAuth> & {
    signOut?: () => Promise<void> | void;
  };

  const piAuthed = piStatus === "authenticated" && Boolean(piUser?.uid);
  const identityKey =
    account.memberCode ||
    account.memberId ||
    (piUser?.uid ? `IDPI_${piUser.uid.replace(/-/g, "").slice(0, 8).toUpperCase()}` : "guest");
  const activeSessionKey = account.signedIn || piAuthed ? `${identityKey}` : "guest";

  const [section, setSection] = useState<Section>("overview");
  const [overrides, setOverrides] = useState<ProfileOverrides>(() => readOverridesForKey(activeSessionKey));
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevSessionKeyRef = useRef<string>(activeSessionKey);
  const prevAvatarOverrideRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevAvatarOverrideRef.current;
    if (prev && prev !== overrides.avatarUrl && isBlobUrl(prev)) {
      URL.revokeObjectURL(prev);
    }
    prevAvatarOverrideRef.current = overrides.avatarUrl;
  }, [overrides.avatarUrl]);

  useEffect(() => {
    return () => {
      if (prevAvatarOverrideRef.current && isBlobUrl(prevAvatarOverrideRef.current)) {
        URL.revokeObjectURL(prevAvatarOverrideRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (prevSessionKeyRef.current !== activeSessionKey) {
      prevSessionKeyRef.current = activeSessionKey;
      setOverrides(readOverridesForKey(activeSessionKey));
      setSection("overview");
    }
  }, [activeSessionKey]);

  const openLanguageSettings = () => {
    tap();
    if (typeof settings.openSettings === "function") {
      settings.openSettings();
      return;
    }
    if (typeof settings.setSettingsOpen === "function") {
      settings.setSettingsOpen(true);
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: { tab: "language" } }));
    }
  };

  const displayAvatar = useDisplayAvatar(overrides.avatarUrl);
  const reputationReady = account.signedIn && !account.loading && !account.error;
  const progression = reputationProgress(reputationReady ? account.idpointsBalance : 0);
  const piUsernameFormatted = piUser?.username ? `@${piUser.username.replace(/^@/, "")}` : "—";
  const effectiveMemberId =
    account.memberCode && account.memberCode !== "—"
      ? account.memberCode
      : account.memberId && account.memberId !== "—"
        ? account.memberId
        : piUser?.uid
          ? `IDPI_${piUser.uid.replace(/-/g, "").slice(0, 8).toUpperCase()}`
          : "—";
  const registeredDate = resolveFirstRegisteredAt(
    identityKey,
    account.registeredAt ?? (piAuthed ? new Date().toISOString() : null)
  );

  const serverDisplayName =
    account.fullName?.trim() ||
    (account.displayName && account.displayName !== "Guest" ? account.displayName : null) ||
    account.username ||
    piUsernameFormatted;

  const user: UserProfileView = account.signedIn
    ? {
        ...DEMO_USER,
        name: overrides.name ?? serverDisplayName,
        username: overrides.username ?? (account.username ? `@${account.username.replace(/^@/, "")}` : piUsernameFormatted),
        bio: overrides.bio ?? account.bio ?? DEMO_USER.bio,
        memberId: effectiveMemberId,
        walletAddress: account.walletAddress ?? "—",
        registeredAt: registeredDate,
        membership: REPUTATION_TIERS[progression.current]!.name,
        level: progression.current + 1,
        piBalance: !account.error && !account.loading ? account.piBalance.toFixed(8) : "Unavailable",
        avatarUrl: displayAvatar,
      }
    : piAuthed
      ? {
          ...DEMO_USER,
          name: overrides.name ?? piUsernameFormatted,
          username: overrides.username ?? piUsernameFormatted,
          bio: overrides.bio ?? DEMO_USER.bio,
          memberId: effectiveMemberId,
          walletAddress: account.walletAddress ?? "—",
          registeredAt: registeredDate,
          membership: REPUTATION_TIERS[0]!.name,
          level: 1,
          piBalance: "Unavailable",
          avatarUrl: displayAvatar,
        }
      : {
          ...DEMO_USER,
          name: overrides.name ?? DEMO_USER.name,
          username: overrides.username ?? DEMO_USER.username,
          bio: overrides.bio ?? DEMO_USER.bio,
          piBalance: "Unavailable",
          avatarUrl: displayAvatar,
        };

  const balance = account.signedIn ? account.idpointsBalance : localBalance;

  const handleAvatarUpload = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Pilih file gambar (JPG, PNG, atau WebP).");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Ukuran foto maksimal 2 MB.");
      return;
    }

    const previousAvatar = overrides.avatarUrl;
    const previewUrl = URL.createObjectURL(file);
    setOverrides((prev) => ({ ...prev, avatarUrl: previewUrl }));
    setUploadingAvatar(true);

    try {
      const authUid = await requireActiveAuthUid();
      if (!authUid) {
        if (!isMainnetConfigValid) {
          setOverrides((prev) => ({ ...prev, avatarUrl: previousAvatar }));
          return;
        }
        const persistedDataUrl = await readFileAsDataUrl(file);
        writeGuestAvatarAndNotify(persistedDataUrl);
        setOverrides((prev) => ({ ...prev, avatarUrl: persistedDataUrl }));
        toast.info(
          piUser?.uid
            ? "Foto tersimpan lokal untuk akun Pi ini. Sesi Supabase belum aktif untuk simpan permanen."
            : "Foto tersimpan lokal di browser. Masuk untuk menyimpan permanen ke akun."
        );
        return;
      }

      const ext = getExt(file);
      const path = `${authUid}/avatar.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, file, { upsert: true, contentType: file.type });

      if (uploadError) throw uploadError;

      const { data: pub } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
      const finalUrl = `${pub.publicUrl}?v=${Date.now()}`;

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ avatar: finalUrl, avatar_url: finalUrl, updated_at: new Date().toISOString() } as { avatar: string; updated_at: string })
        .eq("id", authUid);

      if (profileError) {
        const { error: fallbackAvatarError } = await supabase
          .from("profiles")
          .update({ avatar: finalUrl, updated_at: new Date().toISOString() })
          .eq("id", authUid);
        if (fallbackAvatarError) throw fallbackAvatarError;
      }

      writeGuestAvatarAndNotify(finalUrl);
      setOverrides((prev) => ({ ...prev, avatarUrl: finalUrl }));
      await account.refresh?.();
      toast.success("Foto profil berhasil diperbarui.");
    } catch (err) {
      setOverrides((prev) => ({ ...prev, avatarUrl: previousAvatar }));
      const msg = err instanceof Error ? err.message : "Gagal mengunggah foto profil.";
      toast.error(msg);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (payload: { name: string; username: string; bio: string }) => {
    const cleanName = payload.name.trim() || (piAuthed ? piUsernameFormatted : DEMO_USER.name);
    const cleanUsername = payload.username.replace(/^@+/, "").trim();
    const cleanBio = payload.bio.trim();
    const formattedUsername = cleanUsername
      ? `@${cleanUsername}`
      : piAuthed
        ? piUsernameFormatted
        : "—";

    const previousOverrides = overrides;

    if (!isMainnetConfigValid) {
      toast.error("Konfigurasi Pi Mainnet belum sesuai. Perubahan dibatalkan.");
      return;
    }

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      const authUid = authError ? null : authData.user?.id;

      if (authUid) {
        const { error } = await supabase
          .from("profiles")
          .update({
            full_name: cleanName,
            username: cleanUsername || null,
            updated_at: new Date().toISOString(),
          } as { username: string | null; updated_at: string })
          .eq("id", authUid);

        if (error) {
          const { error: fallbackError } = await supabase
            .from("profiles")
            .update({
              username: cleanUsername || null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", authUid);
          if (fallbackError) throw fallbackError;
        }

        await account.refresh?.();
      }

      const nextCached = {
        name: cleanName,
        username: formattedUsername,
        bio: cleanBio,
      };
      writeProfileCache(activeSessionKey, nextCached);
      setOverrides((prev) => ({
        ...prev,
        ...nextCached,
      }));

      toast.success("Update profil berhasil disimpan");
      setSection("overview");
    } catch (err) {
      setOverrides(previousOverrides);
      const msg = err instanceof Error ? err.message : "Gagal menyimpan profil.";
      toast.error(msg);
    }
  };

  const handleLogout = async () => {
    tap();
    try {
      await piSignOut?.();
      await supabase.auth.signOut();
      clearGuestStorage(activeSessionKey);
      setOverrides(EMPTY_OVERRIDES);
      setSection("overview");
      toast.success("Signed out.");
    } catch {
      toast.error("Gagal keluar dari sesi.");
    }
  };

  const renderSection = () => {
    switch (section) {
      case "edit":
        return (
          <EditProfile
            user={user}
            uploadingAvatar={uploadingAvatar}
            onPickAvatar={() => fileInputRef.current?.click()}
            onSave={handleSaveProfile}
            onBack={() => setSection("overview")}
          />
        );
      case "card":
        return <IslamicCard user={user} balance={balance} onBack={() => setSection("overview")} />;
      case "membership":
        return <MembershipSection user={user} balance={balance} ready={reputationReady} authenticated={account.signedIn || piAuthed} onBack={() => setSection("overview")} />;
      case "wallet":
        return <WalletSection user={user} balance={balance} onBack={() => setSection("overview")} />;
      case "security":
        return <SecuritySection onBack={() => setSection("overview")} />;
      case "help":
        return <HelpSection onBack={() => setSection("overview")} />;
      case "about":
        return <AboutSection onBack={() => setSection("overview")} />;
      default:
        return (
          <Overview
            user={user}
            balance={balance}
            uploadingAvatar={uploadingAvatar}
            t={t}
            tap={tap}
            onPickAvatar={() => fileInputRef.current?.click()}
            onOpenLanguageSettings={openLanguageSettings}
            onSection={setSection}
            onLogout={handleLogout}
          />
        );
    }
  };

  return (
    <AppShell active="Profile">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          void handleAvatarUpload(e.target.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <div className="mx-auto max-w-2xl">{renderSection()}</div>
    </AppShell>
  );
}

/* ---- Overview ---- */
function Overview({
  user,
  balance,
  uploadingAvatar,
  t,
  tap,
  onPickAvatar,
  onOpenLanguageSettings,
  onSection,
  onLogout,
}: {
  user: UserProfileView;
  balance: number;
  uploadingAvatar: boolean;
  t: (k: string) => string;
  tap: () => void;
  onPickAvatar: () => void;
  onOpenLanguageSettings: () => void;
  onSection: (s: Section) => void;
  onLogout: () => Promise<void>;
}) {
  const idrValue = Math.floor(balance / IDP_PER_IDR);
  const memberColor = LEVEL_COLORS[user.membership] ?? "#FFD76A";

  return (
    <>
      <div className="glass-card p-6 text-center mb-4">
        <div className="relative inline-block">
          <GoldRing>
            <img
              src={user.avatarUrl}
              alt={user.name}
              onError={(e) => {
                e.currentTarget.src = defaultAvatar;
              }}
              className="h-24 w-24 shrink-0 aspect-square rounded-full object-cover"
            />
          </GoldRing>
          <button
            type="button"
            disabled={uploadingAvatar}
            aria-label={t("profile.editPhoto")}
            onClick={() => {
              tap();
              onPickAvatar();
            }}
            className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full transition active:scale-90 disabled:opacity-60"
            style={{ background: memberColor, border: "2px solid #050806" }}
          >
            <Camera className="h-3.5 w-3.5 text-black" />
          </button>
        </div>
        <h1 className="mt-3 text-xl font-semibold text-white">{user.name}</h1>
        <p className="text-xs text-emerald-200/60">{user.username}</p>
        <div className="mt-1.5 flex items-center justify-center gap-1.5">
          <span
            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wide"
            style={
              isMainnetConfigValid
                ? {
                    background: "rgba(86, 255, 118, 0.12)",
                    border: "1px solid rgba(86, 255, 118, 0.35)",
                    color: "#56FF76",
                  }
                : {
                    background: "rgba(255, 159, 159, 0.14)",
                    border: "1px solid rgba(255, 159, 159, 0.4)",
                    color: "#FF9F9F",
                  }
            }
          >
            {isMainnetConfigValid ? "Pi Mainnet" : "Env Mismatch — Cek Mainnet"}
          </span>
        </div>
        {user.bio && <p className="mt-1 text-xs text-emerald-100/70">{user.bio}</p>}
        <div className="mt-2 flex items-center justify-center gap-2">
          <Crown className="h-4 w-4" style={{ color: memberColor }} />
          <span className="text-sm font-medium" style={{ color: memberColor }}>
            {user.membership} · Level {user.level} · {user.rank}
          </span>
        </div>
        <div className="mt-3 flex justify-center gap-6 text-center">
          <div>
            <div className="text-lg font-bold gold-shimmer">{balance.toLocaleString("id-ID")}</div>
            <div className="text-[10px] text-emerald-100/50 uppercase tracking-widest">IDPoints</div>
          </div>
          <div className="w-px" style={{ background: "rgba(255,215,106,.2)" }} />
          <div>
            <div className="text-lg font-bold text-white">Rp{idrValue.toLocaleString("id-ID")}</div>
            <div className="text-[10px] text-emerald-100/50 uppercase tracking-widest">Value</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            tap();
            onSection("edit");
          }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium text-black transition active:scale-95"
          style={{ background: `linear-gradient(90deg, ${memberColor}, #56FF76)` }}
        >
          <Edit3 className="h-4 w-4" />
          {t("profile.edit")}
        </button>
      </div>

      <div className="glass-card p-4 mb-4 space-y-2">
        <SectionTitle icon={<User className="h-4 w-4" />} title={t("profile.title")} />
        <InfoRow label={t("profile.memberId")} value={user.memberId} />
        <InfoRow label={t("profile.registered")} value={formatDate(user.registeredAt)} />
        <InfoRow label={t("profile.membership")} value={user.membership} valueColor={memberColor} />
        <InfoRow label={t("profile.level")} value={`${user.level} — ${user.rank}`} />
      </div>

      <div className="glass-card p-4 mb-4">
        <SectionTitle icon={<Sparkles className="h-4 w-4" />} title="Quick Access" />
        <div className="grid grid-cols-2 gap-2">
          {[
            { icon: <CreditCard className="h-5 w-5" />, label: t("profile.islamicCard"), section: "card" as Section },
            { icon: <Crown className="h-5 w-5" />, label: t("profile.membership"), section: "membership" as Section },
            { icon: <Wallet className="h-5 w-5" />, label: t("profile.piWallet"), section: "wallet" as Section },
            { icon: <Shield className="h-5 w-5" />, label: t("profile.security"), section: "security" as Section },
          ].map((item) => (
            <button
              type="button"
              key={item.label}
              onClick={() => {
                tap();
                onSection(item.section);
              }}
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white transition hover:-translate-y-0.5 active:scale-[.98]"
              style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" }}
            >
              <span
                className="grid h-9 w-9 place-items-center rounded-lg"
                style={{ background: "rgba(11,26,18,.9)", border: "1px solid rgba(255,215,106,.25)" }}
              >
                <span style={{ color: "#56FF76" }}>{item.icon}</span>
              </span>
              <span className="flex-1 text-left text-xs">{item.label}</span>
              <ChevronRight className="h-4 w-4 opacity-50" style={{ color: "#FFD76A" }} />
            </button>
          ))}
        </div>
      </div>

      <div className="glass-card p-4 mb-4">
        <SectionTitle icon={<Settings className="h-4 w-4" />} title="Settings & Legal" />
        <div className="space-y-2">
          <MenuRow icon={<Bell className="h-4 w-4" />} label={t("profile.notificationSettings")} to="/notifications" />
          <MenuRow icon={<Globe className="h-4 w-4" />} label={t("profile.language")} onClick={onOpenLanguageSettings} />
          <MenuRow icon={<Moon className="h-4 w-4" />} label={t("profile.theme")} badge="Soon" onClick={() => { tap(); toast(t("toast.comingSoon")); }} />
          <MenuRow icon={<HelpCircle className="h-4 w-4" />} label={t("profile.help")} onClick={() => { tap(); onSection("help"); }} />
          <MenuRow icon={<MessageCircle className="h-4 w-4" />} label={t("profile.support")} onClick={() => { tap(); onSection("about"); }} />
          <MenuRow icon={<FileText className="h-4 w-4" />} label={t("profile.terms")} to="/terms" />
          <MenuRow icon={<Lock className="h-4 w-4" />} label={t("profile.privacyPolicy")} to="/privacy" />
        </div>
      </div>

      <button
        type="button"
        onClick={() => void onLogout()}
        className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition active:scale-95 mb-4"
        style={{ background: "rgba(30,10,10,.8)", border: "1px solid rgba(255,118,118,.3)", color: "#FF9F9F" }}
      >
        <LogOut className="h-4 w-4" />
        {t("profile.logout")}
      </button>
    </>
  );
}

/* ---- Edit Profile ---- */
function EditProfile({
  user,
  uploadingAvatar,
  onPickAvatar,
  onSave,
  onBack,
}: {
  user: UserProfileView;
  uploadingAvatar: boolean;
  onPickAvatar: () => void;
  onSave: (payload: { name: string; username: string; bio: string }) => Promise<void>;
  onBack: () => void;
}) {
  const { t } = useSettings();
  const tap = useTap();
  const [localName, setLocalName] = useState(user.name);
  const [localUsername, setLocalUsername] = useState(user.username === "—" ? "" : user.username.replace(/^@/, ""));
  const [localBio, setLocalBio] = useState(user.bio);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    tap();
    setSaving(true);
    try {
      await onSave({ name: localName, username: localUsername, bio: localBio });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <BackHeader title={t("profile.edit")} onBack={onBack} />
      <div className="glass-card p-5 space-y-4">
        <div className="text-center">
          <div className="relative inline-block">
            <img
              src={user.avatarUrl}
              alt="Avatar"
              onError={(e) => {
                e.currentTarget.src = defaultAvatar;
              }}
              className="h-20 w-20 rounded-full object-cover border-2"
              style={{ borderColor: "#FFD76A" }}
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              aria-label={t("profile.editPhoto")}
              onClick={() => {
                tap();
                onPickAvatar();
              }}
              className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full disabled:opacity-60"
              style={{ background: "#FFD76A", border: "2px solid #050806" }}
            >
              <Camera className="h-3.5 w-3.5 text-black" />
            </button>
          </div>
          <p className="mt-2 text-xs gold-text">
            {uploadingAvatar ? "Mengunggah foto..." : t("profile.editPhoto")}
          </p>
        </div>

        <Field label="Full Name" value={localName} onChange={setLocalName} />
        <Field label="Username" value={localUsername} onChange={setLocalUsername} prefix="@" />
        <Field label="Bio" value={localBio} onChange={setLocalBio} multiline />

        <button
          type="button"
          disabled={saving || uploadingAvatar}
          onClick={() => void save()}
          className="w-full rounded-xl py-3 text-sm font-bold text-black transition active:scale-95 disabled:opacity-60"
          style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}
        >
          {saving ? "Menyimpan..." : t("profile.saveChanges")}
        </button>
      </div>
    </>
  );
}

/* ---- Islamic Profile Card ---- */
function IslamicCard({ user, balance, onBack }: { user: UserProfileView; balance: number; onBack: () => void }) {
  const { t } = useSettings();
  const memberColor = LEVEL_COLORS[user.membership] ?? "#FFD76A";
  const { user: piUser } = usePiAuth();
  const [cardOpen, setCardOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const uid = piUser?.uid ?? (user.memberId !== "—" ? user.memberId : "");
  const username = piUser?.username ?? user.username.replace(/^@/, "");

  useEffect(() => {
    let alive = true;
    if (!uid || username === "—") {
      setQrUrl(null);
      return;
    }

    void import("qrcode")
      .then((qr) => qr.toDataURL(memberPayload(uid, username), { width: 240, margin: 4 }))
      .then((url) => {
        if (alive) setQrUrl(url);
      })
      .catch(() => {
        if (alive) setQrUrl(null);
      });

    return () => {
      alive = false;
    };
  }, [uid, username]);

  return (
    <>
      <BackHeader title={t("profile.islamicCard")} onBack={onBack} />
      <div
        className="rounded-2xl p-[1.5px] mb-4 anim-pulse-glow"
        style={{ background: `linear-gradient(135deg, ${memberColor}, #56FF76, ${memberColor})` }}
      >
        <div className="rounded-[18px] p-5 relative overflow-hidden" style={{ background: "linear-gradient(160deg, #0B1A12, #050806)" }}>
          <div className="text-center mb-4 font-[Amiri] text-lg" style={{ color: memberColor }} dir="rtl">
            بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
          </div>

          <div className="flex items-center gap-4 mb-4">
            <div className="rounded-full p-[2px]" style={{ background: `linear-gradient(135deg, ${memberColor}, #56FF76)` }}>
              <img
                src={user.avatarUrl}
                alt={user.name}
                onError={(e) => {
                  e.currentTarget.src = defaultAvatar;
                }}
                className="h-16 w-16 rounded-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-lg font-semibold text-white truncate">{user.name}</div>
              <div className="text-xs text-emerald-200/70 truncate">{user.username}</div>
              <div className="mt-1 flex items-center gap-1">
                <Crown className="h-3 w-3" style={{ color: memberColor }} />
                <span className="text-xs font-medium" style={{ color: memberColor }}>
                  {user.membership} Member
                </span>
              </div>
            </div>
            {qrUrl && (
              <img
                src={qrUrl}
                alt="QR Code"
                width={72}
                height={72}
                className="h-[72px] w-[72px] shrink-0 rounded-lg"
                style={{ border: `1px solid ${memberColor}40` }}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <CardField label="Member ID" value={user.memberId} color={memberColor} />
            <CardField label="Level" value={`${user.level} · ${user.rank}`} color="#56FF76" />
            <CardField label="IDPoints" value={balance.toLocaleString("id-ID")} color={memberColor} />
            <CardField label="Registered" value={formatDate(user.registeredAt)} color="#56FF76" />
          </div>

          <div
            className="rounded-lg px-3 py-2 text-[10px] font-mono text-emerald-100/60 flex items-center justify-between"
            style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" }}
          >
            <span>Wallet: {user.walletAddress}</span>
            <span className="gold-text">ID·SPACE FINANCE</span>
          </div>

          <div className="mt-3 flex justify-center gap-1">
            {Array.from({ length: Math.max(1, MEMBERSHIP_LEVELS.indexOf(user.membership) + 1) }).map((_, i) => (
              <Star key={i} className="h-3 w-3 fill-current" style={{ color: memberColor }} />
            ))}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={!qrUrl}
        onClick={() => setCardOpen(true)}
        className="relative z-10 w-full rounded-xl py-3 text-sm font-bold text-black transition active:scale-95 disabled:opacity-50"
        style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}
      >
        <QrCode className="inline h-4 w-4 mr-2" />Unduh PNG
      </button>
      {!uid && <p className="mt-2 text-xs text-emerald-100/70">Masuk untuk menyiapkan ID Card.</p>}
      <button type="button" className="mt-3 w-full rounded-xl gold-border py-3 gold-text" onClick={() => setScannerOpen(true)}>
        Scan QR / Pilih dari Galeri
      </button>
      <MemberCardDialog open={cardOpen} onOpenChange={setCardOpen} uid={uid} username={username} />
      <MemberScannerDialog open={scannerOpen} onOpenChange={setScannerOpen} />
    </>
  );
}

/* ---- Membership Section ---- */
function MembershipSection({ user, balance, ready, authenticated, onBack }: { user: UserProfileView; balance: number; ready: boolean; authenticated: boolean; onBack: () => void }) {
  const { t } = useSettings();
  const growth = reputationProgress(ready ? balance : 0);
  return (
    <>
      <BackHeader title={t("profile.membership")} onBack={onBack} />
      <div className="glass-card mb-4 space-y-3 p-5 text-center">
        <Crown className="mx-auto h-10 w-10 gold-text" />
        <div className="text-xl font-semibold text-white">{ready ? `${user.membership} Member` : "Progres belum tersedia"}</div>
        <div className="text-sm text-emerald-100/70">
          {ready ? `${growth.points.toLocaleString("id-ID")} poin reputasi · IDPoints terverifikasi` : "Memerlukan saldo IDPoints akun terverifikasi."}
        </div>
        <div className="flex justify-between text-xs gold-text">
          <span>Pertumbuhan reputasi</span>
          <span>{ready ? `${Math.floor(growth.percent)}%` : "—"}</span>
        </div>
        <div
          role="progressbar"
          aria-label="Pertumbuhan reputasi"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={ready ? Math.floor(growth.percent) : 0}
          aria-valuetext={ready ? `${Math.floor(growth.percent)}%` : "Belum tersedia"}
          className="h-2 overflow-hidden rounded-full bg-emerald-100/10"
        >
          <div className="h-full rounded-full" style={{ width: `${ready ? growth.percent : 0}%`, background: "linear-gradient(90deg,#56FF76,#FFD76A)" }} />
        </div>
        {ready && (
          <p className="text-xs text-emerald-100/70">
            {growth.evaluationPending
              ? "Ambang Legend tercapai · Menunggu evaluasi"
              : `Menuju ${growth.next?.name ?? "Legend"}: ${growth.next?.threshold.toLocaleString("id-ID") ?? "50.000"} poin`}
          </p>
        )}
        <p className="text-[10px] text-emerald-100/50">0 / 1.000 / 5.000 / 15.000 / 50.000 · Legend memerlukan evaluasi. Indikator tidak mengubah hak akun.</p>
      </div>
      <div className="glass-card p-4 mb-4">
        <SectionTitle icon={<Crown className="h-4 w-4" />} title="Membership Tiers" />
        <div className="space-y-2">
          {REPUTATION_TIERS.map((tier, i) => {
            const active = isReputationTierActive({ authenticated, ready, index: i, current: growth.current });
            return (
              <div key={tier.name} className="flex min-w-0 items-center gap-3 rounded-xl gold-border bg-black/20 p-3">
                {active ? <Check className="h-4 w-4 shrink-0 text-emerald-300" /> : <Lock className="h-4 w-4 shrink-0 text-emerald-100/40" />}
                <div className="min-w-0 flex-1">
                  <div className="text-sm gold-text">{tier.name}</div>
                  <div aria-label={`${i + 1} bintang`} className="gold-text">{"★".repeat(i + 1)}</div>
                </div>
                <span className="shrink-0 text-xs text-emerald-100/70">{active ? "Aktif" : "Terkunci"}</span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/* ---- Pi Wallet Section ---- */
function WalletSection({ user, balance, onBack }: { user: UserProfileView; balance: number; onBack: () => void }) {
  const { t } = useSettings();
  return (
    <>
      <BackHeader title={t("profile.piWallet")} onBack={onBack} />
      <div className="space-y-3">
        <div className="glass-card p-5">
          <SectionTitle icon={<Wallet className="h-4 w-4" />} title="Pi Balance" />
          <div className="text-3xl font-mono font-bold gold-shimmer">{user.piBalance} PI</div>
          <div className="mt-1 text-xs text-emerald-100/50">Connect Pi Wallet to sync live balance</div>
        </div>
        <div className="glass-card p-5">
          <SectionTitle icon={<Sparkles className="h-4 w-4" />} title="IDPoints" />
          <div className="text-3xl font-mono font-bold text-white">{balance.toLocaleString("id-ID")} IDP</div>
          <div className="mt-1 text-xs text-emerald-100/50">≈ Rp{Math.floor(balance / IDP_PER_IDR).toLocaleString("id-ID")}</div>
        </div>
        <PiWalletAddress />
      </div>
    </>
  );
}

/* ---- Security ---- */
function SecuritySection({ onBack }: { onBack: () => void }) {
  const { t } = useSettings();
  const tap = useTap();
  const options = [
    { label: "Change PIN", icon: <Lock className="h-4 w-4" /> },
    { label: "Two-Factor Authentication", icon: <Shield className="h-4 w-4" /> },
    { label: "Login Activity", icon: <User className="h-4 w-4" /> },
    { label: "Connected Devices", icon: <Sparkles className="h-4 w-4" /> },
    { label: "Privacy Mode", icon: <Lock className="h-4 w-4" /> },
  ];
  return (
    <>
      <BackHeader title={t("profile.security")} onBack={onBack} />
      <div className="glass-card p-4 space-y-2">
        {options.map((o) => (
          <button
            type="button"
            key={o.label}
            onClick={() => {
              tap();
              toast(t("toast.comingSoon"));
            }}
            className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white transition hover:-translate-y-0.5"
            style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" }}
          >
            <span className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: "rgba(11,26,18,.9)", border: "1px solid rgba(255,215,106,.25)" }}>
              <span style={{ color: "#56FF76" }}>{o.icon}</span>
            </span>
            <span className="flex-1 text-left">{o.label}</span>
            <span className="rounded bg-emerald-100/10 px-2 py-0.5 text-[10px] text-emerald-100/60">Soon</span>
            <ChevronRight className="h-4 w-4 opacity-50" style={{ color: "#FFD76A" }} />
          </button>
        ))}
      </div>
    </>
  );
}

/* ---- Help Center ---- */
function HelpSection({ onBack }: { onBack: () => void }) {
  const { t } = useSettings();
  const faqs = [
    {
      q: "What are IDPoints?",
      a: "IDPoints (IDP) are the in-app reward currency of ID·SPACE Finance. Check app_settings for live conversion rates; earn them via Check-In, Staking, Swaps, and events.",
    },
    {
      q: "How does Daily Check-In work?",
      a: "Claim your reward once every 24 hours across the 30-day check-in schedule. Missing a day resets your streak.",
    },
    {
      q: "Is my Pi wallet connected?",
      a: "Go to Wallet → Pi Balance to connect your Pi Network wallet. Pi payments are processed through the Pi Network SDK.",
    },
    {
      q: "How do I stake IDPoints?",
      a: "Go to the Staking page, enter an amount, and click Stake. Active reward terms follow your current app configuration. Claim or unstake anytime.",
    },
    {
      q: "How do I withdraw IDPoints?",
      a: "Go to Wallet → Withdraw. Enter the amount and your Pi wallet address. Withdrawals are reviewed within 24 hours.",
    },
    {
      q: "Is this app Halal?",
      a: "Yes. ID·SPACE Finance is built on Islamic finance principles — no interest (riba), no gambling (maysir). All features are designed to be Sharia-compliant.",
    },
  ];
  return (
    <>
      <BackHeader title={t("profile.help")} onBack={onBack} />
      <div className="space-y-2">
        {faqs.map((faq, i) => (
          <FAQItem key={i} q={faq.q} a={faq.a} />
        ))}
      </div>
    </>
  );
}

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const tap = useTap();
  return (
    <div className="glass-card overflow-hidden">
      <button
        type="button"
        onClick={() => {
          tap();
          setOpen((v) => !v);
        }}
        className="w-full flex items-center justify-between px-4 py-3 text-sm text-white text-left"
      >
        <span className="font-medium pr-3">{q}</span>
        <ChevronRight className="h-4 w-4 shrink-0 transition-transform" style={{ color: "#FFD76A", transform: open ? "rotate(90deg)" : "none" }} />
      </button>
      {open && <div className="px-4 pb-4 text-xs text-emerald-100/70 leading-relaxed border-t" style={{ borderColor: "rgba(255,215,106,.1)" }}>{a}</div>}
    </div>
  );
}

/* ---- About ---- */
function AboutSection({ onBack }: { onBack: () => void }) {
  const { t } = useSettings();
  const tap = useTap();
  return (
    <>
      <BackHeader title="About & Support" onBack={onBack} />
      <div className="glass-card p-5 text-center mb-4">
        <div className="font-display text-2xl gold-shimmer tracking-[.2em]">ID·SPACE</div>
        <div className="text-xs tracking-[.4em] gold-text mt-1">FINANCE</div>
        <div className="mt-2 text-xs text-emerald-100/60">Built for the Pi Network Ecosystem</div>
        <div className="mt-1 text-xs text-emerald-100/40">Version 2.0.3</div>
        <div className="mt-3 font-[Amiri] text-lg" style={{ color: "#FFD76A" }} dir="rtl">
          بِسْمِ ٱللَّٰهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
        </div>
        <div className="mt-3 text-xs text-emerald-100/50">Developed by Indonesia Digital Pioneer (IDPI)</div>
      </div>
      <div className="glass-card p-4 space-y-2">
        {[
          { label: t("profile.support"), sub: "support.idpi@gmail.com", href: "mailto:support.idpi@gmail.com", external: false, highlight: false },
          { label: "Telegram", sub: "IDPI V2 Community", href: "https://t.me/+mVnZftKdX1o0NzI1", external: true, highlight: true },
        ].map((item) => (
          <a
            key={item.label}
            href={item.href}
            target={item.external ? "_blank" : undefined}
            rel={item.external ? "noopener noreferrer" : undefined}
            onClick={() => tap()}
            className="w-full flex items-center justify-between rounded-xl px-3 py-3 text-sm text-white transition hover:-translate-y-0.5"
            style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" }}
          >
            <span>{item.label}</span>
            <span className={item.highlight ? "text-xs font-bold" : "text-xs text-emerald-100/50"} style={item.highlight ? { color: "#FFD76A" } : undefined}>
              {item.sub}
            </span>
          </a>
        ))}
      </div>
    </>
  );
}

/* ---- Helpers ---- */
function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const tap = useTap();
  return (
    <div className="mb-4 flex items-center gap-3">
      <button
        type="button"
        onClick={() => {
          tap();
          onBack();
        }}
        className="grid h-9 w-9 place-items-center rounded-full glass-card active:scale-90 transition"
        aria-label="Back"
      >
        <ChevronRight className="h-4 w-4 rotate-180" style={{ color: "#FFD76A" }} />
      </button>
      <h1 className="text-lg font-semibold gold-shimmer">{title}</h1>
    </div>
  );
}

function InfoRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg px-3 py-2" style={{ background: "rgba(5,8,6,.5)", border: "1px solid rgba(255,215,106,.1)" }}>
      <span className="text-xs text-emerald-100/60">{label}</span>
      <span className="text-xs font-medium" style={{ color: valueColor ?? "white" }}>{value}</span>
    </div>
  );
}

function MenuRow({
  icon,
  label,
  badge,
  to,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  badge?: string;
  to?: string;
  onClick?: () => void;
}) {
  const tap = useTap();
  const cls = "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-white transition hover:-translate-y-0.5 active:scale-[.98]";
  const style = { background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" };
  const inner = (
    <>
      <span className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: "rgba(11,26,18,.9)", border: "1px solid rgba(255,215,106,.25)" }}>
        <span style={{ color: "#56FF76" }}>{icon}</span>
      </span>
      <span className="flex-1 text-left">{label}</span>
      {badge && <span className="rounded bg-emerald-100/10 px-2 py-0.5 text-[10px] text-emerald-100/60">{badge}</span>}
      <ChevronRight className="h-4 w-4 opacity-50" style={{ color: "#FFD76A" }} />
    </>
  );
  return to ? (
    <Link to={to} onClick={tap} className={cls} style={style}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls} style={style}>
      {inner}
    </button>
  );
}

function CardField({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-lg px-2 py-1.5" style={{ background: "rgba(5,8,6,.5)", border: `1px solid ${color}20` }}>
      <div className="text-[9px] uppercase tracking-widest opacity-50">{label}</div>
      <div className="text-[11px] font-medium" style={{ color }}>{value}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  prefix,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  multiline?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] uppercase tracking-widest gold-text mb-1">{label}</label>
      <div className="flex items-center rounded-xl overflow-hidden" style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.25)" }}>
        {prefix && <span className="pl-3 text-sm text-emerald-100/50">{prefix}</span>}
        {multiline ? (
          <textarea value={value} onChange={(e) => onChange(e.target.value)} rows={2} className="w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none resize-none" />
        ) : (
          <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full bg-transparent px-3 py-2.5 text-sm text-white outline-none" />
        )}
      </div>
    </div>
  );
}
