import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "crypto";
import { verifyBearer } from "@/lib/request-auth.server";

function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * POST /api/public/pi/reconcile
 *
 * Reconciliation sweep for open Pi payments. Allowed callers:
 *  - a signed-in admin (Authorization: Bearer <session token>), or
 *  - a scheduler presenting the private `PI_RECONCILE_SECRET` in the
 *    `x-reconcile-secret` header (only when that secret is configured).
 * The public client key is NOT accepted. Returns only aggregate counters.
 */
export const Route = createFileRoute("/api/public/pi/reconcile")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let allowed = false;
        const cronSecret = process.env["PI_RECONCILE_SECRET"] ?? "";
        const given = request.headers.get("x-reconcile-secret") ?? "";
        if (cronSecret.length >= 32 && given && secretMatches(given, cronSecret)) {
          allowed = true;
        } else {
          const caller = await verifyBearer(request);
          if (caller) {
            const { data } = await caller.supabase.rpc("is_admin");
            allowed = data === true;
          }
        }
        if (!allowed) {
          return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
        }

        try {
          const { reconcilePiPayments } = await import("@/lib/pi-reconcile.server");
          const result = await reconcilePiPayments("cron");
          return Response.json({
            ok: true,
            scanned: result.scanned,
            updated: result.updated,
            settled: result.settled,
            failed: result.failed,
          });
        } catch (err) {
          console.error("[pi-reconcile] sweep failed", err);
          return Response.json({ ok: false, error: "Reconciliation failed" }, { status: 500 });
        }
      },
    },
  },
});
