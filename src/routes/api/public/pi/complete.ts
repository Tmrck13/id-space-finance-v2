import { createFileRoute } from "@tanstack/react-router";
import { PiPlatform, PiPlatformError } from "@/lib/pi-platform.server";
import { PurchaseStore, RewardStore } from "@/lib/pi-store.server";
import { getProduct } from "@/lib/pi-products";
import {
  forbidden, piUidForUser, transactionOwner, unauthorized, verifyBearer,
} from "@/lib/request-auth.server";

/**
 * POST /api/public/pi/complete
 * headers: Authorization: Bearer <session token>
 * body: { paymentId, txid }
 *
 * Only the signed-in owner of the payment may complete it.
 */
export const Route = createFileRoute("/api/public/pi/complete")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const caller = await verifyBearer(request);
        if (!caller) return unauthorized();

        let body: { paymentId?: string; txid?: string };
        try {
          body = (await request.json()) as typeof body;
        } catch {
          return Response.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
        }
        const { paymentId, txid } = body;
        if (
          typeof paymentId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(paymentId) ||
          typeof txid !== "string" || !/^[A-Za-z0-9_-]{1,256}$/.test(txid)
        ) {
          return Response.json({ ok: false, error: "Missing paymentId or txid" }, { status: 400 });
        }

        const piUid = await piUidForUser(caller.userId);
        if (!piUid) return forbidden();

        const record = PurchaseStore.get(paymentId);
        if (record && record.userUid !== piUid) return forbidden();
        const dbRow = await transactionOwner(paymentId);
        if (dbRow.exists && dbRow.userId !== caller.userId) return forbidden();
        const productId = record?.productId ?? (dbRow.exists ? dbRow.productId : null);
        if (!productId) {
          return Response.json({ ok: false, error: "Unknown paymentId" }, { status: 404 });
        }

        try {
          const before = await PiPlatform.getPayment(paymentId);
          if (before.user_uid !== piUid) return forbidden();

          const remote = await PiPlatform.completePayment(paymentId, txid);
          if (!remote.status?.transaction_verified) {
            if (record) PurchaseStore.update(paymentId, { status: "error", txid });
            return Response.json(
              { ok: false, error: "Transaction not verified by Pi Network" },
              { status: 400 },
            );
          }
          const product = getProduct(productId);
          if (record && !record.rewardGranted) {
            if (product?.reward.idpoints) {
              RewardStore.grantIdpoints(piUid, product.reward.idpoints);
            }
            PurchaseStore.update(paymentId, { status: "completed", txid, rewardGranted: true });
          } else if (record) {
            PurchaseStore.update(paymentId, { status: "completed", txid });
          }
          const { settlePiPayment } = await import("@/lib/pi-db.server");
          await settlePiPayment({
            paymentId,
            ownerUserId: caller.userId,
            txid,
            status: "completed",
            idpointsReward: product?.reward.idpoints,
            productId,
          });
          const balance = RewardStore.getBalance(piUid);
          return Response.json({
            ok: true,
            paymentId,
            txid,
            status: "completed",
            reward: { idpoints: balance.idpoints },
          });
        } catch (err) {
          const status = err instanceof PiPlatformError ? err.status : 500;
          const message = err instanceof Error ? err.message : "Completion failed";
          return Response.json({ ok: false, error: message }, { status });
        }
      },
    },
  },
});
