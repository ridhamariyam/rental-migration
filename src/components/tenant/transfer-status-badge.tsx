import { Badge } from "@/components/ui/badge";
import type { StockTransfer } from "@/lib/db/schema";

const STATUS_META: Record<
  StockTransfer["status"],
  { label: string; className: string }
> = {
  in_transit: {
    label: "In transit",
    className: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  received: { label: "Received", className: "bg-primary/10 text-primary" },
  cancelled: { label: "Cancelled", className: "text-muted-foreground" },
};

export function TransferStatusBadge({
  status,
}: {
  status: StockTransfer["status"];
}) {
  const meta = STATUS_META[status];
  return (
    <Badge variant="secondary" className={meta.className}>
      <span className="size-1.5 rounded-full bg-current" />
      {meta.label}
    </Badge>
  );
}
