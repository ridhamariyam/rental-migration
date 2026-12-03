import { requireTenantUser } from "@/server/auth/guard";
import { Permission } from "@/lib/auth/permissions";
import { apiError, apiSuccess } from "@/lib/errors/api-response";
import { transferReceiversQuerySchema } from "@/lib/validation/transfers";
import { listReceiversForOutlet } from "@/server/transfers/service";

/** Who at the destination outlet can be asked to receive a transfer —
 * feeds the "Receiver" picker on the new-transfer form. */
export async function GET(request: Request) {
  try {
    const user = await requireTenantUser(Permission.TRANSFER_CREATE);

    const { searchParams } = new URL(request.url);
    const { outletId } = transferReceiversQuerySchema.parse({
      outletId: searchParams.get("outletId"),
    });

    return apiSuccess(await listReceiversForOutlet(user.shopId, outletId));
  } catch (error) {
    return apiError(error);
  }
}

export const dynamic = "force-dynamic";
