export function memberPayload(uid: string, username: string): string {
  return `IDPI-MEMBER|v2.0.3|uid=${encodeURIComponent(uid)}|user=${encodeURIComponent(username)}|org=PT_INDO_DIGITALPI`;
}

export function parseMemberPayload(raw: string): { uid: string; username: string } | null {
  const parts = raw.trim().split("|");
  if (parts.length !== 5 || parts[0] !== "IDPI-MEMBER" || parts[1] !== "v2.0.3" || parts[4] !== "org=PT_INDO_DIGITALPI") return null;
  if (!parts[2]?.startsWith("uid=") || !parts[3]?.startsWith("user=")) return null;
  try {
    const uid = decodeURIComponent(parts[2].slice(4));
    const username = decodeURIComponent(parts[3].slice(5));
    return uid.trim() && username.trim() ? { uid, username } : null;
  } catch { return null; }
}

/** Called only from an explicit copy action; WebViews may block Clipboard API. */
export async function copyMemberText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const active = document.activeElement;
    const input = document.createElement("textarea");
    input.value = value;
    input.readOnly = true;
    input.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
    // Keep fallback inside the active dialog's focus scope.
    (active?.closest('[role="dialog"]') ?? document.body).appendChild(input);
    try {
      input.focus(); input.select(); input.setSelectionRange(0, value.length);
      return document.execCommand("copy");
    } catch { return false; }
    finally { input.remove(); if (active instanceof HTMLElement) active.focus(); }
  }
}