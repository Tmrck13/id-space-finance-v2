import { useState } from "react";
import { LogIn, LogOut, ShieldCheck, Loader2, QrCode, ScanLine } from "lucide-react";
import { usePiAuth } from "@/lib/pi-auth";
import { useTap } from "@/lib/app-settings";
import { useDisplayAvatar } from "@/lib/use-display-avatar";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MemberCardDialog, MemberIdentityRow, MemberScannerDialog } from "./member-card";

/** Compact Pi identity widget used in the header. */
export function PiAuthWidget() {
  const { status, user, signIn, signOut, error } = usePiAuth();
  const displayAvatar = useDisplayAvatar();
  const [open, setOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const tap = useTap();

  const busy = status === "loading" || status === "authenticating";
  const authed = status === "authenticated" && !!user;

  if (!authed) {
    return (
      <button
        onClick={() => { tap(); void signIn(); }}
        disabled={busy}
        className="relative flex h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold text-black transition active:scale-95 hover:-translate-y-0.5 disabled:opacity-70 anim-pulse-glow"
        style={{
          background: "linear-gradient(90deg, #FFD76A, #56FF76, #FFD76A)",
          backgroundSize: "200% 100%",
          animation: "shimmer 5s linear infinite, pulseGlow 3.5s ease-in-out infinite",
        }}
        aria-label="Sign in with Pi"
        title={error ?? "Sign in with Pi"}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin"/> : <span className="text-sm font-bold">π</span>}
        <span className="hidden sm:inline">
          {busy ? "Connecting…" : "Sign in with Pi"}
        </span>
      </button>
    );
  }

  return (
    <>
      <button
        onClick={() => { tap(); setOpen(true); }}
        className="flex shrink-0 aspect-square items-center justify-center rounded-full p-[2px] transition hover:-translate-y-0.5 active:scale-95"
        style={{ background: "linear-gradient(135deg,#FFD76A,#56FF76)" }}
        aria-label="Account"
      >
        <img
          src={displayAvatar}
          alt={user!.username}
          className="h-9 w-9 shrink-0 aspect-square rounded-full object-cover"
        />
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[calc(100%_-_2rem)] max-w-sm max-h-[90dvh] min-w-0 overflow-y-auto rounded-2xl border-[rgba(255,215,106,.35)] bg-[#0B1A12] p-5 text-white">
          <div className="max-w-full min-w-0 overflow-hidden rounded-2xl">
            <DialogTitle className="pr-6 text-[11px] tracking-[.4em] gold-text uppercase">Pi Account</DialogTitle>
            <DialogDescription className="sr-only">Identitas akun Pi Network aktif.</DialogDescription>
            <div className="mt-4 flex items-center gap-4">
              <div className="shrink-0 aspect-square rounded-full p-[2px]" style={{ background: "linear-gradient(135deg,#FFD76A,#56FF76)" }}>
                <img
                  src={displayAvatar}
                  alt={user!.username}
                  className="h-16 w-16 shrink-0 aspect-square rounded-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-lg font-semibold text-white truncate">@{user!.username}</div>
                <div className="flex items-center gap-1 text-[11px]" style={{ color: "#56FF76" }}>
                  <ShieldCheck className="h-3.5 w-3.5"/> Verified via Pi Network
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              <MemberIdentityRow label="Username" value={`@${user!.username.replace(/^@/, "")}`} copy/>
              <MemberIdentityRow label="Pi UID" value={user!.uid} mono copy/>
              <MemberIdentityRow label="Status" value="Authenticated" accent="#56FF76"/>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => { tap(); setOpen(false); setMemberOpen(true); }} className="flex items-center justify-center gap-2 rounded-xl gold-border py-3 text-xs gold-text"><QrCode className="h-4 w-4 shrink-0"/>QR Anggota</button>
              <button onClick={() => { tap(); setOpen(false); setScannerOpen(true); }} className="flex items-center justify-center gap-2 rounded-xl gold-border py-3 text-xs gold-text"><ScanLine className="h-4 w-4 shrink-0"/>Scan QR</button>
            </div>
            <button
              onClick={() => { tap(); signOut(); setOpen(false); }}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg gold-border py-2.5 text-sm gold-text transition active:scale-[.98] hover:-translate-y-0.5"
            >
              <LogOut className="h-4 w-4"/> Logout
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <MemberCardDialog open={memberOpen} onOpenChange={setMemberOpen} uid={user!.uid} username={user!.username}/>
      <MemberScannerDialog open={scannerOpen} onOpenChange={setScannerOpen}/>
    </>
  );
}

/** Full sign-in card usable inside any page. */
export function PiSignInCard() {
  const { status, error, signIn } = usePiAuth();
  const busy = status === "loading" || status === "authenticating";
  const tap = useTap();
  return (
    <div className="glass-card p-5 text-center">
      <div className="text-[11px] tracking-[.4em] gold-text uppercase">Pi Network</div>
      <h3 className="mt-1 font-display text-xl gold-shimmer">Sign in to continue</h3>
      <p className="mx-auto mt-2 max-w-sm text-xs text-emerald-100/60">
        Authenticate with your Pi identity to unlock personalized rewards, secure sessions, and Pi Payments.
      </p>
      <button
        onClick={() => { tap(); void signIn(); }}
        disabled={busy}
        className="mx-auto mt-4 flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-black transition active:scale-95 disabled:opacity-70 anim-pulse-glow"
        style={{
          background: "linear-gradient(90deg, #FFD76A, #56FF76, #FFD76A)",
          backgroundSize: "200% 100%",
          animation: "shimmer 5s linear infinite, pulseGlow 3.5s ease-in-out infinite",
        }}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin"/> : <LogIn className="h-4 w-4"/>}
        {busy ? "Connecting…" : "Sign in with Pi"}
      </button>
      {error && <div className="mt-3 text-xs text-red-300">{error}</div>}
    </div>
  );
}
