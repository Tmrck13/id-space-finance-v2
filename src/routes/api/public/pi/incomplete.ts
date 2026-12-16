import { createFileRoute } from "@tanstack/react-router";
import { PiPlatform, PiPlatformError } from "@/lib/pi-platform.server";
import { PurchaseStore, RewardStore } from "@/lib/pi-store.server";
import { getProduct } from "@/lib/pi-products";
import {
  forbidden, piUidForUser, transactionOwner, unauthorized, verifyBearer,
} from "@/lib/request-auth.server";

/**
 * POST /api/public/pi/incomplete
 * headers: Authorization: Bearer <session token>
 * body: { paymentId | identifier, txid? }
 *
 * Resumes an unfinished payment. Only the signed-in owner of the payment
 * (matched against the Pi Platform's record) may resume it.
 */
export const Route = createFileRoute("/api/public/pi/incomplete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const caller = await verifyBearer(request);
        if (!caller) return unauthorized();

        let body: { paymentId?: string; identifier?: string; txid?: string };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
        }
        const paymentId = body.paymentId ?? body.identifier;
        if (typeof paymentId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(paymentId)) {
          return Response.json({ ok: false, error: "Missing paymentId" }, { status: 400 });
        }

        const piUid = await piUidForUser(caller.userId);
        if (!piUid) return forbidden();

        const record = PurchaseStore.get(paymentId);
        if (record && record.userUid !== piUid) return forbidden();
        const dbRow = await transactionOwner(paymentId);
        if (dbRow.exists && dbRow.userId !== caller.userId) return forbidden();

        try {
          const remote = await PiPlatform.getPayment(paymentId);
          if (remote.user_uid !== piUid) return forbidden();

          // Prefer the txid recorded by Pi; a client-supplied one is only
          // used when Pi has none yet, and Pi still verifies it on completion.
          let txid = remote.transaction?.txid;
          if (!txid && typeof body.txid === "string" && /^[A-Za-z0-9_-]{1,256}$/.test(body.txid)) {
            txid = body.txid;
          }
          if (!txid) {
            return Response.json(
              { ok: false, error: "Incomplete payment has no txid yet", status: remote.status },
              { status: 409 },
            );
          }
          const completed = await PiPlatform.completePayment(paymentId, txid);
          if (!completed.status.transaction_verified) {
            return Response.json({ ok: false, error: "Transaction not verified" }, { status: 400 });
          }

          const productId = record?.productId ?? (dbRow.exists ? dbRow.productId : null);
          const product = productId ? getProduct(productId) : undefined;
          if (record && !record.rewardGranted) {
            if (product?.reward.idpoints) {
              RewardStore.grantIdpoints(piUid, product.reward.idpoints);
            }
            PurchaseStore.update(paymentId, { status: "completed", txid, rewardGranted: true });
          }
          if (dbRow.exists) {
            const { settlePiPayment } = await import("@/lib/pi-db.server");
            await settlePiPayment({
              paymentId,
              ownerUserId: caller.userId,
              txid,
              status: "completed",
              idpointsReward: product?.reward.idpoints,
              productId: productId ?? undefined,
            });
          }
          return Response.json({ ok: true, paymentId, txid, status: "completed" });
        } catch (err) {
          const status = err instanceof PiPlatformError ? err.status : 500;
          const message = err instanceof Error ? err.message : "Failed to resume payment";
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
