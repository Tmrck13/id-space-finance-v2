// Path: supabase/functions/pi-approve/index.ts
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
): { amountPi: number; idpoints: number; comingSoon?: boolean } | null {
  const pioneerPromo = isPioneerPromoActive(now);
  const catalog: Record<string, { amountPi: number; idpoints: number; comingSoon?: boolean }> = {
    idpoints_starter: { amountPi: 0.01, idpoints: 100 },
    pioneer_6m: { amountPi: pioneerPromo ? 5 : 9, idpoints: pioneerPromo ? 450 : 900 },
    builder_6m: { amountPi: 15, idpoints: 2250 },
    visionary_12m: { amountPi: 50, idpoints: 12500, comingSoon: true },
    legend_12m: { amountPi: 100, idpoints: 50000, comingSoon: true },
  };
  return catalog[productId] ?? null;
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
    const productId = String(body?.productId ?? "idpoints_starter").trim();
    const userUid = String(body?.userUid ?? "").trim();
    const username = body?.username ? String(body.username).trim() : null;
    const expectedWallet = String(
      body?.expectedReceiverWallet ?? EXPECTED_RECEIVER_WALLET,
    ).trim();

    if (!paymentId) {
      return jsonResponse({ ok: false, error: "Missing paymentId" }, 400);
    }

    if (expectedWallet !== EXPECTED_RECEIVER_WALLET) {
      return jsonResponse({ ok: false, error: "Invalid receiver wallet" }, 400);
    }

    const now = new Date();
    const productCfg = getExpectedProductConfig(productId, now);
    if (!productCfg) {
      return jsonResponse({ ok: false, error: "Unknown productId" }, 400);
    }
    if (productCfg.comingSoon) {
      return jsonResponse({ ok: false, error: "Membership tier is coming soon" }, 403);
    }

    // 1. Ambil detail payment dari Pi Mainnet API untuk validasi amount
    const piGetRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Key ${piApiKey}` },
    });

    if (!piGetRes.ok) {
      const text = await piGetRes.text().catch(() => "");
      return jsonResponse(
        { ok: false, error: `Pi payment lookup failed (${piGetRes.status})`, detail: text },
        502,
      );
    }

    const payment = await piGetRes.json();
    const piAmount = Number(payment?.amount ?? 0);
    if (Math.abs(piAmount - productCfg.amountPi) > 1e-6) {
      return jsonResponse(
        {
          ok: false,
          error: "Payment amount mismatch",
          expectedAmount: productCfg.amountPi,
          piAmount,
        },
        409,
      );
    }

    // 2. Approve di Pi Mainnet API
    const approveRes = await fetch(
      `${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/approve`,
      {
        method: "POST",
        headers: {
          Authorization: `Key ${piApiKey}`,
          "Content-Type": "application/json",
        },
      },
    );

    if (!approveRes.ok) {
      const text = await approveRes.text().catch(() => "");
      return jsonResponse(
        { ok: false, error: `Pi approve failed (${approveRes.status})`, detail: text },
        502,
      );
    }

    // 3. Catat status approved secara idempoten di Supabase
    const admin = createClient(supabaseUrl, serviceRoleKey);
    await admin.from("pi_payments_log").upsert(
      {
        payment_id: paymentId,
        product_id: productId,
        pi_user_uid: userUid || payment?.user_uid || null,
        pi_username: username,
        amount_pi: piAmount,
        reward_idpoints: productCfg.idpoints,
        receiver_wallet: EXPECTED_RECEIVER_WALLET,
        promo_applied: productId === "pioneer_6m" && isPioneerPromoActive(now),
        status: "approved",
        updated_at: now.toISOString(),
      },
      { onConflict: "payment_id" },
    );

    return jsonResponse({ ok: true, paymentId, status: "approved" });
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : "Unexpected error" },
      500,
    );
  }
});
