const GUEST_AVATAR_KEY = "idspace_mainnet_guest_avatar_v1";
const AVATAR_UPDATED_EVENT = "idspace:avatar-updated";

export function readGuestAvatar(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(GUEST_AVATAR_KEY);
    return val && val.trim() ? val : null;
  } catch {
    return null;
  }
}

export function writeGuestAvatarAndNotify(dataUrl: string): boolean {
  if (typeof window === "undefined") return false;
  let saved = false;
  try {
    window.localStorage.setItem(GUEST_AVATAR_KEY, dataUrl);
    saved = true;
  } catch {
    saved = false;
  }
  window.dispatchEvent(
    new CustomEvent(AVATAR_UPDATED_EVENT, { detail: { avatarUrl: dataUrl, saved } }),
  );
  return saved;
}

export function clearGuestAvatarAndNotify(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_AVATAR_KEY);
  } catch {
    // Abaikan error storage
  }
  window.dispatchEvent(new CustomEvent(AVATAR_UPDATED_EVENT, { detail: { avatarUrl: null, saved: true } }));
}

export function subscribeGuestAvatar(callback: (avatarUrl: string | null) => void): () => void {
  if (typeof window === "undefined") return () => {};

  const onCustom = (ev: Event) => {
    const custom = ev as CustomEvent<{ avatarUrl?: string | null }>;
    if (custom.detail && "avatarUrl" in custom.detail) {
      callback(custom.detail.avatarUrl ?? null);
    } else {
      callback(readGuestAvatar());
    }
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === GUEST_AVATAR_KEY) {
      callback(ev.newValue && ev.newValue.trim() ? ev.newValue : null);
    }
  };

  window.addEventListener(AVATAR_UPDATED_EVENT, onCustom);
  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener(AVATAR_UPDATED_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

export function resolveDisplayAvatar(
  accountAvatar: string | null | undefined,
  overrideAvatar: string | null | undefined,
  guestAvatar: string | null | undefined,
  fallbackAvatar: string,
  signedIn: boolean,
): string {
  if (overrideAvatar && overrideAvatar.trim()) return overrideAvatar;
  if (signedIn && accountAvatar && accountAvatar.trim()) return accountAvatar;
  if (guestAvatar && guestAvatar.trim()) return guestAvatar;
  return fallbackAvatar;
}
