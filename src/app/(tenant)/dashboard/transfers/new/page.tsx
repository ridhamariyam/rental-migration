import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { NewTransferForm } from "@/components/tenant/new-transfer-form";
import { getCurrentUser } from "@/lib/auth/session";
import { hasPermission, Permission } from "@/lib/auth/permissions";
import { tenantPaths } from "@/lib/tenant-paths";
import { outletScopeFor } from "@/server/auth/guard";
import { listActiveOutletsForSelect } from "@/server/outlets/service";

export const metadata = {
  title: "New stock transfer — Rentique",
};

export const dynamic = "force-dynamic";

export default async function NewTransferPage() {
  const user = await getCurrentUser();
  if (!user?.shopId) return null;
  if (!hasPermission(user.role, Permission.TRANSFER_CREATE)) {
    redirect(tenantPaths.transfers);
  }

  const outlets = await listActiveOutletsForSelect(user.shopId);

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-col gap-4">
        <Link
          href={tenantPaths.transfers}
          className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1 text-sm transition-colors"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Stock transfers
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">New transfer</h1>
          <p className="text-muted-foreground text-sm">
            Pick the item, where it&rsquo;s going and who will receive it there.
          </p>
        </div>
      </div>

      <NewTransferForm
        outlets={outlets}
        ownOutletId={outletScopeFor({ role: user.role, outletId: user.outletId })}
      />
    </main>
  );
}
