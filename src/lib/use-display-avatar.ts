import { useEffect, useState } from "react";
import defaultAvatar from "@/assets/avatar.jpg";
import { useAccount } from "@/lib/account-store";
import { readGuestAvatar, resolveDisplayAvatar, subscribeGuestAvatar } from "@/lib/avatar-sync";

export function useDisplayAvatar(overrideAvatar?: string | null): string {
  const account = useAccount() as ReturnType<typeof useAccount> & { avatarUrl?: string | null };
  const [guestAvatar, setGuestAvatar] = useState<string | null>(() => readGuestAvatar());

  useEffect(() => {
    setGuestAvatar(readGuestAvatar());
    return subscribeGuestAvatar((next) => setGuestAvatar(next));
  }, []);

  const accountAvatar = account.avatar ?? account.avatarUrl ?? null;
  return resolveDisplayAvatar(accountAvatar, overrideAvatar, guestAvatar, defaultAvatar, account.signedIn);
}
