import { createFileRoute } from "@tanstack/react-router";
import { PiPlatform, PiPlatformError } from "@/lib/pi-platform.server";
import { PurchaseStore } from "@/lib/pi-store.server";
import { getProduct } from "@/lib/pi-products";
import { forbidden, piUidForUser, unauthorized, verifyBearer } from "@/lib/request-auth.server";

/**
 * POST /api/public/pi/approve
 * headers: Authorization: Bearer <session token>
 * body: { paymentId, productId, username? }
 *
 * The payer identity is derived from the verified session (never from the
 * body) and must match the Pi user that created the payment.
 */
export const Route = createFileRoute("/api/public/pi/approve")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const caller = await verifyBearer(request);
        if (!caller) return unauthorized();

        let body: { paymentId?: string; productId?: string; username?: string };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
        }
        const { paymentId, productId } = body;
        const username = typeof body.username === "string" ? body.username.slice(0, 64) : undefined;
        if (typeof paymentId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(paymentId) || typeof productId !== "string") {
          return Response.json({ ok: false, error: "Missing paymentId or productId" }, { status: 400 });
        }
        const product = getProduct(productId);
        if (!product) {
          return Response.json({ ok: false, error: "Unknown product" }, { status: 404 });
        }
        const piUid = await piUidForUser(caller.userId);
        if (!piUid) {
          return Response.json({ ok: false, error: "No Pi account linked" }, { status: 403 });
        }
        try {
          const remote = await PiPlatform.getPayment(paymentId);
          if (remote.user_uid !== piUid) return forbidden();
          if (Math.abs(remote.amount - product.amount) > 1e-9) {
            return Response.json(
              { ok: false, error: "Payment amount mismatch" },
              { status: 400 },
            );
          }
          const existing = PurchaseStore.get(paymentId);
          if (existing && existing.userUid !== piUid) return forbidden();
          const now = new Date().toISOString();
          PurchaseStore.upsert({
            paymentId,
            userUid: piUid,
            username,
            productId,
            amount: product.amount,
            memo: product.memo,
            metadata: product.metadata,
            status: "created",
            rewardGranted: false,
            createdAt: now,
            updatedAt: now,
          });
          await PiPlatform.approvePayment(paymentId);
          PurchaseStore.update(paymentId, { status: "approved" });
          const { recordPiPayment } = await import("@/lib/pi-db.server");
          await recordPiPayment({
            paymentId,
            userId: caller.userId,
            productId,
            amountPi: product.amount,
            memo: product.memo,
            metadata: product.metadata,
            status: "approved",
          });
          return Response.json({ ok: true, paymentId, status: "approved" });
        } catch (err) {
          const status = err instanceof PiPlatformError ? err.status : 500;
          const message = err instanceof Error ? err.message : "Approval failed";
          if (PurchaseStore.get(paymentId)?.userUid === piUid) {
            PurchaseStore.update(paymentId, { status: "error" });
          }
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
