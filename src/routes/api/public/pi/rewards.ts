import { createFileRoute } from "@tanstack/react-router";
import { RewardStore } from "@/lib/pi-store.server";
import { forbidden, piUidForUser, unauthorized, verifyBearer } from "@/lib/request-auth.server";
import { z } from "zod";

/** GET /api/public/pi/rewards?userUid=... */
export const Route = createFileRoute("/api/public/pi/rewards")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const parsed = z
          .object({ userUid: z.string().trim().min(1).max(128).optional() })
          .safeParse({ userUid: url.searchParams.get("userUid") ?? undefined });
        if (!parsed.success) return Response.json({ ok: false, error: "Invalid request" }, { status: 400 });

        const caller = await verifyBearer(request);
        if (!caller) return unauthorized();
        const piUid = await piUidForUser(caller.userId);
        if (!piUid || (parsed.data.userUid && parsed.data.userUid !== piUid)) return forbidden();

        return Response.json(
          { ok: true, balance: RewardStore.getBalance(piUid) },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      },
    },
  },
});