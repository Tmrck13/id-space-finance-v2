import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PlayCircle, ExternalLink, Copy, Check, Film, Ticket, Sparkles, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { AppShell, NeonCard, SectionTitle, GoldRing } from "@/components/idspace/shell";

const PI_DRAMA_URL = "https://shortdrama.tiktok.com/t/ZStYd366U/";
const MELOLO_URL = "https://www.melolo.org/x/ZaLxCm12G/";
const MELOLO_REFERRAL_CODE = "BA5503449";

export const Route = createFileRoute("/entertainment")({
  head: () => ({
    meta: [
      { title: "Entertainment — ID•SPACE FINANCE" },
      {
        name: "description",
        content: "Watch Pi Drama and Melolo — curated entertainment links for the Pi Network community.",
      },
      { property: "og:title", content: "Entertainment — ID•SPACE FINANCE" },
      {
        property: "og:description",
        content: "Watch Pi Drama and Melolo — curated entertainment links for the Pi Network community.",
      },
    ],
  }),
  component: EntertainmentPage,
});

function openExternal(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

async function writeClipboard(code: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(code);
      return true;
    }
    const ta = document.createElement("textarea");
    ta.value = code;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function PrimaryButton({
  children,
  onClick,
  icon,
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl py-3 text-sm font-semibold text-black transition hover:-translate-y-0.5 anim-pulse-glow"
      style={{
        background: "linear-gradient(90deg, #FFD76A, #56FF76, #FFD76A)",
        backgroundSize: "200% 100%",
        animation: "shimmer 5s linear infinite, pulseGlow 3.5s ease-in-out infinite",
      }}
    >
      {icon}
      {children}
      <ExternalLink className="h-4 w-4" />
    </button>
  );
}

function SecondaryButton({
  children,
  onClick,
  icon,
}: {
  children: React.ReactNode;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2 rounded-xl gold-border py-3 text-sm gold-text transition hover:-translate-y-0.5"
      style={{ background: "rgba(11,26,18,.7)" }}
    >
      {icon}
      {children}
    </button>
  );
}

function EntertainmentPage() {
  const [copiedCode, setCopiedCode] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopyMeloloCode() {
    const ok = await writeClipboard(MELOLO_REFERRAL_CODE);
    if (ok) {
      setCopiedCode(true);
      toast.success(`Referral code ${MELOLO_REFERRAL_CODE} copied successfully.`);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopiedCode(false);
      }, 2000);
    } else {
      toast.error("Failed to copy referral code.");
    }
  }

  return (
    <AppShell active="Play">
      <div className="glass-card p-4 lg:p-6">
        <SectionTitle icon={<PlayCircle className="h-4 w-4" />} title="ENTERTAINMENT" />
        <p className="text-sm text-emerald-100/70 max-w-2xl">
          Short-drama links curated for the Pi Network community. External rewards and episode access
          follow each third-party platform&apos;s own terms.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Pi Drama */}
        <NeonCard>
          <div className="relative overflow-hidden rounded-[18px] p-6">
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full anim-aurora"
              style={{
                background: "radial-gradient(circle, rgba(255,215,106,.3), transparent 70%)",
                filter: "blur(30px)",
              }}
            />
            <div className="relative flex items-center gap-4">
              <GoldRing size={72}>
                <Film className="h-8 w-8" style={{ color: "#FFD76A" }} />
              </GoldRing>
              <div>
                <div className="text-[11px] tracking-[.4em] gold-text uppercase">Drama · 01</div>
                <h3 className="mt-1 font-display text-2xl gold-shimmer leading-tight">Pi Drama</h3>
                <p className="mt-1 text-xs text-emerald-100/60">
                  Curated short-form drama for Pioneers. Locked episodes may require the host app.
                </p>
              </div>
            </div>
            <div className="mt-6">
              <PrimaryButton onClick={() => openExternal(PI_DRAMA_URL)} icon={<PlayCircle className="h-4 w-4" />}>
                Watch Now
              </PrimaryButton>
            </div>
          </div>
        </NeonCard>

        {/* Melolo (External Invite Partner) */}
        <NeonCard>
          <div className="relative overflow-hidden rounded-[18px] p-6">
            <div
              className="pointer-events-none absolute -left-16 -bottom-16 h-56 w-56 rounded-full anim-aurora"
              style={{
                background: "radial-gradient(circle, rgba(86,255,118,.3), transparent 70%)",
                filter: "blur(30px)",
                animationDelay: "-3s",
              }}
            />
            <div className="relative flex items-center gap-4">
              <GoldRing size={72}>
                <Ticket className="h-8 w-8" style={{ color: "#FFD76A" }} />
              </GoldRing>
              <div>
                <div className="text-[11px] tracking-[.4em] gold-text uppercase">Partner Invite · 02</div>
                <h3 className="mt-1 font-display text-2xl gold-shimmer leading-tight">Melolo</h3>
                <p className="mt-1 text-xs text-emerald-100/60">
                  Join Melolo and earn up to IDR 30,000 (subject to Melolo terms, region &amp; eligibility).
                </p>
              </div>
            </div>

            <div
              className="relative mt-5 rounded-xl p-4"
              style={{ background: "rgba(5,8,6,.65)", border: "1px solid rgba(255,215,106,.3)" }}
            >
              <div className="text-[10px] uppercase tracking-[.35em] gold-text flex items-center gap-1">
                <Sparkles className="h-3 w-3" /> Invite Code
              </div>
              <div className="mt-1 flex items-center justify-between gap-3">
                <div className="font-mono text-2xl font-bold gold-shimmer tracking-widest">
                  {MELOLO_REFERRAL_CODE}
                </div>
                <button
                  type="button"
                  onClick={handleCopyMeloloCode}
                  aria-label="Copy Melolo referral code"
                  title={copiedCode ? "Copied" : "Copy referral code"}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg gold-border gold-text transition hover:scale-105"
                  style={{ background: "rgba(11,26,18,.85)" }}
                >
                  {copiedCode ? (
                    <Check className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SecondaryButton
                onClick={handleCopyMeloloCode}
                icon={copiedCode ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              >
                {copiedCode ? "Copied!" : "Copy Invite Code"}
              </SecondaryButton>
              <PrimaryButton onClick={() => openExternal(MELOLO_URL)} icon={<PlayCircle className="h-4 w-4" />}>
                Open Melolo
              </PrimaryButton>
            </div>
          </div>
        </NeonCard>
      </div>

      <div className="glass-card p-4 text-xs text-emerald-100/65 flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-300" />
        <p>
          <strong className="text-amber-200">IDPoints Policy:</strong> IDPoints is a digital reward and
          loyalty point system within the IDPI ecosystem — not cryptocurrency, securities, investment
          instruments, or legal tender, with no guaranteed monetary or external market value.
        </p>
      </div>
    </AppShell>
  );
}
