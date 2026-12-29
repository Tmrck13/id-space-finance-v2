// Path: supabase/functions/pi-complete/index.ts
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const PI_API_BASE = "https://api.minepi.com/v2";
const EXPECTED_RECEIVER_WALLET =
  "GDNZEHMRZCCU5XES2AJJKBHI34GJSMRZB3X7SCC5ZZNJ36X5KP45YRJP";
const PIONEER_PROMO_UNTIL_ISO = "2027-03-14T23:59:59Z";

function isPioneerPromoActive(now = new Date()): boolean {
  return now.getTime() <= new Date(PIONEER_PROMO_UNTIL_ISO).getTime();
}

function getExpectedProductConfig(
  productId: string,
  now = new Date(),
): { amountPi: number; idpoints: number; comingSoon?: boolean } {
  const pioneerPromo = isPioneerPromoActive(now);
  const catalog: Record<string, { amountPi: number; idpoints: number; comingSoon?: boolean }> = {
    idpoints_starter: { amountPi: 0.01, idpoints: 100 },
    pioneer_6m: { amountPi: pioneerPromo ? 5 : 9, idpoints: pioneerPromo ? 450 : 900 },
    builder_6m: { amountPi: 15, idpoints: 2250 },
    visionary_12m: { amountPi: 50, idpoints: 12500, comingSoon: true },
    legend_12m: { amountPi: 100, idpoints: 50000, comingSoon: true },
  };
  return catalog[productId] ?? catalog.idpoints_starter;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  try {
    const piApiKey = Deno.env.get("PI_API_KEY"); // 🔒 Secret di Supabase Edge Functions
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); // 🔒 Secret

    if (!piApiKey || !supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ ok: false, error: "Server secrets not configured" }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const paymentId = String(body?.paymentId ?? "").trim();
    const txid = String(body?.txid ?? "").trim();
    const userUid = String(body?.userUid ?? "").trim();
    const expectedWallet = String(
      body?.expectedReceiverWallet ?? EXPECTED_RECEIVER_WALLET,
    ).trim();

    if (!paymentId || !txid) {
      return jsonResponse({ ok: false, error: "Missing paymentId or txid" }, 400);
    }

    if (expectedWallet !== EXPECTED_RECEIVER_WALLET) {
      return jsonResponse({ ok: false, error: "Invalid receiver wallet" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    // 1. Cek idempotensi: jika sudah completed, jangan kredit ulang
    const { data: existingLog } = await admin
      .from("pi_payments_log")
      .select("payment_id, status, product_id, reward_idpoints")
      .eq("payment_id", paymentId)
      .maybeSingle();

    if (existingLog?.status === "completed") {
      return jsonResponse({
        ok: true,
        paymentId,
        txid,
        idempotent: true,
        reward: { idpoints: Number(existingLog.reward_idpoints ?? 0) },
      });
    }

    // 2. Selesaikan pembayaran di Pi Mainnet API
    const completeRes = await fetch(
      `${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/complete`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${piApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ txid }),
      },
    );

    if (!completeRes.ok) {
      const text = await completeRes.text().catch(() => "");
      return jsonResponse(
        { ok: false, error: `Pi complete failed (${completeRes.status})`, detail: text },
        502,
      );
    }

    const completedPayment = await completeRes.json();
    const verified = Boolean(completedPayment?.transaction?.verified);
    if (!verified) {
      return jsonResponse({ ok: false, error: "Transaction not verified on Pi Mainnet" }, 409);
    }

    const now = new Date();
    const productId = String(
      existingLog?.product_id ?? completedPayment?.metadata?.productId ?? "idpoints_starter",
    );
    const productCfg = getExpectedProductConfig(productId, now);
    const rewardIdpoints = Number(existingLog?.reward_idpoints ?? productCfg.idpoints);
    const resolvedUserUid = userUid || String(completedPayment?.user_uid ?? "");

    // 3. Kredit bucket deposit_idpoints + ledger secara idempoten via RPC
    const { error: rpcError } = await admin.rpc("credit_pi_deposit_payment", {
      p_payment_id: paymentId,
      p_txid: txid,
      p_pi_user_uid: resolvedUserUid,
      p_product_id: productId,
      p_amount_pi: Number(completedPayment?.amount ?? productCfg.amountPi),
      p_reward_idpoints: rewardIdpoints,
      p_receiver_wallet: EXPECTED_RECEIVER_WALLET,
      p_bucket: "deposit",
    });

    if (rpcError) {
      await admin.from("pi_payments_log").upsert(
        {
          payment_id: paymentId,
          txid,
          product_id: productId,
          pi_user_uid: resolvedUserUid,
          amount_pi: Number(completedPayment?.amount ?? productCfg.amountPi),
          receiver_wallet: EXPECTED_RECEIVER_WALLET,
          reward_idpoints: rewardIdpoints,
          status: "completed_pending_credit",
          updated_at: now.toISOString(),
        },
        { onConflict: "payment_id" },
      );

      return jsonResponse(
        { ok: false, error: "Payment completed on Pi, credit RPC pending", detail: rpcError.message },
        500,
      );
    }

    return jsonResponse({
      ok: true,
      paymentId,
      txid,
      reward: { idpoints: rewardIdpoints },
    });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "Unexpected error" },
      500,
    );
  }
});
