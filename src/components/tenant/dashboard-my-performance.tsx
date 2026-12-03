import {
  CalendarCheckIcon,
  ClipboardListIcon,
  HandCoinsIcon,
  PlaneIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatMinutes, formatMoney } from "@/lib/format";
import { PASTEL_TONES, type PastelTone } from "@/lib/pastel-tones";
import type { TenantSessionUser } from "@/server/auth/guard";
import { getMyPerformance } from "@/server/performance/service";

/**
 * A staff member's or manager's own month — shown in place of the owner's
 * shop-wide money tiles. Only ever the signed-in person's numbers; see
 * `getMyPerformance`.
 */
export async function DashboardMyPerformance({
  actor,
}: {
  actor: TenantSessionUser;
}) {
  const p = await getMyPerformance(actor);

  const tiles: {
    title: string;
    value: string;
    subtitle: string;
    icon: typeof HandCoinsIcon;
    tone: PastelTone;
  }[] = [
    {
      title: "Orders handled",
      value: String(p.ordersHandled),
      subtitle: `${formatMoney(p.ordersValue)} in orders · ${p.lastMonthOrdersHandled} last month`,
      icon: ClipboardListIcon,
      tone: "mint",
    },
    {
      title: "Cash you collected",
      value: formatMoney(p.cashCollected),
      subtitle: `${p.paymentsRecorded} payment${p.paymentsRecorded === 1 ? "" : "s"} recorded`,
      icon: HandCoinsIcon,
      tone: "sky",
    },
    {
      title: "Days present",
      value: String(p.daysPresent),
      subtitle: `${formatMinutes(p.workedMinutes)} worked`,
      icon: CalendarCheckIcon,
      tone: "lavender",
    },
    {
      title: "Leave taken",
      value: `${p.approvedLeaveDays} day${p.approvedLeaveDays === 1 ? "" : "s"}`,
      subtitle:
        p.pendingLeaveRequests > 0
          ? `${p.pendingLeaveRequests} request${p.pendingLeaveRequests === 1 ? "" : "s"} waiting`
          : "Approved this month",
      icon: PlaneIcon,
      tone: "peach",
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Your performance</h2>
        <span className="text-muted-foreground text-xs">{p.monthLabel}</span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <Card
            key={tile.title}
            className={cn(
              "relative overflow-hidden",
              PASTEL_TONES[tile.tone].surface,
            )}
          >
            <CardContent className="flex flex-col gap-3 p-5">
              <span className="text-foreground/70 text-xs font-semibold tracking-wider uppercase">
                {tile.title}
              </span>
              <div className="flex items-end justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-foreground text-2xl font-bold tracking-tight">
                    {tile.value}
                  </span>
                  <span className="text-foreground/65 text-xs font-medium">
                    {tile.subtitle}
                  </span>
                </div>
                <span
                  className={cn(
                    "bg-card/80 flex size-9 shrink-0 items-center justify-center rounded-full",
                    PASTEL_TONES[tile.tone].ink,
                  )}
                >
                  <tile.icon className="size-4" aria-hidden="true" />
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
