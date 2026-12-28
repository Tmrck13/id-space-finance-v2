import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Camera } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { copyMemberText, memberPayload, parseMemberPayload, memberPngBlob, deliverMemberPng, decodeMemberImage } from "@/lib/member-card";

export function MemberCopyButton({ value, label, showLabel = false }: { value: string; label: string; showLabel?: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return <button type="button" aria-label={label} className="flex shrink-0 items-center justify-center gap-2 rounded-lg p-2 gold-text focus-visible:ring-2 focus-visible:ring-current" onClick={async () => {
    if (!await copyMemberText(value)) { toast.error("Tidak dapat menyalin. Silakan salin teks secara manual."); return; }
    setCopied(true); toast.success("Tersalin");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  }}>{copied ? <Check className="h-4 w-4"/> : <Copy className="h-4 w-4"/>}{showLabel && <span className="text-sm">{copied ? "Tersalin" : label}</span>}<span className="sr-only" aria-live="polite">{copied ? "Tersalin" : ""}</span></button>;
}

export function MemberIdentityRow({ label, value, mono = false, copy = false, accent }: { label: string; value: string; mono?: boolean; copy?: boolean; accent?: string }) {
  return <div className="flex min-w-0 items-center gap-2 rounded-lg border border-[rgba(255,215,106,.12)] bg-[rgba(11,26,18,.6)] px-3 py-2 text-xs">
    <span className="shrink-0 whitespace-nowrap text-emerald-100/60">{label}</span>
    <span className={`min-w-0 flex-1 truncate text-right ${mono ? "font-mono" : ""}`} title={value} style={{ color: accent ?? "#fff" }}>{value}</span>
    {copy && <MemberCopyButton value={value} label={`Salin ${label}`}/>}
  </div>;
}

const modalClass = "mx-auto flex w-[calc(100%_-_2rem)] max-w-md min-w-0 max-h-[90dvh] flex-col overflow-x-hidden overflow-y-auto rounded-2xl border-[rgba(255,215,106,.35)] bg-[#0B1A12] p-5 text-white [&>*]:min-w-0 [&>*]:shrink-0";

export function MemberCardDialog({ open, onOpenChange, uid, username }: { open: boolean; onOpenChange: (open: boolean) => void; uid: string; username: string }) {
  const payload = memberPayload(uid, username);
  const [png, setPng] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPng(null); setBlob(null); setError(false);
    void import("qrcode").then(qr => qr.toDataURL(payload, { width: 768, margin: 4, errorCorrectionLevel: "M", color: { dark: "#050806", light: "#FFFFFF" } })).then(url => {
      if (!cancelled) setPng(url);
      return memberPngBlob(url).then(value => { if (!cancelled) setBlob(value); });
    }).catch(() => { if (!cancelled) setError(true); });
    return () => { cancelled = true; };
  }, [open, payload]);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className={modalClass}>
    <DialogTitle className="pr-6 gold-text">QR Kartu Anggota Internal</DialogTitle>
    <DialogDescription>Identitas internal ID•SPACE Finance v2.0.3. Bukan bukti autentikasi atau keanggotaan terverifikasi.</DialogDescription>
    <div className="text-center text-xs gold-text">PT INDO DIGITALPI</div>
    <div className="mx-auto flex aspect-square w-full max-w-[192px] sm:max-w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white text-black">
      {png ? <img src={png} width={240} height={240} alt="QR Anggota IDPI" className="h-full w-full"/> : <span role="status">{error ? "QR gagal dibuat" : "Menyiapkan QR…"}</span>}
    </div>
    <MemberIdentityRow label="Username" value={`@${username.replace(/^@/, "")}`} copy/>
    <MemberIdentityRow label="Pi UID" value={uid} mono copy/>
    <div className="min-w-0 break-all font-mono text-[10px] text-emerald-100/70">{payload}</div>
    <MemberCopyButton value={payload} label="Salin Payload" showLabel/>
    <button type="button" disabled={!blob} className="relative z-10 flex cursor-pointer items-center justify-center gap-2 rounded-xl gold-border py-3 gold-text disabled:opacity-50" onClick={async () => {
      if (!blob) return;
      const result = await deliverMemberPng(blob, payload);
      if (result === "copied") toast("Unduhan diblokir atau dibatalkan. Payload tersalin.");
      else if (result === "failed") toast.error("Unduhan gagal. Gunakan Salin Payload atau salin teks manual.");
      else if (result === "download") toast("Jika file tidak muncul, gunakan Salin Payload di bawah.");
    }}><Download className="h-4 w-4"/>Unduh PNG</button>
    <MemberCopyButton value={payload} label="Salin Payload jika Unduhan di Blokir" showLabel/>
  </DialogContent></Dialog>;
}

export function MemberScannerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stopCamera = useRef<() => void>(() => {});
  const [raw, setRaw] = useState("");
  const [message, setMessage] = useState("Tekan Aktifkan Kamera atau tempel payload QR di bawah.");
  const [result, setResult] = useState<ReturnType<typeof parseMemberPayload>>(null);
  const [camera, setCamera] = useState(false);
  const [starting, setStarting] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  useEffect(() => {
    if (open) { setRaw(""); setResult(null); setCamera(false); setStarting(false); setDecoding(false); setMessage("Tekan Aktifkan Kamera, pilih galeri, atau tempel payload QR di bawah."); }
    return () => { generation.current++; stopCamera.current(); };
  }, [open]);
  function validate(value: string) {
    const parsed = parseMemberPayload(value);
    setRaw(value); setResult(parsed);
    setMessage(parsed ? "Format QR anggota valid. Identitas belum diverifikasi oleh server." : "QR tidak valid. Gunakan payload IDPI-MEMBER|v2.0.3 yang lengkap.");
    if (parsed) { stopCamera.current(); setCamera(false); }
  }
  async function startCamera() {
    const current = ++generation.current;
    stopCamera.current(); setStarting(true); setResult(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera unavailable");
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      if (current !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      let frame = 0;
      stopCamera.current = () => { cancelAnimationFrame(frame); stream.getTracks().forEach(track => track.stop()); if (video.current) video.current.srcObject = null; };
      if (!video.current) { stopCamera.current(); return; }
      video.current.srcObject = stream; await video.current.play();
      const { default: jsQR } = await import("jsqr");
      if (current !== generation.current) return;
      setCamera(true); setMessage("Arahkan kamera ke QR anggota IDPI.");
      const canvas = document.createElement("canvas"); const ctx = canvas.getContext("2d", { willReadFrequently: true });
      let last = 0;
      function scan(time: number) {
        if (current !== generation.current) return;
        const v = video.current;
        if (v && ctx && v.readyState >= 2 && time - last > 250) {
          last = time; canvas.width = Math.min(v.videoWidth, 640); canvas.height = Math.round(v.videoHeight * canvas.width / v.videoWidth);
          if (canvas.width && canvas.height) {
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(image.data, image.width, image.height);
            if (code) { validate(code.data); if (parseMemberPayload(code.data)) return; }
          }
        }
        frame = requestAnimationFrame(scan);
      }
      frame = requestAnimationFrame(scan);
    } catch {
      if (current === generation.current) { stopCamera.current(); setCamera(false); setMessage("Kamera tidak tersedia atau izin ditolak. Tempel payload QR secara manual di bawah."); }
    } finally { if (current === generation.current) setStarting(false); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className={modalClass}>
    <DialogTitle className="pr-6 gold-text">Scan QR Anggota</DialogTitle>
    <DialogDescription>Pindai atau tempel QR anggota internal. Pemindaian tidak mengubah akun maupun saldo.</DialogDescription>
    <video ref={video} muted playsInline aria-label="Kamera QR" className={camera || starting ? "aspect-square w-full rounded-xl bg-black object-cover" : "hidden"}/>
    <button disabled={starting || camera} className="flex items-center justify-center gap-2 rounded-xl gold-border py-3 gold-text disabled:opacity-50" onClick={() => void startCamera()}><Camera className="h-4 w-4"/>{starting ? "Mengaktifkan Kamera…" : "Aktifkan Kamera"}</button>
    {camera && <button className="text-sm gold-text" onClick={() => { generation.current++; stopCamera.current(); setCamera(false); }}>Matikan Kamera</button>}
    <input ref={gallery} type="file" accept="image/*" aria-label="Gambar QR dari Galeri" className="sr-only" onChange={async e => {
      const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
      const current = ++generation.current; stopCamera.current(); setCamera(false); setStarting(false); setDecoding(true); setResult(null); setRaw("");
      try { const value = await decodeMemberImage(file); if (current === generation.current) validate(value); }
      catch (error) { if (current === generation.current) setMessage(error instanceof Error ? error.message : "Gambar buram atau tidak terbaca. Pilih gambar lebih tajam."); }
      finally { if (current === generation.current) setDecoding(false); }
    }}/>
    <button disabled={decoding} className="rounded-xl gold-border py-3 gold-text disabled:opacity-50" onClick={() => gallery.current?.click()}>{decoding ? "Membaca QR…" : "Pilih dari Galeri"}</button>
    <p role="status" className="text-xs text-emerald-100/80">{message}</p>
    <label htmlFor="member-payload" className="text-sm gold-text">Input manual / paste QR</label>
    <textarea id="member-payload" value={raw} onChange={e => { setRaw(e.target.value); setResult(null); }} rows={3} className="w-full min-w-0 rounded-xl border border-[rgba(255,215,106,.3)] bg-[#050806] p-3 text-xs" placeholder="IDPI-MEMBER|v2.0.3|uid=…|user=…|org=PT_INDO_DIGITALPI"/>
    <button className="rounded-xl gold-border py-3 gold-text" onClick={() => validate(raw)}>Validasi QR</button>
    {result && <div className="space-y-2"><MemberIdentityRow label="Username" value={`@${result.username.replace(/^@/, "")}`} copy/><MemberIdentityRow label="Pi UID" value={result.uid} mono copy/><MemberCopyButton value={raw} label="Salin Hasil Payload" showLabel/><button className="w-full rounded-xl gold-border py-3 gold-text" onClick={() => onOpenChange(false)}>Selesai</button></div>}
  </DialogContent></Dialog>;
}