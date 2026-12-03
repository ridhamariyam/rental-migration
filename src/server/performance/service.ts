import "server-only";

import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/lib/db/client";
import { attendances, bookings, payments, staffLeaves } from "@/lib/db/schema";
import { toDateString } from "@/lib/format";
import { normalizeMoneyFromSql } from "@/lib/money";
import type { TenantSessionUser } from "@/server/auth/guard";

/**
 * One signed-in employee's own month so far — the dashboard a staff member
 * or manager sees instead of shop-wide figures. Every query is keyed on the
 * caller's own user id, so nobody can read another employee's numbers
 * through it; the owner compares everyone on Reports → Staff performance.
 *
 * Definitions match that report and the owner dashboard: an order counts
 * once confirmed and is credited to `handledById`; cash is the inflow
 * payment types (`advance`, `balance`, `damage_charge`) the caller recorded.
 */
export type MyPerformance = {
  monthLabel: string;
  ordersHandled: number;
  ordersValue: string;
  lastMonthOrdersHandled: number;
  cashCollected: string;
  paymentsRecorded: number;
  daysPresent: number;
  workedMinutes: number;
  approvedLeaveDays: number;
  pendingLeaveRequests: number;
};

const INFLOW_PAYMENT_TYPES = ["advance", "balance", "damage_charge"] as const;
const EARNED_ORDER_STATUSES = ["confirmed"] as const;
const PRESENT_STATUSES = ["present", "corrected"] as const;

function between(column: AnyPgColumn, from: string, to: string) {
  return sql`${column}::date between ${from}::date and ${to}::date`;
}

export async function getMyPerformance(
  actor: Pick<TenantSessionUser, "id" | "shopId">,
  now: Date = new Date(),
): Promise<MyPerformance> {
  const today = toDateString(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthStartDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthEndDate = new Date(now.getFullYear(), now.getMonth(), 0);
  const lastMonthStart = toDateString(lastMonthStartDate);
  const lastMonthEnd = toDateString(lastMonthEndDate);

  const myOrders = (from: string, to: string) =>
    and(
      eq(bookings.shopId, actor.shopId),
      eq(bookings.handledById, actor.id),
      inArray(bookings.status, [...EARNED_ORDER_STATUSES]),
      between(bookings.createdAt, from, to),
    );

  const [orders, lastMonthOrders, cash, present, leave, pending] =
    await Promise.all([
      db
        .select({
          n: count(bookings.id),
          value: sql<string>`coalesce(sum(${bookings.totalAmount}), 0)`,
        })
        .from(bookings)
        .where(myOrders(monthStart, today)),
      db
        .select({ n: count(bookings.id) })
        .from(bookings)
        .where(myOrders(lastMonthStart, lastMonthEnd)),
      db
        .select({
          n: count(payments.id),
          total: sql<string>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .where(
          and(
            eq(payments.shopId, actor.shopId),
            eq(payments.recordedById, actor.id),
            inArray(payments.paymentType, [...INFLOW_PAYMENT_TYPES]),
            between(payments.createdAt, monthStart, today),
          ),
        ),
      db
        .select({
          days: count(attendances.id),
          minutes: sql<string>`coalesce(sum(extract(epoch from (${attendances.checkOutTime} - ${attendances.checkInTime})) / 60) filter (where ${attendances.checkOutTime} is not null), 0)`,
        })
        .from(attendances)
        .where(
          and(
            eq(attendances.shopId, actor.shopId),
            eq(attendances.staffId, actor.id),
            inArray(attendances.status, [...PRESENT_STATUSES]),
            sql`${attendances.date} between ${monthStart}::date and ${today}::date`,
          ),
        ),
      // Approved leave days that fall inside this month (a leave spanning
      // the month boundary only counts its days in this month).
      db
        .select({
          days: sql<string>`coalesce(sum(least(${staffLeaves.toDate}, (date_trunc('month', ${monthStart}::date) + interval '1 month - 1 day')::date) - greatest(${staffLeaves.fromDate}, ${monthStart}::date) + 1), 0)`,
        })
        .from(staffLeaves)
        .where(
          and(
            eq(staffLeaves.shopId, actor.shopId),
            eq(staffLeaves.staffId, actor.id),
            eq(staffLeaves.status, "approved"),
            sql`${staffLeaves.fromDate} <= (date_trunc('month', ${monthStart}::date) + interval '1 month - 1 day')::date`,
            sql`${staffLeaves.toDate} >= ${monthStart}::date`,
          ),
        ),
      db
        .select({ n: count(staffLeaves.id) })
        .from(staffLeaves)
        .where(
          and(
            eq(staffLeaves.shopId, actor.shopId),
            eq(staffLeaves.staffId, actor.id),
            eq(staffLeaves.status, "pending"),
          ),
        ),
    ]);

  return {
    monthLabel: now.toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    }),
    ordersHandled: orders[0]?.n ?? 0,
    ordersValue: normalizeMoneyFromSql(orders[0]?.value),
    lastMonthOrdersHandled: lastMonthOrders[0]?.n ?? 0,
    cashCollected: normalizeMoneyFromSql(cash[0]?.total),
    paymentsRecorded: cash[0]?.n ?? 0,
    daysPresent: present[0]?.days ?? 0,
    workedMinutes: Math.round(Number(present[0]?.minutes ?? 0)),
    approvedLeaveDays: Number(leave[0]?.days ?? 0),
    pendingLeaveRequests: pending[0]?.n ?? 0,
  };
}
