import { requireTenantUser } from "@/server/auth/guard";
import { Permission } from "@/lib/auth/permissions";
import { apiError, apiSuccess } from "@/lib/errors/api-response";
import {
  createTransferSchema,
  transferListQuerySchema,
} from "@/lib/validation/transfers";
import { createTransfer, listTransfers } from "@/server/transfers/service";

/** Outlet-to-outlet stock moves. Listing needs `TRANSFER_VIEW` (and is
 * narrowed to the caller's own outlet for outlet-scoped roles inside the
 * service); sending one is checked against `TRANSFER_CREATE` there too. */
export async function GET(request: Request) {
  try {
    const user = await requireTenantUser(Permission.TRANSFER_VIEW);

    const { searchParams } = new URL(request.url);
    const query = transferListQuerySchema.parse({
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      view: searchParams.get("view") ?? undefined,
    });

    return apiSuccess(await listTransfers(user, query));
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireTenantUser(Permission.TRANSFER_CREATE);

    const body = createTransferSchema.parse(await request.json());
    const transfer = await createTransfer(user, body);

    return apiSuccess(transfer, `${transfer.transferNumber} sent`, 201);
  } catch (error) {
    return apiError(error);
  }
}

export const dynamic = "force-dynamic";
