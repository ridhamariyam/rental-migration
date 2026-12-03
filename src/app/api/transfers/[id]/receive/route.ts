import { requireTenantUser } from "@/server/auth/guard";
import { Permission } from "@/lib/auth/permissions";
import { apiError, apiSuccess } from "@/lib/errors/api-response";
import { transferIdParamSchema } from "@/lib/validation/transfers";
import { receiveTransfer } from "@/server/transfers/service";

/** The assigned receiver (or the owner) confirms the items arrived; the
 * service enforces who may. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireTenantUser(Permission.TRANSFER_VIEW);

    const { id } = transferIdParamSchema.parse(await params);
    const transfer = await receiveTransfer(user, id);

    return apiSuccess(transfer, "Transfer received");
  } catch (error) {
    return apiError(error);
  }
}

export const dynamic = "force-dynamic";
