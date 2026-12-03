"use client";

import { useState } from "react";
import { AlertCircleIcon, LogInIcon, LogOutIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatTime } from "@/lib/format";
import type { Attendance } from "@/lib/db/schema";
import { useAttendanceCheckInOut } from "@/hooks/use-attendance-check-in-out";
import { CheckInCameraDialog } from "@/components/tenant/check-in-camera-dialog";

/**
 * Quick check-in/out from the dashboard header, not just the Attendance
 * page — same geofenced action as `CheckInOutCard`. Check-out sits behind
 * a confirmation dialog since it's easy to tap by mistake and ends today's
 * attendance record.
 */
export function NavCheckInOut({
  initialToday,
}: {
  initialToday: Attendance | null;
}) {
  const {
    today,
    isSubmitting,
    error,
    clearError,
    checkIn,
    checkOut,
    hasCheckedIn,
    hasCheckedOut,
  } = useAttendanceCheckInOut(initialToday);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);

  // Each dialog closes only once its action worked; on failure it stays
  // open showing why, rather than vanishing with nothing on screen.
  async function handleConfirmedCheckOut() {
    if (await checkOut()) setConfirmOpen(false);
  }

  async function handleCheckIn(photo: Blob) {
    if (await checkIn(photo)) setCameraOpen(false);
  }

  function openCamera() {
    clearError();
    setCameraOpen(true);
  }

  function openConfirm() {
    clearError();
    setConfirmOpen(true);
  }

  return (
    <div className="flex items-center gap-2">
      {error ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <span className="text-destructive hidden max-w-56 cursor-help truncate text-xs font-medium md:inline" />
            }
          >
            {error}
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{error}</TooltipContent>
        </Tooltip>
      ) : null}

      {!hasCheckedIn ? (
        <Button
          size="sm"
          onClick={openCamera}
          disabled={isSubmitting}
        >
          {isSubmitting ? <Spinner /> : <LogInIcon />}
          Check in
        </Button>
      ) : !hasCheckedOut ? (
        <>
          <span className="text-muted-foreground hidden text-xs sm:inline">
            Checked in {formatTime(today!.checkInTime)}
          </span>
          <Button
            size="sm"
            variant="accent"
            onClick={openConfirm}
            disabled={isSubmitting}
          >
            {isSubmitting ? <Spinner /> : <LogOutIcon />}
            Check out
          </Button>
        </>
      ) : (
        <span className="text-primary text-xs font-medium">
          Checked out {formatTime(today!.checkOutTime!)}
        </span>
      )}

      <CheckInCameraDialog
        open={cameraOpen}
        onOpenChange={setCameraOpen}
        onConfirm={handleCheckIn}
        isSubmitting={isSubmitting}
        error={error}
      />

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Check out for the day?</DialogTitle>
            <DialogDescription>
              This ends today&rsquo;s attendance record and you can&rsquo;t
              check in again until tomorrow. Make sure you&rsquo;re actually
              done for the day.
            </DialogDescription>
          </DialogHeader>
          {error ? (
            <Alert
              variant="destructive"
              className="border-destructive/25 bg-destructive/5"
            >
              <AlertCircleIcon />
              <AlertDescription className="text-destructive font-medium">
                {error}
              </AlertDescription>
            </Alert>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setConfirmOpen(false)}
            >
              Not yet
            </Button>
            <Button
              type="button"
              variant="accent"
              disabled={isSubmitting}
              onClick={handleConfirmedCheckOut}
              className="min-w-28"
            >
              {isSubmitting ? <Spinner /> : "Check out"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
