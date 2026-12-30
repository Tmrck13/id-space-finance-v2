import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Coins,
  Pickaxe,
  LineChart as LineChartIcon,
  Gift,
  BarChart3,
  RefreshCw,
  ChevronRight,
  CheckCircle2,
  Users,
  Newspaper,
  Send,
  CreditCard,
  ShoppingCart,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
  Crown,
  Trophy,
  Sparkles,
  PlayCircle,
} from "lucide-react";
import heroMosque from "@/assets/hero-mosque.jpg";
import { AppShell, GoldRing, HexIcon, SectionTitle } from "@/components/idspace/shell";
import { PiConverter } from "@/components/idspace/pi-converter";
import { AnnouncementRail } from "@/components/idspace/announcements";
import { toast } from "sonner";
import { useSettings, useTap, type Lang } from "@/lib/app-settings";
import { useMarket } from "@/lib/market-store";
import { useIdpointsBalance } from "@/lib/idpoints-store";
import { msUntil, useServerCheckin } from "@/lib/checkin-store";
import { useAccount } from "@/lib/account-store";

export const Route = createFileRoute("/")({
  component: Index,
});

/* ---------- Small helpers ---------- */
function Sparkline({ up = true, seed = 1 }: { up?: boolean; seed?: number }) {
  const pts = useMemo(() => {
    const n = 40;
    const arr: number[] = [];
    let v = 20 + seed;
    let s = seed * 9301 + 49297;
    const rnd = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    for (let i = 0; i < n; i++) {
      v += (Math.sin(i * (0.5 + seed * 0.1)) + (rnd() - 0.5)) * 2 + (up ? 0.35 : -0.35);
      arr.push(v);
    }
    return arr;
  }, [up, seed]);
  const min = Math.min(...pts),
    max = Math.max(...pts);
  const w = 260,
    h = 60;
  const path = pts
    .map((p, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = h - ((p - min) / (max - min || 1)) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const color = up ? "#56FF76" : "#FF7676";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full max-w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={`g-${seed}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.5" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${path} L${w},${h} L0,${h} Z`} fill={`url(#g-${seed})`} />
      <path d={path} fill="none" stroke={color} strokeWidth="1.6" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
    </svg>
  );
}

/* ---------- Hero ---------- */
function Hero() {
  return (
    <section className="glass-card relative min-w-0 max-w-full overflow-hidden min-h-[180px] lg:min-h-[220px]">
      <img src={heroMosque} alt="mosque" className="absolute inset-0 h-full w-full object-cover opacity-70" />
      <div
        className="absolute inset-0"
        style={{ background: "linear-gradient(90deg, rgba(5,8,6,.85), rgba(5,8,6,.2) 60%, rgba(5,8,6,.6))" }}
      />
      <div className="relative p-5 sm:p-6 lg:p-8">
        <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl leading-tight gold-shimmer max-w-lg">
          The First Islamic Web3
          <br />
          Finance Super App
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {["Halal", "Secure", "Decentralized", "For Ummah"].map((t, i) => (
            <span key={t} className="flex items-center gap-1.5" style={{ color: "#56FF76" }}>
              {i > 0 && <span className="opacity-40">•</span>}
              {t}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Panels ---------- */
function LivePiMarket() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  const date = now ? now.toDateString().split(" ").slice(1).join(" ") : "";
  const { fmt } = useSettings();
  const m = useMarket();
  const piUsd = m.piUsd;
  const usdIdr = m.usdIdr;
  const piIdr = piUsd * usdIdr;
  const changeStr = `${m.change24h >= 0 ? "+" : ""}${m.change24h.toFixed(2)}%`;
  const changeColor = m.change24h >= 0 ? "#56FF76" : "#FF7676";
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4 lg:p-5">
      <SectionTitle
        icon={
          <span className="inline-block h-2.5 w-2.5 rounded-full anim-pulse-glow" style={{ background: "#56FF76" }} />
        }
        title="LIVE PI MARKET"
        right={
          <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-[11px] text-emerald-100/60">
            <span className="flex items-center gap-1 whitespace-nowrap">
              <Sparkles className="h-3 w-3" style={{ color: "#FFD76A" }} />
              Source: OKX
            </span>
            <span className="whitespace-nowrap">{m.online ? "Live · 60s" : "Offline (cached)"}</span>
          </div>
        }
      />
      <div className="grid min-w-0 gap-3 md:grid-cols-3">
        <div className="glass-card min-w-0 p-4">
          <div className="text-[11px] tracking-widest text-emerald-200/70">PI PRICE</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="truncate text-2xl font-semibold emerald-text">{piUsd > 0 ? fmt(piUsd) : "--"}</span>
            <span className="shrink-0 text-xs" style={{ color: changeColor }}>
              {changeStr} {m.change24h >= 0 ? "↑" : "↓"}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-emerald-100/50">24H High</div>
              <div className="truncate text-white">{fmt(m.high24h || piUsd)}</div>
            </div>
            <div className="min-w-0">
              <div className="text-emerald-100/50">24H Low</div>
              <div className="truncate text-white">{fmt(m.low24h || piUsd)}</div>
            </div>
          </div>
          <Sparkline up seed={1} />
        </div>
        <div className="glass-card min-w-0 p-4">
          <div className="text-[11px] tracking-widest text-emerald-200/70">PI PRICE (IDR)</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="truncate text-xl sm:text-2xl font-semibold emerald-text">
              Rp{piIdr.toLocaleString("en-US", { maximumFractionDigits: 2 })}
            </span>
            <span className="shrink-0 text-xs" style={{ color: changeColor }}>
              {changeStr} {m.change24h >= 0 ? "↑" : "↓"}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-emerald-100/50">24H Volume</div>
              <div className="truncate text-white">
                {m.vol24h.toLocaleString("en-US", { maximumFractionDigits: 0 })} PI
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-emerald-100/50">Market Status</div>
              <div className="truncate text-white">{m.online ? "Live" : "Offline"}</div>
            </div>
          </div>
          <Sparkline up seed={2} />
        </div>
        <div className="glass-card min-w-0 p-4">
          <div className="text-[11px] tracking-widest text-emerald-200/70">EXCHANGE RATE</div>
          <div className="mt-1 truncate text-lg sm:text-xl font-semibold gold-text">
            1 USD = Rp{usdIdr.toLocaleString("en-US", { maximumFractionDigits: 2 })}
          </div>
          <div className="text-xs" style={{ color: "#56FF76" }}>
            Live
          </div>
          <div className="mt-4 text-xs text-emerald-100/50">Last Updated</div>
          <div className="mt-1 flex items-center justify-between gap-2 text-white">
            <span className="inline-flex items-center gap-1 text-sm whitespace-nowrap">
              <RefreshCw className="h-3.5 w-3.5" style={{ color: "#56FF76" }} />
              {m.updatedAt}
            </span>
            <span className="truncate text-sm">{date}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function QuickStats() {
  const { fmt } = useSettings();
  const m = useMarket();
  const items = [
    {
      icon: <BarChart3 className="h-5 w-5" />,
      label: "Pi Price",
      value: m.piUsd > 0 ? fmt(m.piUsd) : "--",
      color: "#56FF76",
    },
    {
      icon: m.change24h >= 0 ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />,
      label: "Change 24H",
      value: `${m.change24h >= 0 ? "+" : ""}${m.change24h.toFixed(2)}%`,
      color: m.change24h >= 0 ? "#56FF76" : "#FF7676",
    },
    { icon: <BarChart3 className="h-5 w-5" />, label: "24H High", value: fmt(m.high24h || 0), color: "#FFD76A" },
    { icon: <TrendingDown className="h-5 w-5" />, label: "24H Low", value: fmt(m.low24h || 0), color: "#FF9F76" },
    {
      icon: <Coins className="h-5 w-5" />,
      label: "24H Volume",
      value: `${(m.vol24h / 1_000_000).toFixed(2)}M PI`,
      color: "#FFD76A",
    },
    {
      icon: <Crown className="h-5 w-5" />,
      label: "USD/IDR",
      value: `Rp${m.usdIdr.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
      color: "#FFD76A",
    },
  ];
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
        {items.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col items-center text-center">
            <GoldRing size={48}>
              <span style={{ color: s.color }}>{s.icon}</span>
            </GoldRing>
            <div className="mt-2 w-full truncate text-[10px] uppercase tracking-wider text-emerald-100/60">
              {s.label}
            </div>
            <div className="w-full truncate text-xs sm:text-sm font-semibold text-white">{s.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeatureGrid() {
  const tap = useTap();
  const items = [
    { icon: <Wallet className="h-6 w-6" />, label: "Wallet", to: "/wallet" },
    { icon: <Pickaxe className="h-6 w-6" />, label: "Staking", to: "/staking" },
    { icon: <LineChartIcon className="h-6 w-6" />, label: "Swap", to: "/swap" },
    { icon: <ShoppingCart className="h-6 w-6" />, label: "Marketplace", to: "/marketplace" },
    { icon: <PlayCircle className="h-6 w-6" />, label: "Entertainment", to: "/entertainment" },
    { icon: <Gift className="h-6 w-6" />, label: "Check-In", to: "/checkin" },
    { icon: <Users className="h-6 w-6" />, label: "Community", to: "/community" },
    { icon: <Crown className="h-6 w-6" />, label: "Premium", to: "/premium" },
  ];
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <div className="grid grid-cols-4 gap-3 sm:gap-4 md:grid-cols-8">
        {items.map((f) => {
          const inner = (
            <>
              <HexIcon>{f.icon}</HexIcon>
              <div className="w-full truncate text-center text-[11px] gold-text">{f.label}</div>
            </>
          );
          const cls = "flex min-w-0 flex-col items-center gap-2 transition active:scale-95";
          return f.to ? (
            <Link key={f.label} to={f.to} onClick={tap} className={cls}>
              {inner}
            </Link>
          ) : (
            <button
              key={f.label}
              onClick={() => {
                tap();
                toast("Coming soon");
              }}
              className={cls}
            >
              {inner}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Portfolio() {
  const { fmt } = useSettings();
  const tap = useTap();
  const { balance: localBalance } = useIdpointsBalance();
  const account = useAccount();
  const balance = account.signedIn ? account.idpointsBalance : localBalance;
  const m = useMarket();
  const idpUsd = m.usdIdr > 0 ? balance / 9 / m.usdIdr : 0;
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <SectionTitle icon={<LineChartIcon className="h-4 w-4" />} title="PORTFOLIO OVERVIEW" />
      <div className="text-[11px] uppercase tracking-widest text-emerald-100/60">Total Value</div>
      <div className="truncate text-3xl font-semibold emerald-text">{fmt(idpUsd)}</div>
      <div className="text-xs" style={{ color: "#56FF76" }}>
        Live balance <span className="text-emerald-100/50">(IDPoints)</span>
      </div>
      <Sparkline up seed={5} />
      <div className="mt-3 space-y-2 text-xs sm:text-sm">
        {[
          [
            "π",
            "PI Balance",
            account.signedIn && !account.error && !account.loading
              ? `${account.piBalance.toFixed(8)} PI`
              : "Unavailable",
            "",
          ],
          ["◈", "IDPoints", `${balance.toLocaleString()} PTS`, fmt(idpUsd)],
          ["Σ", "Total Assets", "", fmt(idpUsd)],
        ].map((r) => (
          <div
            key={r[1]}
            className="flex min-w-0 items-center justify-between gap-2 border-t pt-2"
            style={{ borderColor: "rgba(255,215,106,.1)" }}
          >
            <div className="flex min-w-0 items-center gap-2 text-white">
              <span
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full gold-border text-xs"
                style={{ color: "#FFD76A" }}
              >
                {r[0]}
              </span>
              <span className="truncate">{r[1]}</span>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-right">
              <span className="max-w-[96px] truncate text-emerald-100/70">{r[2]}</span>
              <span className="w-16 sm:w-20 truncate text-white font-medium">{r[3]}</span>
            </div>
          </div>
        ))}
      </div>
      <Link
        to="/wallet"
        onClick={tap}
        className="mt-3 block w-full rounded-lg gold-border py-2 text-sm gold-text text-center transition active:scale-[.98]"
      >
        Open Wallet
      </Link>
    </div>
  );
}

function DailyCheckin() {
  const tap = useTap();
  const { signedIn, status } = useServerCheckin();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const canClaim = signedIn && status.canClaim;
  const countdown = (() => {
    if (!signedIn) return "Sign in";
    if (canClaim) return "Ready";
    const s = Math.floor(msUntil(status.nextClaimAt, status.serverNow) / 1000);
    void tick;
    const h = String(Math.floor(s / 3600)).padStart(2, "0");
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const sec = String(s % 60).padStart(2, "0");
    return `${h}:${m}:${sec}`;
  })();
  return (
    <div className="glass-card flex min-w-0 max-w-full flex-col overflow-hidden p-4">
      <SectionTitle icon={<Trophy className="h-4 w-4" />} title="DAILY CHECK-IN" />
      <div className="flex justify-between gap-2 text-xs text-emerald-100/60">
        <div className="min-w-0">
          <div>Streak</div>
          <div className="mt-1 truncate text-white text-base font-semibold">
            {status.streak}/{status.cycleDays || 7} Days
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div>Next Reward</div>
          <div className="mt-1 truncate gold-text text-base font-semibold">{countdown}</div>
        </div>
      </div>
      <div className="relative my-4 grid place-items-center">
        <div
          className="absolute h-36 w-36 rounded-full anim-pulse-glow"
          style={{ background: "radial-gradient(circle, rgba(255,215,106,.35), transparent 70%)" }}
        />
        <div
          className="relative grid h-28 w-28 place-items-center rounded-2xl anim-float"
          style={{
            background: "linear-gradient(180deg, #6b4a10, #2a1a05)",
            border: "1.5px solid #FFD76A",
            boxShadow: "0 0 30px rgba(255,215,106,.5), inset 0 0 20px rgba(255,215,106,.3)",
          }}
        >
          <div className="text-4xl">🪙</div>
        </div>
        <div className="mt-3 text-xs text-emerald-100/60">Day {status.nextDay} Reward</div>
        <div className="gold-shimmer text-center text-lg font-semibold">Up to 3,600 IDPoints</div>
      </div>
      <Link
        to="/checkin"
        onClick={tap}
        className="mt-auto rounded-lg gold-border py-2 text-sm gold-text text-center transition active:scale-[.98]"
      >
        {canClaim ? "Claim Now" : "Open Check-In"}
      </Link>
    </div>
  );
}

function QuickActions() {
  const tap = useTap();
  const items = [
    { icon: <Send className="h-4 w-4" />, title: "Send / Receive", sub: "Transfer your assets" },
    { icon: <CreditCard className="h-4 w-4" />, title: "Pi Payments", sub: "Pay with Pi" },
    { icon: <Coins className="h-4 w-4" />, title: "Buy IDPoints", sub: "Top up your IDPoints" },
    { icon: <ArrowLeftRight className="h-4 w-4" />, title: "Convert", sub: "PI → USD ⇌ IDR" },
  ];
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <SectionTitle icon={<Sparkles className="h-4 w-4" />} title="QUICK ACTIONS" />
      <div className="flex flex-col gap-2">
        {items.map((a) => (
          <button
            key={a.title}
            type="button"
            onClick={() => {
              tap();
              toast(`${a.title} · coming soon`);
            }}
            className="flex w-full min-w-0 items-center gap-2.5 rounded-xl p-3 text-left transition active:scale-[.98]"
            style={{ border: "1px solid rgba(255,215,106,.15)", background: "rgba(11,26,18,.6)" }}
          >
            <GoldRing size={38}>
              <span style={{ color: "#FFD76A" }}>{a.icon}</span>
            </GoldRing>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="min-w-0 truncate text-xs sm:text-sm text-white">{a.title}</span>
                <span className="shrink-0 whitespace-nowrap rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                  Coming Soon
                </span>
              </div>
              <div className="truncate text-[11px] text-emerald-100/60">{a.sub}</div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "#FFD76A" }} />
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            tap();
            toast("All actions coming soon");
          }}
          className="mt-1 rounded-lg gold-border py-2 text-sm gold-text transition active:scale-[.98]"
        >
          All Actions
        </button>
      </div>
    </div>
  );
}

function IslamicStatus() {
  const items = ["Shariah Compliant", "Riba Free", "Halal Earnings", "Ethical Investment"];
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <SectionTitle icon={<CheckCircle2 className="h-4 w-4" />} title="ISLAMIC FINANCE STATUS" />
      <div className="space-y-2">
        {items.map((i) => (
          <div key={i} className="flex min-w-0 items-center justify-between gap-2 text-sm text-white">
            <span className="flex min-w-0 items-center gap-2 truncate">
              <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "#56FF76" }} />
              <span className="truncate">{i}</span>
            </span>
            <span className="shrink-0 gold-text">100%</span>
          </div>
        ))}
      </div>
      <div
        className="mt-3 flex items-center gap-2 rounded-lg p-2 text-xs"
        style={{ background: "rgba(86,255,118,.08)", border: "1px solid rgba(86,255,118,.2)" }}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: "#56FF76" }} />
        <span className="min-w-0 text-white">This platform is 100% Shariah Compliant</span>
      </div>
    </div>
  );
}

function GlobalCommunity() {
  const tap = useTap();
  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4">
      <SectionTitle icon={<Users className="h-4 w-4" />} title="GLOBAL COMMUNITY" />
      <div className="flex justify-between gap-2 text-sm">
        <div className="min-w-0">
          <div className="text-[11px] text-emerald-100/60">Active Pioneers</div>
          <div className="truncate emerald-text text-lg font-semibold">2,345,678</div>
        </div>
        <div className="min-w-0 text-right">
          <div className="text-[11px] text-emerald-100/60">Countries</div>
          <div className="truncate gold-text text-lg font-semibold">178</div>
        </div>
      </div>
      <div
        className="my-3 grid h-28 w-full place-items-center overflow-hidden rounded-lg"
        style={{ background: "radial-gradient(circle at 50% 50%, rgba(86,255,118,.15), transparent 70%)" }}
      >
        <svg viewBox="0 0 200 90" className="h-full w-full max-w-full opacity-80" preserveAspectRatio="none">
          {Array.from({ length: 180 }).map((_, i) => {
            const x = (i % 30) * 7 + 5,
              y = Math.floor(i / 30) * 15 + 5;
            const r = ((i * 2654435761) >>> 0) % 100 > 55 ? 0.9 : 0;
            return r ? <circle key={i} cx={x} cy={y} r={r} fill="#56FF76" /> : null;
          })}
        </svg>
      </div>
      <Link
        to="/community"
        onClick={tap}
        className="block w-full rounded-lg gold-border py-2 text-sm gold-text text-center transition active:scale-[.98]"
      >
        Join Community
      </Link>
    </div>
  );
}

interface NewsLocale {
  title: string;
  tag: string;
  summary: string;
  body: string;
}

interface NewsArticle {
  id: string;
  date: string;
  locales: Record<Lang, NewsLocale>;
}

const NEWS_UI: Record<Lang, { readMore: string; close: string; viewAll: string; showLess: string }> = {
  id: { readMore: "Baca selengkapnya", close: "Tutup", viewAll: "View All News", showLess: "Tampilkan Lebih Sedikit" },
  en: { readMore: "Read more", close: "Close", viewAll: "View All News", showLess: "Show Less" },
  ar: { readMore: "اقرأ المزيد", close: "إغلاق", viewAll: "عرض كل الأخبار", showLess: "عرض أقل" },
  ja: { readMore: "続きを読む", close: "閉じる", viewAll: "すべてのニュースを見る", showLess: "表示を減らす" },
  ko: { readMore: "자세히 보기", close: "닫기", viewAll: "전체 뉴스 보기", showLess: "간략히 보기" },
  zh: { readMore: "阅读全文", close: "关闭", viewAll: "查看全部新闻", showLess: "收起" },
  zhtw: { readMore: "閱讀全文", close: "關閉", viewAll: "查看全部新聞", showLess: "收合" },
  fr: { readMore: "Lire la suite", close: "Fermer", viewAll: "Voir toutes les actus", showLess: "Réduire" },
  de: { readMore: "Mehr lesen", close: "Schließen", viewAll: "Alle News anzeigen", showLess: "Weniger anzeigen" },
  es: { readMore: "Leer más", close: "Cerrar", viewAll: "Ver todas las noticias", showLess: "Mostrar menos" },
  ru: { readMore: "Читать далее", close: "Закрыть", viewAll: "Все новости", showLess: "Свернуть" },
  pt: { readMore: "Ler mais", close: "Fechar", viewAll: "Ver todas as notícias", showLess: "Mostrar menos" },
};

const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: "v203-mainnet-sync",
    date: "Dec 28, 2026",
    locales: {
      id: {
        title: "ID•SPACE Finance v2.0.3: Sinkronisasi Mainnet & Isolasi Notifikasi",
        tag: "v2.0.3",
        summary: "Konfigurasi pi_network ke mainnet, pemisahan notifikasi, dan penyempurnaan modul.",
        body: "[Ilustrasi Komunitas] Pembaruan arsitektur ID•SPACE Finance v2.0.3 menyelaraskan settings.pi_network ke mainnet serta mengisolasi notifikasi pribadi melalui public.user_notifications (RLS + trigger ledger_create_user_notification). IDPoints tetap sebagai poin loyalitas internal (bukan kripto, sekuritas, investasi, atau legal tender), dan Top-Up Pi Mainnet live ditahan menunggu server-side Pi-to-Auth bridge.",
      },
      en: {
        title: "ID•SPACE Finance v2.0.3: Mainnet Sync & Notification Isolation",
        tag: "v2.0.3",
        summary: "pi_network set to mainnet, notification isolation, and module refinements.",
        body: "[Community Illustration] ID•SPACE Finance v2.0.3 aligns settings.pi_network to mainnet and isolates personal notifications via public.user_notifications. IDPoints remain internal loyalty points, and live Pi Mainnet Top-Up remains paused pending the server-side Pi-to-Auth bridge.",
      },
      ar: {
        title: "ID•SPACE Finance v2.0.3: مزامنة الشبكة الرئيسية وعزل الإشعارات",
        tag: "v2.0.3",
        summary: "ضبط pi_network على mainnet وعزل الإشعارات الشخصية.",
        body: "[توضيح مجتمعي] يحدّث إصدار v2.0.3 إعدادات pi_network إلى mainnet ويعزل الإشعارات عبر public.user_notifications. تظل IDPoints نقاط ولاء داخلية والشحن المباشر متوقف مؤقتاً.",
      },
      ja: {
        title: "ID•SPACE Finance v2.0.3：メインネット同期と通知分離",
        tag: "v2.0.3",
        summary: "pi_networkをmainnetに設定し、個人通知を分離。",
        body: "[コミュニティ例] v2.0.3ではsettings.pi_networkをmainnetに合わせ、public.user_notificationsで通知を分離します。IDPointsは内部ロイヤリティポイントです。",
      },
      ko: {
        title: "ID•SPACE Finance v2.0.3: 메인넷 동기화 및 알림 분리",
        tag: "v2.0.3",
        summary: "pi_network 메인넷 설정 및 개인 알림 분리.",
        body: "[커뮤니티 예시] v2.0.3은 settings.pi_network를 mainnet으로 맞추고 public.user_notifications로 알림을 분리합니다. IDPoints는 내부 로열티 포인트입니다.",
      },
      zh: {
        title: "ID•SPACE Finance v2.0.3：主网同步与通知隔离",
        tag: "v2.0.3",
        summary: "配置 pi_network 为 mainnet 并隔离个人通知。",
        body: "[社区示例] v2.0.3 将 settings.pi_network 设为 mainnet，并通过 public.user_notifications 隔离通知。IDPoints 为内部忠诚度积分。",
      },
      zhtw: {
        title: "ID•SPACE Finance v2.0.3：主網同步與通知隔離",
        tag: "v2.0.3",
        summary: "設定 pi_network 為 mainnet 並隔離個人通知。",
        body: "[社群範例] v2.0.3 將 settings.pi_network 設為 mainnet，並透過 public.user_notifications 隔離通知。IDPoints 為內部忠誠度積分。",
      },
      fr: {
        title: "ID•SPACE Finance v2.0.3 : Synchro Mainnet & Notifications",
        tag: "v2.0.3",
        summary: "pi_network sur mainnet et isolation des notifications.",
        body: "[Illustration communautaire] La v2.0.3 aligne settings.pi_network sur mainnet et isole les notifications via public.user_notifications. Les IDPoints restent des points de fidélité internes.",
      },
      de: {
        title: "ID•SPACE Finance v2.0.3: Mainnet-Sync & Benachrichtigungen",
        tag: "v2.0.3",
        summary: "pi_network auf mainnet und Trennung der Benachrichtigungen.",
        body: "[Community-Illustration] v2.0.3 setzt settings.pi_network auf mainnet und trennt Benachrichtigungen über public.user_notifications. IDPoints bleiben interne Treuepunkte.",
      },
      es: {
        title: "ID•SPACE Finance v2.0.3: Sincronización Mainnet y Avisos",
        tag: "v2.0.3",
        summary: "pi_network en mainnet y aislamiento de notificaciones.",
        body: "[Ilustración comunitaria] v2.0.3 alinea settings.pi_network con mainnet y aísla las notificaciones en public.user_notifications. IDPoints son puntos internos de fidelidad.",
      },
      ru: {
        title: "ID•SPACE Finance v2.0.3: Синхронизация Mainnet и уведомления",
        tag: "v2.0.3",
        summary: "pi_network в mainnet и изоляция уведомлений.",
        body: "[Иллюстрация сообщества] v2.0.3 переводит settings.pi_network в mainnet и изолирует уведомления через public.user_notifications. IDPoints — внутренние баллы лояльности.",
      },
      pt: {
        title: "ID•SPACE Finance v2.0.3: Sincronia Mainnet e Notificações",
        tag: "v2.0.3",
        summary: "pi_network em mainnet e isolamento de notificações.",
        body: "[Ilustração da comunidade] v2.0.3 alinha settings.pi_network à mainnet e isola notificações via public.user_notifications. IDPoints são pontos internos de fidelidade.",
      },
    },
  },
  {
    id: "idpi-2024-2025-barter-edukasi",
    date: "Dec 20, 2025",
    locales: {
      id: {
        title: "Jejak Ekosistem IDPI (Akhir 2024–Des 2025): Bazar Pi Kota hingga Pelosok",
        tag: "Ekosistem",
        summary: "Edukasi rutin (hingga 3x/pekan lalu bulanan) & bazar barter dengan catatan on-chain.",
        body: "[Ilustrasi Komunitas] Sejak pertengahan 2024 hingga Desember 2025, edukasi komunitas IDPI berjalan bertahap—pada fase tertentu digelar hingga 3 kali sepekan untuk literasi dompet dan etika barter, lalu beralih ke forum bulanan. Gelombang bazar Pi (barter) meluas dari kota besar hingga sentra pelosok dengan pencatatan transaksi real koin Pi di blockchain, mendorong pertumbuhan fitur ID•SPACE Finance hingga v2.0.3.",
      },
      en: {
        title: "IDPI Ecosystem Trail (Late 2024–Dec 2025): City-to-Rural Pi Bazaars",
        tag: "Ecosystem",
        summary: "Routine education (up to 3x/week then monthly) & on-chain barter.",
        body: "[Community Illustration] From mid-2024 through December 2025, IDPI education (up to 3x/week then monthly) supported Pi barter bazaars from major cities to rural areas with on-chain records.",
      },
      ar: {
        title: "مسار منظومة IDPI (أواخر 2024–ديسمبر 2025): بازارات باي للمقايضة",
        tag: "المنظومة",
        summary: "توعية دورية وبازارات مقايضة مسجلة على السلسلة.",
        body: "[توضيح مجتمعي] رافقت جلسات التوعية الدورية بازارات المقايضة بعملة باي من المدن الكبرى إلى المناطق النائية مع توثيق المعاملات.",
      },
      ja: {
        title: "IDPIエコシステムの歩み（2024年末〜2025年12月）：各地のPiバザー",
        tag: "エコシステム",
        summary: "定期教育とオンチェーン記録を伴う物々交換バザー。",
        body: "[コミュニティ例] 2024年中盤から2025年12月まで、定期勉強会とともに都市部から地方までPiバザーが拡大しました。",
      },
      ko: {
        title: "IDPI 생태계 기록 (2024년 말~2025년 12월): 도시·지방 Pi 바자르",
        tag: "생태계",
        summary: "정기 교육 및 온체인 기록 기반 물물교환 바자르.",
        body: "[커뮤니티 예시] 2024년 중반부터 2025년 12월까지 정기 교육과 함께 대도시부터 외곽 지역까지 Pi 바자르가 이어졌습니다.",
      },
      zh: {
        title: "IDPI 生态轨迹（2024年末–2025年12月）：城乡 Pi 易货集市",
        tag: "生态",
        summary: "常规科普与链上记录的易货集市。",
        body: "[社区示例] 2024年中至2025年12月，常规培训配合 Pi 易货集市从大城市延伸至偏远地区。",
      },
      zhtw: {
        title: "IDPI 生態軌跡（2024年末–2025年12月）：城鄉 Pi 易貨市集",
        tag: "生態",
        summary: "常規科普與鏈上紀錄的易貨市集。",
        body: "[社群範例] 2024年中至2025年12月，常規培訓配合 Pi 易貨市集從大城市延伸至偏遠地區。",
      },
      fr: {
        title: "Parcours IDPI (Fin 2024–Déc 2025) : Bazars Pi des villes aux zones rurales",
        tag: "Écosystème",
        summary: "Éducation régulière et bazars de troc enregistrés on-chain.",
        body: "[Illustration communautaire] De mi-2024 à décembre 2025, la formation régulière a accompagné les bazars Pi jusque dans les zones reculées.",
      },
      de: {
        title: "IDPI-Ökosystem (Ende 2024–Dez 2025): Pi-Basare von Stadt bis Land",
        tag: "Ökosystem",
        summary: "Regelmäßige Schulungen und On-Chain-Tauschbasare.",
        body: "[Community-Illustration] Von Mitte 2024 bis Dezember 2025 begleiteten Schulungen die Pi-Basare bis in ländliche Regionen.",
      },
      es: {
        title: "Trayectoria IDPI (Finales 2024–Dic 2025): Bazares Pi en ciudad y zonas rurales",
        tag: "Ecosistema",
        summary: "Educación periódica y trueque con registro en cadena.",
        body: "[Ilustración comunitaria] De mediados de 2024 a diciembre de 2025, la educación periódica impulsó bazares Pi hasta zonas rurales.",
      },
      ru: {
        title: "Путь экосистемы IDPI (конец 2024–дек 2025): базары Pi",
        tag: "Экосистема",
        summary: "Регулярное обучение и обменные базары с записью в блокчейне.",
        body: "[Иллюстрация сообщества] С середины 2024 по декабрь 2025 обучение сопровождало базары Pi от городов до отдалённых районов.",
      },
      pt: {
        title: "Trajetória IDPI (Fim 2024–Dez 2025): Bazares Pi da cidade ao interior",
        tag: "Ecossistema",
        summary: "Educação periódica e bazares de troca registrados on-chain.",
        body: "[Ilustração da comunidade] De meados de 2024 a dezembro de 2025, a educação contínua apoiou bazares Pi até regiões remotas.",
      },
    },
  },
  {
    id: "v202-feature-expansion",
    date: "Sep 15, 2026",
    locales: {
      id: {
        title: "Evolusi Fitur v2.0.1–v2.0.2: Super-App Komunitas & Identitas",
        tag: "v2.0.2",
        summary: "Perapian navigasi, alur kartu anggota, dan kesiapan integrasi Mainnet.",
        body: "[Ilustrasi Komunitas] Melanjutkan fondasi awal 2025, ID•SPACE Finance memperluas antarmuka menjadi hub ekosistem dengan penguatan navigasi, alur ID Card, serta persiapan struktur akun sebelum rilis v2.0.3.",
      },
      en: {
        title: "Feature Evolution v2.0.1–v2.0.2: Community Super-App & Identity",
        tag: "v2.0.2",
        summary: "Navigation cleanup, member card flow, and Mainnet readiness.",
        body: "[Community Illustration] Building on early 2025 foundations, ID•SPACE Finance expanded navigation, ID Card flows, and account readiness ahead of v2.0.3.",
      },
      ar: {
        title: "تطور الميزات v2.0.1–v2.0.2: الهوية والتطبيق الشامل",
        tag: "v2.0.2",
        summary: "تحسين التنقل وبطاقة العضو والجاهزية للشبكة الرئيسية.",
        body: "[توضيح مجتمعي] وسّع الإصداران السابقان التنقل وتدفق بطاقة العضوية قبل إطلاق v2.0.3.",
      },
      ja: {
        title: "機能進化 v2.0.1–v2.0.2：コミュニティ・スーパーアプリ",
        tag: "v2.0.2",
        summary: "ナビゲーション整理、会員カード導線、メインネット準備。",
        body: "[コミュニティ例] 2025年初頭の基盤から、IDカード導線とアカウント準備を強化しました。",
      },
      ko: {
        title: "기능 진화 v2.0.1–v2.0.2: 커뮤니티 슈퍼앱 및 신원",
        tag: "v2.0.2",
        summary: "내비게이션 정리, 멤버십 카드 흐름, 메인넷 준비.",
        body: "[커뮤니티 예시] v2.0.3 이전 단계에서 내비게이션과 ID 카드 흐름을 확장했습니다.",
      },
      zh: {
        title: "功能演进 v2.0.1–v2.0.2：社区超级应用与身份",
        tag: "v2.0.2",
        summary: "优化导航、会员卡流程与主网准备。",
        body: "[社区示例] 在早期基础上扩展了导航、ID 卡流程与账户准备。",
      },
      zhtw: {
        title: "功能演進 v2.0.1–v2.0.2：社群超級應用與身分",
        tag: "v2.0.2",
        summary: "優化導覽、會員卡流程與主網準備。",
        body: "[社群範例] 在早期基礎上擴展了導覽、ID 卡流程與帳戶準備。",
      },
      fr: {
        title: "Évolution v2.0.1–v2.0.2 : Super-App & Identité",
        tag: "v2.0.2",
        summary: "Navigation affinée, carte membre et préparation Mainnet.",
        body: "[Illustration communautaire] Extension de la navigation et du flux ID Card avant la v2.0.3.",
      },
      de: {
        title: "Funktionsentwicklung v2.0.1–v2.0.2: Super-App & Identität",
        tag: "v2.0.2",
        summary: "Navigation, Mitgliedskarte und Mainnet-Vorbereitung.",
        body: "[Community-Illustration] Ausbau von Navigation und ID-Card-Ablauf vor v2.0.3.",
      },
      es: {
        title: "Evolución v2.0.1–v2.0.2: Super-App e Identidad",
        tag: "v2.0.2",
        summary: "Navegación, tarjeta de miembro y preparación Mainnet.",
        body: "[Ilustración comunitaria] Mejora de navegación y flujo ID Card antes de v2.0.3.",
      },
      ru: {
        title: "Развитие v2.0.1–v2.0.2: Суперапп и профиль",
        tag: "v2.0.2",
        summary: "Навигация, ID-карта и готовность к Mainnet.",
        body: "[Иллюстрация сообщества] Расширение навигации и сценария ID-карты до релиза v2.0.3.",
      },
      pt: {
        title: "Evolução v2.0.1–v2.0.2: Super-App e Identidade",
        tag: "v2.0.2",
        summary: "Navegação, cartão de membro e prontidão Mainnet.",
        body: "[Ilustração da comunidade] Expansão da navegação e do fluxo do ID Card antes da v2.0.3.",
      },
    },
  },
  {
    id: "idpi-late-2024-kickoff",
    date: "Nov 30, 2024",
    locales: {
      id: {
        title: "Akhir 2024: Revisi Arsip 28 Mei 2025 & Standar Pencatatan Barter",
        tag: "Arsip",
        summary: "Catatan revisi yang menggantikan entri lama 28 Mei 2025 di beranda.",
        body: "[Ilustrasi Komunitas] Entri ini merevisi arsip lama 28 Mei 2025. Sejak akhir 2024, dokumentasi bazar barter lokal dan kurikulum pionir disatukan agar transaksi komunitas tercatat rapi sebelum masuk ke iterasi v2.0.x.",
      },
      en: {
        title: "Late 2024: Revision of May 28, 2025 Archive",
        tag: "Archive",
        summary: "Revises the old May 28, 2025 home entry.",
        body: "[Community Illustration] Revises the previous May 28, 2025 archive with late-2024 barter records and pioneer education notes.",
      },
      ar: {
        title: "أواخر 2024: مراجعة أرشيف 28 مايو 2025",
        tag: "أرشيف",
        summary: "يحدّث إدخال الصفحة الرئيسية السابق.",
        body: "[توضيح مجتمعي] يراجع أرشيف مايو 2025 ويضم توثيق المقايضة المبكر.",
      },
      ja: {
        title: "2024年末：2025年5月28日アーカイブの改訂",
        tag: "アーカイブ",
        summary: "旧ホーム表示を改訂。",
        body: "[コミュニティ例] 2025年5月28日の記録を改訂し、初期の物々交換メモを反映しました。",
      },
      ko: {
        title: "2024년 말: 2025년 5월 28일 아카이브 개정",
        tag: "아카이브",
        summary: "기존 홈 항목을 개정했습니다.",
        body: "[커뮤니티 예시] 2025년 5월 28일 기록을 개정해 초기 바자르 문서를 반영했습니다.",
      },
      zh: {
        title: "2024年末：修订 2025年5月28日 存档",
        tag: "存档",
        summary: "修订旧首页条目。",
        body: "[社区示例] 修订 2025年5月28日 存档并整合早期易货记录。",
      },
      zhtw: {
        title: "2024年末：修訂 2025年5月28日 存檔",
        tag: "存檔",
        summary: "修訂舊首頁條目。",
        body: "[社群範例] 修訂 2025年5月28日 存檔並整合早期易貨紀錄。",
      },
      fr: {
        title: "Fin 2024 : Révision de l'archive du 28 mai 2025",
        tag: "Archive",
        summary: "Révises l'ancienne entrée d'accueil.",
        body: "[Illustration communautaire] Révision de l'archive de mai 2025 avec les notes initiales de troc.",
      },
      de: {
        title: "Ende 2024: Revision des Archivs vom 28. Mai 2025",
        tag: "Archiv",
        summary: "Überarbeitet den alten Startseiteneintrag.",
        body: "[Community-Illustration] Revision des Archivs vom Mai 2025 mit frühen Tauschbelegen.",
      },
      es: {
        title: "Finales 2024: Revisión del archivo del 28 de mayo de 2025",
        tag: "Archivo",
        summary: "Revisa la entrada anterior de inicio.",
        body: "[Ilustración comunitaria] Revisa el archivo de mayo de 2025 con notas iniciales de trueque.",
      },
      ru: {
        title: "Конец 2024: Ревизия архива от 28 мая 2025",
        tag: "Архив",
        summary: "Обновляет прежнюю запись на главной.",
        body: "[Иллюстрация сообщества] Ревизия архива мая 2025 года с ранними записями обмена.",
      },
      pt: {
        title: "Fim 2024: Revisão do arquivo de 28 de maio de 2025",
        tag: "Arquivo",
        summary: "Revisa o registro anterior da página inicial.",
        body: "[Ilustração da comunidade] Revisão do arquivo de maio de 2025 com registros iniciais de troca.",
      },
    },
  },
];

function News() {
  const { lang } = useSettings();
  const tap = useTap();
  const [selected, setSelected] = useState<NewsArticle | null>(null);
  const [showAll, setShowAll] = useState(false);

  const labels = NEWS_UI[lang] ?? NEWS_UI.id;
  const visibleItems = showAll ? NEWS_ARTICLES : NEWS_ARTICLES.slice(0, 3);
  const isRtl = lang === "ar";

  return (
    <div className="glass-card min-w-0 max-w-full overflow-hidden p-4" dir={isRtl ? "rtl" : "ltr"}>
      <SectionTitle icon={<Newspaper className="h-4 w-4" />} title="NEWS & ANNOUNCEMENTS" />
      <div className="flex flex-col gap-2">
        {visibleItems.map((n) => {
          const content = n.locales[lang] ?? n.locales.id;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => {
                tap();
                setSelected(n);
              }}
              className="flex w-full min-w-0 items-center gap-3 rounded-lg p-2.5 text-start transition active:scale-[.98]"
              style={{ border: "1px solid rgba(255,215,106,.12)" }}
            >
              <GoldRing size={34}>
                <Newspaper className="h-3.5 w-3.5" style={{ color: "#FFD76A" }} />
              </GoldRing>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm text-white">{content.title}</span>
                  <span className="shrink-0 whitespace-nowrap rounded bg-amber-400/15 px-1.5 py-0.5 text-[10px] text-amber-300">
                    {content.tag}
                  </span>
                </div>
                <div className="text-[11px] text-emerald-100/50">{n.date}</div>
                <div className="mt-0.5 line-clamp-1 text-[11px] text-emerald-100/70">{content.summary}</div>
                <div className="mt-0.5 text-[10px] text-amber-300">{labels.readMore}</div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0" style={{ color: "#FFD76A" }} />
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            tap();
            setShowAll((v) => !v);
          }}
          className="mt-1 rounded-lg gold-border py-2 text-sm gold-text transition active:scale-[.98]"
        >
          {showAll ? labels.showLess : labels.viewAll}
        </button>
      </div>

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3"
          onClick={() => setSelected(null)}
        >
          <div
            dir={isRtl ? "rtl" : "ltr"}
            className="flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#0b1a12] text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex shrink-0 items-start justify-between gap-3 border-b border-amber-400/20 bg-[#0b1a12] p-4">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-amber-300">
                  {(selected.locales[lang] ?? selected.locales.id).tag} · {selected.date}
                </div>
                <h3 className="mt-1 break-words text-base font-semibold leading-snug">
                  {(selected.locales[lang] ?? selected.locales.id).title}
                </h3>
              </div>
              <button
                type="button"
                aria-label={labels.close}
                onClick={() => setSelected(null)}
                className="flex shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-amber-400/40 bg-[#13291d] px-3 py-1.5 text-xs font-medium text-amber-200 active:scale-95"
              >
                <span>{labels.close}</span>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-emerald-50/90">
                {(selected.locales[lang] ?? selected.locales.id).body}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Page ---------- */
function Index() {
  return (
    <AppShell active="Home">
      <div className="flex w-full min-w-0 max-w-full flex-col gap-4 overflow-x-hidden">
        <Hero />
        <AnnouncementRail />
        <LivePiMarket />
        <PiConverter />
        <QuickStats />
        <FeatureGrid />
        <div className="grid min-w-0 gap-4 lg:grid-cols-3">
          <Portfolio />
          <DailyCheckin />
          <QuickActions />
        </div>
        <div className="grid min-w-0 gap-4 lg:grid-cols-3">
          <IslamicStatus />
          <GlobalCommunity />
          <News />
        </div>
      </div>
    </AppShell>
  );
}
