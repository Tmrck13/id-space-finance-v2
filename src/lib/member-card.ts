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

export async function memberPngBlob(png: string): Promise<Blob> {
  const image = new Image(); image.src = png; await image.decode();
  const canvas = document.createElement("canvas"); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("PNG unavailable");
  ctx.drawImage(image, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG unavailable")), "image/png"));
}

/** Use a precomputed blob so the delivery action retains browser user activation. */
export async function deliverMemberPng(blob: Blob, payload: string): Promise<"download" | "shared" | "copied" | "failed"> {
  try {
    const file = new File([blob], "IDPI-member-v2.0.3.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: "ID Card IDPI" });
      return "shared";
    }
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a"); a.href = url; a.download = file.name;
      document.body.appendChild(a);
      try { a.click(); } finally { a.remove(); }
    } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000); }
    return "download";
  } catch { return await copyMemberText(payload) ? "copied" : "failed"; }
}

/** Local gallery decode only; image content never leaves the browser. */
export async function decodeMemberImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/") || file.size > 20 * 1024 * 1024) throw new Error("Pilih gambar di bawah 20 MB.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url; await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Gambar tidak dapat dibaca.");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const { default: jsQR } = await import("jsqr");
    const code = jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: "attemptBoth" });
    if (!code) throw new Error("QR tidak terbaca. Pilih gambar lebih tajam dengan seluruh QR terlihat.");
    return code.data;
  } finally { URL.revokeObjectURL(url); }
}