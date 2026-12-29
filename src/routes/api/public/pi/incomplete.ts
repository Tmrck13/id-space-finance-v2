// Path: src/routes/api/public/pi/incomplete.ts
import { json } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";

const PI_API_BASE = (process.env.PI_API_URL || "https://api.minepi.com/v2").replace(/\/+$/, "");
const EXPECTED_RECEIVER_WALLET =
  "GDNZEHMRZCCU5XES2AJJKBHI34GJSMRZB3X7SCC5ZZNJ36X5KP45YRJP";

type IncompleteBody = {
  paymentId?: string;
  txid?: string;
  expectedReceiverWallet?: string;
};

type PiPaymentRecord = {
  identifier?: string;
  user_uid?: string;
  to_address?: string;
  metadata?: Record<string, unknown>;
  transaction?: { txid?: string; verified?: boolean } | null;
};

function getBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function getServiceSupabase() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST({ request }: { request: Request }) {
  try {
    const token = getBearerToken(request);
    if (!token) {
      return json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getServiceSupabase();
    if (!supabase) {
      return json({ ok: false, error: "Server auth is not configured" }, { status: 500 });
    }

    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    const authUser = userData?.user;
    if (authError || !authUser) {
      return json({ ok: false, error: "Invalid session" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as IncompleteBody;
    const paymentId = body.paymentId?.trim();
    if (!paymentId) {
      return json({ ok: false, error: "paymentId is required" }, { status: 400 });
    }

    const piApiKey = process.env.PI_SERVER_API_KEY || process.env.PI_API_KEY;
    if (!piApiKey) {
      return json({ ok: false, error: "Pi server key is not configured" }, { status: 500 });
    }

    // 1. Ambil data payment dari Pi Platform API
    const piRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      method: "GET",
      headers: {
        Authorization: `Key ${piApiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (!piRes.ok) {
      return json({ ok: false, error: "Payment not found" }, { status: 404 });
    }

    const payment = (await piRes.json()) as PiPaymentRecord;

    // 2. Cocokkan pemilik payment dengan sesi user yang terautentikasi (bukan dari body)
    const { data: sessions } = await supabase
      .from("pi_auth_sessions")
      .select("pi_uid")
      .eq("user_id", authUser.id);

    const ownedPiUids = new Set(
      (sessions ?? []).map((row) => String(row.pi_uid || "").trim()).filter(Boolean),
    );

    const { data: localTx } = await supabase
      .from("transactions")
      .select("user_id, payment_id")
      .eq("payment_id", paymentId)
      .maybeSingle();

    const metaUserId =
      typeof payment.metadata?.userUid === "string" ? payment.metadata.userUid : null;
    const metaAuthUserId =
      typeof payment.metadata?.authUserId === "string" ? payment.metadata.authUserId : null;

    const isOwnerBySession = Boolean(payment.user_uid && ownedPiUids.has(payment.user_uid));
    const isOwnerByTx = Boolean(localTx && localTx.user_id === authUser.id);
    const isOwnerByMeta =
      Boolean(metaAuthUserId && metaAuthUserId === authUser.id) ||
      Boolean(metaUserId && (metaUserId === authUser.id || ownedPiUids.has(metaUserId)));

    if (!isOwnerBySession && !isOwnerByTx && !isOwnerByMeta) {
      return json({ ok: false, error: "Forbidden: payment does not belong to user" }, { status: 403 });
    }

    // 3. Validasi wallet penerima jika tersedia di payload Pi
    const expectedWallet = body.expectedReceiverWallet?.trim() || EXPECTED_RECEIVER_WALLET;
    if (payment.to_address && payment.to_address !== expectedWallet) {
      return json({ ok: false, error: "Receiver wallet mismatch" }, { status: 409 });
    }

    // 4. Lanjutkan recovery hanya setelah lolos cek kepemilikan
    const txid = body.txid?.trim() || payment.transaction?.txid;
    if (txid) {
      await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/complete`, {
        method: "POST",
        headers: {
          Authorization: `Key ${piApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ txid }),
      });
    } else {
      await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/cancel`, {
        method: "POST",
        headers: {
          Authorization: `Key ${piApiKey}`,
          "Content-Type": "application/json",
        },
      });
    }

    return json({ ok: true, paymentId, status: txid ? "completed" : "cancelled" });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : "Recovery failed" },
      { status: 500 },
    );
  }
}
