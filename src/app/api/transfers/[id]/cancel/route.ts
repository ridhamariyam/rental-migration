import { requireTenantUser } from "@/server/auth/guard";
import { Permission } from "@/lib/auth/permissions";
import { apiError, apiSuccess } from "@/lib/errors/api-response";
import { transferIdParamSchema } from "@/lib/validation/transfers";
import { cancelTransfer } from "@/server/transfers/service";

/** Calls off a transfer still in transit (sender, the origin outlet, or the
 * owner); the service enforces who may. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireTenantUser(Permission.TRANSFER_VIEW);

    const { id } = transferIdParamSchema.parse(await params);
    const transfer = await cancelTransfer(user, id);

    return apiSuccess(transfer, "Transfer cancelled");
  } catch (error) {
    return apiError(error);
  }
}

export const dynamic = "force-dynamic";
