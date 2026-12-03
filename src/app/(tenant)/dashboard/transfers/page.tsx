import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeftRightIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ListCardRow,
  ListCards,
  TableOnly,
} from "@/components/tenant/list-cards";
import { TransferActions } from "@/components/tenant/transfer-actions";
import { TransferStatusBadge } from "@/components/tenant/transfer-status-badge";
import { getCurrentUser } from "@/lib/auth/session";
import { hasPermission, Permission } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/format";
import { paginationRange } from "@/lib/pagination-range";
import { tenantPaths } from "@/lib/tenant-paths";
import { cn } from "@/lib/utils";
import {
  transferListQuerySchema,
  type TransferListQuery,
} from "@/lib/validation/transfers";
import { outletScopeFor, type TenantSessionUser } from "@/server/auth/guard";
import {
  listTransfers,
  type TransferListItem,
} from "@/server/transfers/service";

export const metadata = {
  title: "Stock transfers — Rentique",
};

export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS: { label: string; status: TransferListQuery["status"]; view: TransferListQuery["view"] }[] = [
  { label: "Waiting for me", status: "all", view: "mine" },
  { label: "In transit", status: "in_transit", view: "all" },
  { label: "Received", status: "received", view: "all" },
  { label: "Cancelled", status: "cancelled", view: "all" },
  { label: "All", status: "all", view: "all" },
];

function listHref(query: Pick<TransferListQuery, "status" | "view">, page = 1) {
  const params = new URLSearchParams();
  if (query.view !== "all") params.set("view", query.view);
  if (query.status !== "all") params.set("status", query.status);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return `${tenantPaths.transfers}${search ? `?${search}` : ""}`;
}

function itemLabel(item: TransferListItem) {
  const variant = [item.color, item.size].filter(Boolean).join(" · ");
  return variant ? `${item.productName} (${variant})` : item.productName;
}

/** Mirrors the checks in `receiveTransfer`/`cancelTransfer`, so a button
 * only shows when the server would accept it. */
function permittedActions(actor: TenantSessionUser, item: TransferListItem) {
  if (item.status !== "in_transit") return { canReceive: false, canCancel: false };
  const scope = outletScopeFor(actor);
  return {
    canReceive: scope === null || item.assignedToId === actor.id,
    canCancel:
      scope === null || item.sentById === actor.id || scope === item.fromOutletId,
  };
}

export default async function TransfersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await getCurrentUser();
  if (!user?.shopId) return null;
  if (!hasPermission(user.role, Permission.TRANSFER_VIEW)) {
    redirect(tenantPaths.dashboard);
  }
  const actor = user as TenantSessionUser;
  const canCreate = hasPermission(user.role, Permission.TRANSFER_CREATE);

  const raw = await searchParams;
  const query = transferListQuerySchema.parse({
    page: raw.page,
    status: raw.status,
    view: raw.view,
  });
  const { items, total, page, totalPages } = await listTransfers(actor, query);

  return (
    <main className="flex flex-1 flex-col gap-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Stock transfers</h1>
          <p className="text-muted-foreground text-sm">
            Move items between outlets. The receiving outlet confirms when they arrive.
          </p>
        </div>
        {canCreate ? (
          <Button nativeButton={false} render={<Link href={tenantPaths.newTransfer} />}>
            <PlusIcon />
            New transfer
          </Button>
        ) : null}
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="Filter transfers">
        {TABS.map((tab) => {
          const active = tab.status === query.status && tab.view === query.view;
          return (
            <Link
              key={tab.label}
              href={listHref(tab)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors",
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <div className="bg-card ring-foreground/10 overflow-hidden rounded-xl shadow-xs ring-1">
        {items.length === 0 ? (
          <Empty className="py-16">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArrowLeftRightIcon />
              </EmptyMedia>
              <EmptyTitle>
                {query.view === "mine" ? "Nothing waiting for you" : "No transfers here"}
              </EmptyTitle>
              <EmptyDescription>
                {query.view === "mine"
                  ? "Transfers sent to you to receive will show up here."
                  : "Transfers appear here once someone sends items to another outlet."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <ListCards at="xl">
              {items.map((item) => (
                <ListCardRow
                  key={item.id}
                  media={
                    <div className="bg-muted flex size-10 items-center justify-center rounded-lg">
                      <ArrowLeftRightIcon className="size-4" aria-hidden="true" />
                    </div>
                  }
                  title={`${item.transferNumber} · ${item.quantity} × ${itemLabel(item)}`}
                  badge={<TransferStatusBadge status={item.status} />}
                  meta={
                    <>
                      {item.fromOutletName ?? "—"} → {item.toOutletName ?? "—"} ·{" "}
                      {formatDate(item.createdAt)}
                      {item.assignedToName ? ` · to ${item.assignedToName}` : ""}
                    </>
                  }
                  action={
                    <TransferActions
                      transferId={item.id}
                      transferNumber={item.transferNumber}
                      {...permittedActions(actor, item)}
                    />
                  }
                />
              ))}
            </ListCards>

            <TableOnly at="xl">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {["Transfer", "Item", "Qty", "From → To", "Receiver", "Sent", "Status", ""].map(
                      (heading, index) => (
                        <TableHead
                          key={index}
                          className="text-muted-foreground h-11 px-4 text-xs font-medium tracking-wide uppercase"
                        >
                          {heading || <span className="sr-only">Actions</span>}
                        </TableHead>
                      ),
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="px-4 py-3 font-medium">
                        {item.transferNumber}
                      </TableCell>
                      <TableCell className="px-4 py-3 text-sm">
                        <Link
                          href={`${tenantPaths.products}/${item.productId}`}
                          className="hover:underline"
                        >
                          {itemLabel(item)}
                        </Link>
                        <div className="text-muted-foreground text-xs">{item.sku}</div>
                      </TableCell>
                      <TableCell className="px-4 py-3 text-sm">{item.quantity}</TableCell>
                      <TableCell className="text-muted-foreground px-4 py-3 text-sm">
                        {item.fromOutletName ?? "—"} → {item.toOutletName ?? "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground px-4 py-3 text-sm">
                        {item.status === "received"
                          ? (item.receivedByName ?? "—")
                          : (item.assignedToName ?? "—")}
                      </TableCell>
                      <TableCell className="text-muted-foreground px-4 py-3 text-sm">
                        {formatDate(item.createdAt)}
                        {item.sentByName ? (
                          <div className="text-xs">by {item.sentByName}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <TransferStatusBadge status={item.status} />
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <TransferActions
                          transferId={item.id}
                          transferNumber={item.transferNumber}
                          {...permittedActions(actor, item)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableOnly>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4">
              <p className="text-muted-foreground text-sm">
                {total} transfer{total === 1 ? "" : "s"} · page {page} of {totalPages}
              </p>
              <Pagination className="mx-0 w-auto justify-end">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious
                      href={listHref(query, Math.max(1, page - 1))}
                      aria-disabled={page <= 1}
                      className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
                    />
                  </PaginationItem>
                  {paginationRange(page, totalPages).map((entry, index) =>
                    entry === "ellipsis" ? null : (
                      <PaginationItem key={`${entry}-${index}`}>
                        <PaginationLink href={listHref(query, entry)} isActive={entry === page}>
                          {entry}
                        </PaginationLink>
                      </PaginationItem>
                    ),
                  )}
                  <PaginationItem>
                    <PaginationNext
                      href={listHref(query, Math.min(totalPages, page + 1))}
                      aria-disabled={page >= totalPages}
                      className={
                        page >= totalPages ? "pointer-events-none opacity-50" : undefined
                      }
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
