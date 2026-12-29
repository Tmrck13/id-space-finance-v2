import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MemberCopyButton } from "./member-card";
import { usePiWalletAddress } from "@/lib/pi-wallet-address-store";
import { usePiAuth } from "@/lib/pi-auth";

export function PiWalletAddress({ onAddressChange }: { onAddressChange?: (address: string) => void }) {
  const { user } = usePiAuth();
  const wallet = usePiWalletAddress(user?.uid);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { onAddressChange?.(wallet.address); }, [wallet.address, onAddressChange]);
  return <div className="glass-card space-y-3 p-4">
    <h2 className="gold-text text-sm font-semibold">Alamat Dompet Pi</h2>
    {wallet.loading && <p role="status" className="text-xs text-emerald-100/70">Memuat alamat…</p>}
    {wallet.error && <p role="status" className="text-xs text-emerald-100/70">{wallet.error}</p>}
    {wallet.address && <div className="flex min-w-0 items-center gap-2"><span className="min-w-0 flex-1 break-all font-mono text-xs text-emerald-100">{wallet.address}</span><MemberCopyButton value={wallet.address} label="Salin Alamat Dompet Pi" showLabel/></div>}
    {(!wallet.address || editing) ? <form className="space-y-2" onSubmit={e => {
      e.preventDefault(); wallet.save.mutate(draft.trim(), { onSuccess: () => { setEditing(false); toast.success("Alamat tersimpan ke akun"); }, onError: error => toast.error(error.message) });
    }}>
      <label htmlFor="pi-wallet-address" className="block text-xs text-emerald-100/70">Alamat Pi / Stellar (G, 56 karakter)</label>
      <input id="pi-wallet-address" value={draft} onChange={e => setDraft(e.target.value.toUpperCase())} maxLength={56} autoComplete="off" placeholder="G…" className="w-full rounded-lg border border-emerald-100/20 bg-black/30 p-3 font-mono text-xs text-white"/>
      <button disabled={!wallet.canSave || wallet.save.isPending} className="w-full rounded-xl gold-border py-3 gold-text disabled:opacity-50">{wallet.save.isPending ? "Menyimpan…" : "Simpan Alamat"}</button>
    </form> : <button className="text-xs gold-text" onClick={() => { setDraft(wallet.address); setEditing(true); }}>Ubah Alamat</button>}
    <p className="text-[10px] text-emerald-100/50">Alamat adalah informasi akun, bukan bukti kepemilikan atau izin menambah saldo.</p>
  </div>;
}
