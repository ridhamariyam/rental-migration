/**
 * Staff and managers see only their own numbers; employee data (roster,
 * others' attendance/leave, reports) is owner-only (client request,
 * 2026-12-03).
 */
import test from "node:test";
import assert from "node:assert/strict";

import { bookings, db, resetDatabase, seedShop, seedStaff } from "@/test/db";
import { attendances, payments, staffLeaves } from "@/lib/db/schema";
import { hasPermission, Permission, canAssignRole } from "@/lib/auth/permissions";
import { toDateString } from "@/lib/format";
import { getMyPerformance } from "@/server/performance/service";

test("only the owner holds the permissions that expose other employees", () => {
  const employeeData = [
    Permission.STAFF_VIEW,
    Permission.STAFF_MANAGE,
    Permission.ATTENDANCE_VIEW,
    Permission.ATTENDANCE_CORRECT,
    Permission.LEAVE_MANAGE,
    Permission.SALARY_MANAGE,
    Permission.REPORT_VIEW,
    Permission.NOTIFICATION_VIEW,
    Permission.AUDIT_VIEW,
  ];
  for (const permission of employeeData) {
    assert.equal(hasPermission("admin", permission), true, permission);
    assert.equal(hasPermission("manager", permission), false, permission);
    assert.equal(hasPermission("staff", permission), false, permission);
  }
  // Everyone keeps their own self-service records.
  for (const role of ["manager", "staff"] as const) {
    assert.ok(hasPermission(role, Permission.ATTENDANCE_SELF));
    assert.ok(hasPermission(role, Permission.LEAVE_VIEW));
    assert.ok(hasPermission(role, Permission.SALARY_VIEW));
  }
  assert.equal(canAssignRole("manager", "staff"), false);
  assert.equal(canAssignRole("admin", "staff"), true);
});

test("getMyPerformance counts only the caller's own records this month", async () => {
  await resetDatabase();
  const fixture = await seedShop();
  const me = await seedStaff(fixture, { role: "staff", outletId: fixture.outletId });
  const colleague = await seedStaff(fixture, {
    role: "manager",
    outletId: fixture.outletId,
  });

  const now = new Date();
  const today = toDateString(now);
  const at = (hour: number) => {
    const d = new Date(now);
    d.setHours(hour, 0, 0, 0);
    return d;
  };

  let seq = 0;
  const order = async (handledById: string, status: "confirmed" | "draft" | "cancelled", total: string) => {
    seq += 1;
    const [row] = await db
      .insert(bookings)
      .values({
        shopId: fixture.shopId,
        customerId: fixture.customerId,
        bookingNumber: `PERF${seq}`,
        status,
        totalAmount: total,
        handledById,
      })
      .returning();
    return row;
  };

  const mine = await order(me.id, "confirmed", "1000.00");
  await order(me.id, "confirmed", "500.00");
  await order(me.id, "draft", "9999.00"); // not earned
  await order(me.id, "cancelled", "9999.00"); // not earned
  await order(colleague.id, "confirmed", "7777.00"); // someone else's

  await db.insert(payments).values([
    { shopId: fixture.shopId, bookingId: mine.id, amount: "400.00", paymentType: "advance", recordedById: me.id },
    { shopId: fixture.shopId, bookingId: mine.id, amount: "300.00", paymentType: "security_deposit", recordedById: me.id }, // deposit, not income
    { shopId: fixture.shopId, bookingId: mine.id, amount: "600.00", paymentType: "balance", recordedById: colleague.id },
  ]);

  const checkIn = {
    shopId: fixture.shopId,
    outletId: fixture.outletId,
    date: today,
    checkInLatitude: 0,
    checkInLongitude: 0,
  };
  await db.insert(attendances).values([
    { ...checkIn, staffId: me.id, checkInTime: at(9), checkOutTime: at(17) },
    { ...checkIn, staffId: colleague.id, checkInTime: at(8), checkOutTime: at(20) },
  ]);

  await db.insert(staffLeaves).values([
    { shopId: fixture.shopId, staffId: me.id, fromDate: today, toDate: today, reason: "x", status: "approved" },
    { shopId: fixture.shopId, staffId: me.id, fromDate: today, toDate: today, reason: "y", status: "pending" },
    { shopId: fixture.shopId, staffId: colleague.id, fromDate: today, toDate: today, reason: "z", status: "approved" },
  ]);

  const p = await getMyPerformance(me, now);
  assert.equal(p.ordersHandled, 2);
  assert.equal(p.ordersValue, "1500.00");
  assert.equal(p.cashCollected, "400.00");
  assert.equal(p.paymentsRecorded, 1);
  assert.equal(p.daysPresent, 1);
  assert.equal(p.workedMinutes, 8 * 60);
  assert.equal(p.approvedLeaveDays, 1);
  assert.equal(p.pendingLeaveRequests, 1);
});
