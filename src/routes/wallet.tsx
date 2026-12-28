import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef } from "react";
import {
  Wallet as WalletIcon, ArrowDownToLine, ArrowUpFromLine, ArrowDownUp,
  Gift, History as HistoryIcon, Coins, Sparkles, X, Loader2,
  AlertCircle, Clock, CheckCircle2, XCircle, BookmarkCheck,
} from "lucide-react";
import { toast } from "sonner";
import { AppShell, SectionTitle, GoldRing } from "@/components/idspace/shell";
import { useServerCheckin } from "@/lib/checkin-store";
import { useAccount } from "@/lib/account-store";
import {
  useIdpointsBalance, useSwapHistory, useTransactions,
  createPendingWithdraw,
  type TxStatus,
} from "@/lib/idpoints-store";
import { useMarket } from "@/lib/market-store";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPiTopup, isTopupBackendConfigured, readTopupWallet } from "@/lib/pi-topup-client";
import type { TopupResult } from "@/lib/pi-topup";
import { usePiAuth } from "@/lib/pi-auth";

export const Route = createFileRoute("/wallet")({
  component: WalletPage,
  head: () => ({
    meta: [
      { title: "Wallet — IDPI" },
      { name: "description", content: "Your Pi and IDPoints wallet: server-verified Mainnet top-ups, ledger history and internal swap estimates." },
      { property: "og:title", content: "Wallet — IDPI" },
      { property: "og:description", content: "Server-verified Pi top-ups and wallet history." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const PI_ADDRESS_RE = /^G[A-Z2-7]{55}$/;
const normalizePiAddress = (v: string) => v.trim().toUpperCase();
const isValidPiAddress = (v: string) => PI_ADDRESS_RE.test(normalizePiAddress(v));

interface MinimalSupabaseClient {
  auth: {
    getUser: () => Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  };
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
      };
    };
    update: (values: Record<string, unknown>) => {
      eq: (col: string, val: string) => Promise<{ error: unknown }>;
    };
  };
}

async function resolveSupabaseClient(): Promise<MinimalSupabaseClient | null> {
  const candidates = [
    "@/lib/supabase",
    "@/lib/supabase-client",
    "@/integrations/supabase/client",
  ];
  for (const path of candidates) {
    try {
      const mod = (await import(/* @vite-ignore */ path)) as {
        supabase?: MinimalSupabaseClient;
        supabaseClient?: MinimalSupabaseClient;
      };
      const client = mod.supabase ?? mod.supabaseClient;
      if (client?.auth && client?.from) return client;
    } catch {
      // Lanjut ke kandidat berikutnya
    }
  }
  return null;
}

/* ---- Deposit amounts ---- */
const DEPOSIT_OPTIONS = [
  { idp: 1000, pi: 0.74 },
  { idp: 5000, pi: 3.70 },
  { idp: 10000, pi: 7.40 },
  { idp: 25000, pi: 18.50 },
];

type DepositStep = "select" | "verifying" | "result";
type WithdrawStep = "form" | "confirming" | "done";

function WalletPage() {
  const { balance: localBalance } = useIdpointsBalance();
  const account = useAccount();
  const piAuth = usePiAuth();
  const queryClient = useQueryClient();
  const [topupConfigured, setTopupConfigured] = useState(false);
  useEffect(() => {
    let active = true;
    void isTopupBackendConfigured().then(configured => { if (active) setTopupConfigured(configured); });
    return () => { active = false; };
  }, []);
  const walletKey = ["pi-topup-wallet", account.memberId, piAuth.user?.uid ?? null];
  const hasWalletIdentity = piAuth.status === "authenticated" || account.signedIn;
  const topupWallet = useQuery({
    queryKey: walletKey,
    queryFn: () => readTopupWallet(piAuth.user?.uid),
    enabled: topupConfigured && hasWalletIdentity,
    retry: false,
  });
  const balance = topupWallet.data ? Number(topupWallet.data.wallet.idpoints_balance) : account.signedIn ? account.idpointsBalance : hasWalletIdentity ? 0 : localBalance;
  const { txs } = useTransactions();
  const { items: swaps } = useSwapHistory();
  const { status: checkin } = useServerCheckin();
  const m = useMarket();

  const idrValue = useMemo(() => Math.floor(balance / 9), [balance]);
  const usdValue = useMemo(
    () => (m.usdIdr > 0 ? idrValue / m.usdIdr : 0),
    [idrValue, m.usdIdr],
  );

  /* Saved Pi Wallet Address state */
  const [savedAddress, setSavedAddress] = useState("");
  const [addressInput, setAddressInput] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);

  /* Deposit modal state */
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositStep, setDepositStep] = useState<DepositStep>("select");
  const [selectedDeposit, setSelectedDeposit] = useState(DEPOSIT_OPTIONS[0]);
  const [depositResult, setDepositResult] = useState<TopupResult | null>(null);
  const paymentInFlight = useRef(false);

  /* Withdraw modal state */
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawStep, setWithdrawStep] = useState<WithdrawStep>("form");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawAddress, setWithdrawAddress] = useState("");
  const [withdrawTxId, setWithdrawTxId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const client = await resolveSupabaseClient();
        if (!client || !active) return;
        const { data: { user } } = await client.auth.getUser();
        if (!user || !active) return;
        const { data } = await client
          .from("profiles")
          .select("pi_wallet_address")
          .eq("id", user.id)
          .maybeSingle();
        const row = data as { pi_wallet_address?: unknown } | null;
        const addr = typeof row?.pi_wallet_address === "string" ? normalizePiAddress(row.pi_wallet_address) : "";
        if (active && addr) {
          setSavedAddress(addr);
          setAddressInput(addr);
        }
      } catch { /* ignore */ }
    })();
    return () => { active = false; };
  }, []);

  const savePiAddress = async () => {
    const normalized = normalizePiAddress(addressInput);
    if (!isValidPiAddress(normalized)) {
      toast.error("Alamat dompet Pi harus diawali G dan terdiri dari 56 karakter.");
      return;
    }
    setSavingAddress(true);
    try {
      const client = await resolveSupabaseClient();
      if (!client) {
        toast.error("Klien Supabase belum tersedia di aplikasi ini.");
        return;
      }
      const { data: { user }, error: authErr } = await client.auth.getUser();
      if (authErr || !user) {
        toast.error("Silakan masuk akun terlebih dahulu untuk menyimpan alamat.");
        return;
      }
      const { error } = await client
        .from("profiles")
        .update({ pi_wallet_address: normalized })
        .eq("id", user.id);
      if (error) {
        toast.error("Gagal menyimpan alamat dompet. Coba lagi.");
        return;
      }
      setSavedAddress(normalized);
      setAddressInput(normalized);
      setWithdrawAddress(normalized);
      toast.success("Alamat dompet Pi tersimpan.");
    } finally {
      setSavingAddress(false);
    }
  };

  const openDeposit = () => {
    if (depositResult?.status !== "pending") {
      setDepositStep("select");
      setDepositResult(null);
    }
    setDepositOpen(true);
  };

  const startPayment = async () => {
    if (paymentInFlight.current || depositResult?.status === "pending") return;
    paymentInFlight.current = true;
    setDepositStep("verifying");
    try {
      const result = await createPiTopup({ amount: selectedDeposit.pi, txType: "deposit", description: `Mainnet Top-Up ${selectedDeposit.pi} Pi` }, async snapshot => {
        queryClient.setQueryData(walletKey, snapshot);
        await queryClient.invalidateQueries({ queryKey: ["my-account"] });
        await queryClient.invalidateQueries({ queryKey: ["checkin-status"] });
      }, piAuth.user?.uid);
      setDepositResult(result);
      setDepositStep("result");
      if (result.status === "completed") toast.success(result.message);
      else if (result.status === "error") toast.error(result.message);
      else toast(result.message);
    } catch {
      setDepositResult({ status: "pending", message: "Pending Verification — payment status is not confirmed. Do not pay again." });
      setDepositStep("result");
    } finally { paymentInFlight.current = false; }
  };

  const cancelDepositFlow = () => {
    if (!paymentInFlight.current) setDepositOpen(false);
  };

  const openWithdraw = () => {
    setWithdrawStep("form");
    setWithdrawAmount("");
    setWithdrawAddress(savedAddress);
    setWithdrawTxId(null);
    setWithdrawOpen(true);
  };

  const submitWithdraw = () => {
    const amt = parseInt(withdrawAmount.replace(/,/g, ""), 10);
    if (!amt || amt < 100) { toast.error("Minimum withdrawal: 100 IDPoints"); return; }
    if (amt > balance) { toast.error("Insufficient balance"); return; }
    if (!isValidPiAddress(withdrawAddress)) { toast.error("Enter a valid 56-character Pi wallet address starting with G"); return; }
    const txId = createPendingWithdraw(amt, `Withdraw ${amt.toLocaleString()} IDPoints`);
    if (!txId) { toast.error("Insufficient balance"); return; }
    setWithdrawTxId(txId);
    setWithdrawStep("confirming");
    setTimeout(() => {
      setWithdrawStep("done");
      toast.success("Withdrawal submitted for review");
    }, 5000);
  };

  const addressValid = isValidPiAddress(addressInput);

  return (
    <AppShell active="Wallet">
      <div className="mx-auto max-w-4xl min-w-0">
        <div className="mb-4 text-center">
          <div className="text-[11px] tracking-[.4em] gold-text uppercase">IDPI • Wallet</div>
          <h1 className="mt-1 font-display text-3xl gold-shimmer">My Wallet</h1>
        </div>

        {/* Balances */}
        <div className="grid gap-3 md:grid-cols-2">
          <BalanceCard
            symbol="π" label="Pi Balance"
            value={topupWallet.data ? `${Number(topupWallet.data.wallet.pi_balance).toFixed(8)} PI` : "Unavailable"}
            sub="Mainnet Top-Up · server-verified balance"
            color="#FFD76A"
          />
          <BalanceCard
            symbol="◈" label="IDPoints Balance"
            value={`${balance.toLocaleString()} IDP`}
            sub={`Estimate / internal swap bookkeeping: ≈ Rp${idrValue.toLocaleString()} · $${usdValue.toFixed(2)}`}
            color="#56FF76"
          />
        </div>

        {/* Pi Wallet Address Binding */}
        <div className="glass-card p-4 mt-4 space-y-2.5">
          <SectionTitle icon={<BookmarkCheck className="h-4 w-4"/>} title="PI WALLET ADDRESS"/>
          <p className="text-xs text-emerald-100/70">
            Ikatan alamat referensi akun (56 karakter diawali <span className="font-mono text-amber-200">G</span>). Tidak memicu transfer saldo live.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={addressInput}
              onChange={(e) => setAddressInput(normalizePiAddress(e.target.value))}
              placeholder="G... (56 karakter)"
              maxLength={56}
              className="min-w-0 flex-1 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-mono text-white outline-none"
              style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.25)" }}
            />
            <button
              type="button"
              onClick={() => void savePiAddress()}
              disabled={!addressValid || savingAddress}
              className="shrink-0 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold text-black transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}
            >
              {savingAddress ? "Menyimpan…" : "Simpan Alamat"}
            </button>
          </div>
          {addressInput.length > 0 && !addressValid && (
            <p className="text-[11px]" style={{ color: "#FF9F76" }}>
              Format alamat belum valid (harus diawali G, huruf/angka Base32, tepat 56 karakter).
            </p>
          )}
          {savedAddress && (
            <p className="text-[11px] text-emerald-200/80 break-all font-mono">
              Tersimpan: {savedAddress}
            </p>
          )}
        </div>

        {/* Actions */}
        {hasWalletIdentity && (!topupConfigured || topupWallet.error) && (
          <p role="status" className="mt-3 text-xs text-amber-200">
            {!topupConfigured ? "Mainnet wallet unavailable: Mainnet Publishable Key configuration is missing or invalid." : (topupWallet.error instanceof Error ? topupWallet.error.message : "Wallet verification unavailable")}
          </p>
        )}
        <div className="glass-card p-4 mt-4">
          <SectionTitle icon={<Sparkles className="h-4 w-4"/>} title="ACTIONS"/>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <ActionButton icon={<ArrowDownToLine className="h-5 w-5"/>} label="Deposit" onClick={openDeposit}/>
            <ActionButton icon={<ArrowUpFromLine className="h-5 w-5"/>} label="Withdraw" onClick={openWithdraw}/>
            <ActionLink icon={<ArrowDownUp className="h-5 w-5"/>} label="Swap" to="/swap"/>
            <ActionLink icon={<Gift className="h-5 w-5"/>} label="Check-In" to="/checkin"/>
          </div>
        </div>

        {/* Transaction history */}
        <div className="glass-card p-4 mt-4">
          <SectionTitle icon={<HistoryIcon className="h-4 w-4"/>} title="TRANSACTION HISTORY"/>
          {hasWalletIdentity ? (
            <>
              {topupWallet.error && <p className="text-xs text-amber-200">Mainnet wallet refresh unavailable; showing the last account ledger.</p>}
              {(topupWallet.data?.ledger ?? account.ledger).length === 0 ? <Empty>No verified ledger entries yet.</Empty> : (
                <ul className="space-y-2">
                  {(topupWallet.data?.ledger ?? account.ledger).map(entry => (
                    <li key={String(entry.id)} className="rounded-lg p-3 text-xs gold-border min-w-0">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="gold-text">{String(entry.transaction_type)}</span>
                        <span className="text-white">{Number(entry.amount).toLocaleString()} {String(entry.currency)} · {String(entry.status)}</span>
                      </div>
                      <p className="text-emerald-100/70 break-words">{String(entry.description ?? "")}</p>
                      <p className="font-mono text-emerald-100/50 break-all">txid: {String(("txid" in entry ? entry.txid : null) ?? "Not available")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : txs.length === 0 ? <Empty>No transactions yet. Sign in for verified Mainnet history.</Empty> : (
            <div>
              <p className="text-xs text-amber-200 mb-2">Local demo history — not Mainnet deposits.</p>
              {txs.slice(0, 30).map(tx => <div key={tx.id} className="flex justify-between gap-2 py-2 text-xs text-white"><span>{tx.kind} · {tx.note}</span><span>{tx.delta.toLocaleString()} · {tx.status}</span></div>)}
            </div>
          )}
        </div>

        {/* Swap history */}
        <div className="glass-card p-4 mt-4">
          <SectionTitle icon={<ArrowDownUp className="h-4 w-4"/>} title="SWAP HISTORY"
            right={<Link to="/swap" className="text-[11px] gold-text hover:underline">Open Swap</Link>}/>
          {swaps.length === 0 ? <Empty>No swaps yet.</Empty> : (
            <ul className="space-y-2">
              {swaps.slice(0, 10).map((h) => (
                <li key={h.id} className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                    style={{ background: "rgba(5,8,6,.5)", border: "1px solid rgba(255,215,106,.12)" }}>
                  <span className="font-mono text-white">
                    {h.amount.toLocaleString()} {h.from} → {h.result.toLocaleString()} {h.to}
                  </span>
                  <span className="text-emerald-100/50">{new Date(h.at).toLocaleTimeString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Reward history */}
        <div className="glass-card p-4 mt-4">
          <SectionTitle icon={<Gift className="h-4 w-4"/>} title="REWARD HISTORY"
            right={<Link to="/checkin" className="text-[11px] gold-text hover:underline">Open Check-In</Link>}/>
          {checkin.history.length === 0 ? <Empty>No rewards claimed yet.</Empty> : (
            <ul className="space-y-2">
              {checkin.history.slice(0, 10).map((r: { day: number; amount: number; at: string }) => (
                <li key={r.at} className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                    style={{ background: "rgba(5,8,6,.5)", border: "1px solid rgba(255,215,106,.12)" }}>
                  <span className="text-white">Day {r.day} · <span className="gold-text">+{Number(r.amount).toLocaleString()}</span> IDPoints</span>
                  <span className="text-emerald-100/50">{new Date(r.at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Deposit Modal */}
      {depositOpen && (
        <Modal onClose={depositStep === "verifying" ? undefined : cancelDepositFlow}>
          <DepositFlow
            step={depositStep}
            selected={selectedDeposit}
            onSelect={setSelectedDeposit}
            onProceed={startPayment}
            onCancel={cancelDepositFlow}
            onDone={() => setDepositOpen(false)}
            result={depositResult}
            available={topupConfigured && !!topupWallet.data && !topupWallet.error}
          />
        </Modal>
      )}

      {/* Withdraw Modal */}
      {withdrawOpen && (
        <Modal onClose={withdrawStep === "confirming" ? undefined : () => setWithdrawOpen(false)}>
          <WithdrawFlow
            step={withdrawStep}
            amount={withdrawAmount}
            setAmount={setWithdrawAmount}
            address={withdrawAddress}
            setAddress={setWithdrawAddress}
            balance={balance}
            txId={withdrawTxId}
            onSubmit={submitWithdraw}
            onDone={() => setWithdrawOpen(false)}
          />
        </Modal>
      )}
    </AppShell>
  );
}

/* ---- Deposit Flow ---- */
function DepositFlow({ step, selected, onSelect, onProceed, onCancel, onDone, result, available }: {
  step: DepositStep;
  selected: (typeof DEPOSIT_OPTIONS)[number];
  onSelect: (o: (typeof DEPOSIT_OPTIONS)[number]) => void;
  onProceed: () => void;
  onCancel: () => void;
  onDone: () => void;
  result: TopupResult | null;
  available: boolean;
}) {
  if (step === "verifying") return (
    <div className="text-center py-4">
      <Loader2 className="mx-auto h-12 w-12 mb-4 animate-spin gold-text" />
      <div className="text-xl font-semibold text-white mb-2">Pi Payment in progress…</div>
      <p className="text-sm text-emerald-100/60">Complete the Pi SDK prompts. Only the server can verify a deposit.</p>
    </div>
  );
  if (step === "result" && result) return (
    <div className="text-center py-4 space-y-4">
      {result.status === "completed" ? <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-300" /> : <AlertCircle className="mx-auto h-12 w-12 gold-text" />}
      <div className="text-xl font-semibold text-white">{result.status === "completed" ? "Mainnet Top-Up Verified" : result.status === "pending" ? "Pending Verification" : result.status === "cancelled" ? "Payment Cancelled" : "Payment Failed"}</div>
      <p className="text-sm text-emerald-100/70">{result.message}</p>
      {result.paymentId && <p className="text-xs text-white/60 break-all">Payment: {result.paymentId}</p>}
      {result.txid && <p className="text-xs text-white/60 break-all">txid: {result.txid}</p>}
      <button onClick={onDone} className="w-full rounded-xl py-3 text-sm font-bold text-black" style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}>Close</button>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-lg font-semibold gold-shimmer">Mainnet Pi Top-Up</div>
        <p className="text-xs text-emerald-100/60 mt-1">Choose the Pi amount. No IDPoints reward is promised by this deposit.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {DEPOSIT_OPTIONS.map(opt => (
          <button key={opt.pi} onClick={() => onSelect(opt)} aria-pressed={opt.pi === selected.pi}
            className="rounded-xl p-4 text-white gold-border" style={{ background: opt.pi === selected.pi ? "rgba(255,215,106,.2)" : "rgba(5,8,6,.6)" }}>
            {opt.pi} PI
          </button>
        ))}
      </div>
      <p className="text-xs text-emerald-100/70">Pi Balance = Mainnet Top-Up. IDR/USD are estimates / internal swap bookkeeping. Pending, cancelled and failed payments do not credit balances.</p>
      {!available && <p role="status" className="text-xs text-amber-200">Mainnet top-up unavailable: connect the matching backend and sign in before paying.</p>}
      <div className="grid grid-cols-2 gap-3">
        <button onClick={onCancel} className="rounded-xl py-3 text-sm text-white/70 gold-border">Cancel</button>
        <button onClick={onProceed} disabled={!available} className="rounded-xl py-3 text-sm font-bold text-black disabled:opacity-40" style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}>Pay with Pi SDK</button>
      </div>
    </div>
  );
}

/* ---- Withdraw Flow ---- */
function WithdrawFlow({
  step, amount, setAmount, address, setAddress, balance, txId, onSubmit, onDone,
}: {
  step: WithdrawStep;
  amount: string;
  setAmount: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  balance: number;
  txId: string | null;
  onSubmit: () => void;
  onDone: () => void;
}) {
  if (step === "done") return (
    <div className="text-center py-4">
      <Clock className="mx-auto h-16 w-16 mb-4" style={{ color: "#FFD76A" }} />
      <div className="text-xl font-semibold text-white mb-2">Withdrawal Submitted</div>
      <div className="text-sm text-emerald-100/60 mb-2">
        Your withdrawal is pending admin review. Funds will be released within 24 hours.
      </div>
      {txId && <div className="text-xs text-emerald-100/40 font-mono mb-6">Ref: {txId.slice(0, 16)}…</div>}
      <button onClick={onDone}
        className="w-full rounded-xl py-3 text-sm font-bold text-black"
        style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}>
        Done
      </button>
    </div>
  );

  if (step === "confirming") return (
    <div className="text-center py-4">
      <Loader2 className="mx-auto h-12 w-12 mb-4 animate-spin" style={{ color: "#FFD76A" }} />
      <div className="text-xl font-semibold text-white mb-2">Submitting…</div>
      <div className="text-sm text-emerald-100/60">Processing your withdrawal request.</div>
    </div>
  );

  const parsedAmount = parseInt(amount.replace(/,/g, ""), 10) || 0;
  const addressValid = isValidPiAddress(address);
  const isValid = parsedAmount >= 100 && parsedAmount <= balance && addressValid;

  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-lg font-semibold gold-shimmer">Withdraw IDPoints</div>
        <div className="text-xs text-emerald-100/60 mt-1">
          Available: <span className="gold-text font-medium">{balance.toLocaleString()} IDPoints</span>
        </div>
      </div>

      <div>
        <label className="block text-[11px] uppercase tracking-widest gold-text mb-1.5">Amount (IDPoints)</label>
        <div className="relative">
          <input
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
            placeholder="Min. 100 IDPoints"
            className="w-full bg-transparent rounded-xl px-4 py-3 text-white outline-none text-sm"
            style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.25)" }}
          />
          <button
            type="button"
            onClick={() => setAmount(String(balance))}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] px-2 py-0.5 rounded-full gold-border gold-text"
          >
            MAX
          </button>
        </div>
        {parsedAmount > 0 && parsedAmount < 100 && (
          <p className="mt-1 text-[11px]" style={{ color: "#FF9F76" }}>Minimum withdrawal: 100 IDPoints</p>
        )}
        {parsedAmount > balance && (
          <p className="mt-1 text-[11px]" style={{ color: "#FF7676" }}>Insufficient balance</p>
        )}
      </div>

      <div>
        <label className="block text-[11px] uppercase tracking-widest gold-text mb-1.5">Your Pi Wallet Address</label>
        <input
          value={address}
          onChange={(e) => setAddress(normalizePiAddress(e.target.value))}
          placeholder="G... (56 karakter)"
          maxLength={56}
          className="w-full bg-transparent rounded-xl px-4 py-3 text-white outline-none text-sm font-mono"
          style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.25)" }}
        />
        {address.length > 0 && !addressValid && (
          <p className="mt-1 text-[11px]" style={{ color: "#FF9F76" }}>Format alamat Pi belum valid (G + 55 karakter Base32).</p>
        )}
      </div>

      {parsedAmount > 0 && parsedAmount <= balance && (
        <div className="rounded-xl p-3"
          style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.15)" }}>
          <div className="text-xs text-emerald-100/60 space-y-1">
            <div className="flex justify-between">
              <span>Amount</span>
              <span className="text-white">{parsedAmount.toLocaleString()} IDPoints</span>
            </div>
            <div className="flex justify-between">
              <span>≈ IDR</span>
              <span className="text-white">Rp{Math.floor(parsedAmount / 9).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span>Status after submit</span>
              <span className="gold-text">Pending Review</span>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl p-3 flex items-start gap-3"
        style={{ background: "rgba(255,159,118,.06)", border: "1px solid rgba(255,159,118,.2)" }}>
        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: "#FF9F76" }} />
        <p className="text-[11px] text-emerald-100/70 leading-relaxed">
          Withdrawals are reviewed within 24 hours. Your balance is debited immediately upon submission and refunded if rejected.
        </p>
      </div>

      <button onClick={onSubmit} disabled={!isValid}
        className="w-full rounded-xl py-3 text-sm font-bold text-black transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
        style={{ background: "linear-gradient(90deg,#FFD76A,#56FF76)" }}>
        Submit Withdrawal
      </button>
    </div>
  );
}

/* ---- Sub-components ---- */
function StatusIcon({ status }: { status: TxStatus }) {
  switch (status) {
    case "pending": return <Clock className="h-3.5 w-3.5 shrink-0" style={{ color: "#FFD76A" }} />;
    case "success": return <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: "#56FF76" }} />;
    case "failed": return <XCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "#FF7676" }} />;
    case "cancelled": return <XCircle className="h-3.5 w-3.5 shrink-0" style={{ color: "#FF9F76" }} />;
  }
}

function StatusBadge({ status }: { status: TxStatus }) {
  const map: Record<TxStatus, { label: string; color: string }> = {
    pending:   { label: "Pending",   color: "#FFD76A" },
    success:   { label: "Success",   color: "#56FF76" },
    failed:    { label: "Failed",    color: "#FF7676" },
    cancelled: { label: "Cancelled", color: "#FF9F76" },
  };
  const { label, color } = map[status];
  return (
    <span className="rounded-full px-2 py-0.5 text-[9px] font-medium"
      style={{ background: `${color}20`, border: `1px solid ${color}50`, color }}>
      {label}
    </span>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose?: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0" onClick={onClose}
        style={{ background: "rgba(0,0,0,.75)", backdropFilter: "blur(6px)" }} />
      <div className="relative w-full max-w-md mx-4 mb-4 sm:mb-0 rounded-2xl p-5 overflow-y-auto max-h-[90vh]"
        style={{
          background: "linear-gradient(180deg, rgba(11,26,18,.99), rgba(5,8,6,.99))",
          border: "1px solid rgba(255,215,106,.35)",
          boxShadow: "0 24px 80px rgba(0,0,0,.8), 0 0 40px rgba(86,255,118,.12)",
        }}>
        {onClose && (
          <button onClick={onClose}
            className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full glass-card transition active:scale-90">
            <X className="h-4 w-4" style={{ color: "#FFD76A" }} />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function BalanceCard({ symbol, label, value, sub, color }: {
  symbol: string; label: string; value: string; sub: string; color: string;
}) {
  return (
    <div className="glass-card p-4 flex items-center gap-4 min-w-0">
      <GoldRing size={64}>
        <span className="text-2xl font-bold" style={{ color }}>{symbol}</span>
      </GoldRing>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] uppercase tracking-widest text-emerald-100/60">{label}</div>
        <div className="text-2xl font-semibold text-white font-mono truncate">{value}</div>
        <div className="text-[11px] gold-text">{sub}</div>
      </div>
      <Coins className="h-4 w-4 opacity-50 shrink-0" style={{ color }}/>
    </div>
  );
}

function ActionButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="flex flex-col items-center gap-2 rounded-xl p-3 transition hover:-translate-y-0.5 active:scale-95"
      style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.2)" }}>
      <GoldRing size={44}><span style={{ color: "#FFD76A" }}>{icon}</span></GoldRing>
      <span className="text-xs text-white">{label}</span>
    </button>
  );
}

function ActionLink({ icon, label, to }: { icon: React.ReactNode; label: string; to: string }) {
  return (
    <Link to={to}
      className="flex flex-col items-center gap-2 rounded-xl p-3 transition hover:-translate-y-0.5 active:scale-95"
      style={{ background: "rgba(5,8,6,.6)", border: "1px solid rgba(255,215,106,.2)" }}>
      <GoldRing size={44}><span style={{ color: "#FFD76A" }}>{icon}</span></GoldRing>
      <span className="text-xs text-white">{label}</span>
    </Link>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg p-4 text-center text-xs text-emerald-100/50"
         style={{ background: "rgba(5,8,6,.5)", border: "1px dashed rgba(255,215,106,.2)" }}>
      {children}
    </div>
  );
}

void WalletIcon;
void StatusIcon;
void StatusBadge;
