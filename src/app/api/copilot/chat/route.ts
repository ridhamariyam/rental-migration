import { z } from "zod";

import { env } from "@/lib/env";
import { AppError } from "@/lib/errors/app-error";
import { apiError } from "@/lib/errors/api-response";
import { requireTenantUser } from "@/server/auth/guard";
import { isCopilotEnabledFor } from "@/server/copilot/access";
import { signCopilotToken } from "@/server/copilot/token";

const bodySchema = z
  .object({
    message: z.string().trim().min(1).max(1000),
    threadId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/)
      .optional(),
  })
  .strict(); // no shop / branch from the browser, ever

/**
 * Chat with Rentque Copilot (streamed as server-sent events).
 *
 * The browser sends only the message. This route authenticates the
 * session, then calls the copilot service on the private network with a
 * 2-minute token naming the user's shop, role and branch, and passes the
 * event stream through untouched. Rolled out to the demo shop only.
 */
export async function POST(request: Request) {
  try {
    const user = await requireTenantUser();
    if (!isCopilotEnabledFor(user)) {
      throw AppError.notFound();
    }
    const body = bodySchema.parse(await request.json());
    const token = signCopilotToken(
      {
        shopId: user.shopId,
        userId: user.id,
        role: user.role as "admin" | "manager" | "staff",
        outletId: user.outletId,
      },
      env.COPILOT_TOKEN_SECRET,
    );

    const upstream = await fetch(`${env.COPILOT_URL.replace(/\/$/, "")}/v1/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ message: body.message, thread_id: body.threadId }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(120_000)]),
    });
    if (!upstream.ok || !upstream.body) {
      console.error("copilot upstream failed", upstream.status);
      throw new AppError("The assistant is unavailable right now. Please try again later.", 503);
    }

    return new Response(upstream.body, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        "x-accel-buffering": "no",
      },
    });
  } catch (error) {
    if (error instanceof TypeError || (error as Error)?.name === "TimeoutError") {
      console.error("copilot unreachable", (error as Error).name);
      return apiError(
        new AppError("The assistant is unavailable right now. Please try again later.", 503),
      );
    }
    return apiError(error);
  }
}

export const dynamic = "force-dynamic";
