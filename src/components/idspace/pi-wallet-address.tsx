import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MemberCopyButton } from "./member-card";
import { usePiWalletAddress } from "@/lib/pi-wallet-address-store";
import { usePiAuth } from "@/lib/pi-auth";

const PI_ADDRESS_REGEX = /^G[A-Z2-7]{55}$/;

export function PiWalletAddress() {
  const { user } = usePiAuth();
  const wallet = usePiWalletAddress(user?.uid);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (wallet.address && !editing) {
      setDraft(wallet.address);
    }
  }, [wallet.address, editing]);

  const normalizedDraft = draft.trim().toUpperCase();
  const isValidDraft = PI_ADDRESS_REGEX.test(normalizedDraft);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!isValidDraft) {
      toast.error(
        "Alamat harus diawali G, panjang 56 karakter, dengan huruf A–Z dan angka 2–7."
      );
      return;
    }

    wallet.save.mutate(normalizedDraft, {
      onSuccess: () => {
        setEditing(false);
        toast.success("Alamat dompet Pi tersimpan ke akun");
      },
      onError: (error) => {
        toast.error(error.message || "Gagal menyimpan alamat dompet Pi.");
      },
    });
  };

  return (
    <div className="glass-card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="gold-text text-sm font-semibold">Alamat Dompet Pi</h2>
        {wallet.address && !editing && (
          <button
            type="button"
            className="text-xs gold-text"
            onClick={() => {
              setDraft(wallet.address);
              setEditing(true);
            }}
          >
            Ubah
          </button>
        )}
      </div>

      {wallet.loading && (
        <p role="status" className="text-xs text-emerald-100/70">
          Memuat alamat…
        </p>
      )}

      {!wallet.loading && wallet.address && (
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 flex-1 break-all font-mono text-xs text-emerald-100">
            {wallet.address}
          </span>
          <MemberCopyButton
            value={wallet.address}
            label="Salin Alamat Dompet Pi"
            showLabel
          />
        </div>
      )}

      {!wallet.address || editing ? (
        <form className="space-y-2" onSubmit={handleSubmit}>
          <label
            htmlFor="pi-wallet-address"
            className="block text-xs text-emerald-100/70"
          >
            Alamat Pi / Stellar (G, 56 karakter)
          </label>
          <input
            id="pi-wallet-address"
            value={draft}
            onChange={(e) => setDraft(e.target.value.toUpperCase())}
            maxLength={56}
            autoComplete="off"
            placeholder="G…"
            className="w-full rounded-lg border border-emerald-100/20 bg-black/30 p-3 font-mono text-xs text-white"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!isValidDraft || wallet.save.isPending}
              className="flex-1 rounded-xl gold-border py-3 gold-text disabled:opacity-50"
            >
              {wallet.save.isPending ? "Menyimpan…" : "Simpan Alamat"}
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setDraft(wallet.address);
                  setEditing(false);
                }}
                className="rounded-xl border border-emerald-100/20 px-4 py-3 text-xs text-emerald-100/80"
              >
                Batal
              </button>
            )}
          </div>
        </form>
      ) : null}

      {wallet.error && !wallet.address && (
        <p role="status" className="text-[11px] text-amber-200/80">
          {wallet.error}
        </p>
      )}

      <p className="text-[10px] text-emerald-100/50">
        Alamat adalah informasi akun, bukan bukti kepemilikan atau izin menambah
        saldo.
      </p>
    </div>
  );
}
