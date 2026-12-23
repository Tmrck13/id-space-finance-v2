import { createFileRoute } from "@tanstack/react-router";
import { PurchaseStore, RewardStore } from "@/lib/pi-store.server";
import { forbidden, piUidForUser, unauthorized, verifyBearer } from "@/lib/request-auth.server";
import { z } from "zod";

/** GET /api/public/pi/status?paymentId=... | ?userUid=... */
export const Route = createFileRoute("/api/public/pi/status")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const parsed = z
          .object({
            paymentId: z.string().trim().min(1).max(128).optional(),
            userUid: z.string().trim().min(1).max(128).optional(),
          })
          .safeParse({
            paymentId: url.searchParams.get("paymentId") ?? undefined,
            userUid: url.searchParams.get("userUid") ?? undefined,
          });
        if (!parsed.success) return Response.json({ ok: false, error: "Invalid request" }, { status: 400 });

        const caller = await verifyBearer(request);
        if (!caller) return unauthorized();
        const piUid = await piUidForUser(caller.userId);
        if (!piUid || (parsed.data.userUid && parsed.data.userUid !== piUid)) return forbidden();

        const { paymentId, userUid } = parsed.data;
        if (paymentId) {
          const rec = PurchaseStore.get(paymentId);
          if (!rec) return Response.json({ ok: false, error: "Not found" }, { status: 404 });
          if (rec.userUid !== piUid) return forbidden();
          return Response.json(
            { ok: true, purchase: rec },
            { headers: { "Cache-Control": "private, no-store" } },
          );
        }
        if (userUid) {
          return Response.json({
            ok: true,
            purchases: PurchaseStore.listByUser(piUid),
            balance: RewardStore.getBalance(piUid),
          }, { headers: { "Cache-Control": "private, no-store" } });
        }
        return Response.json({ ok: false, error: "paymentId or userUid required" }, { status: 400 });
      },
    },
  },
});