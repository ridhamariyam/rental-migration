"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import type { Attendance } from "@/lib/db/schema";
import { getCheckInPosition } from "@/lib/geolocation";

function isGeolocationError(error: unknown): error is GeolocationPositionError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "number"
  );
}

/** Identity of a day's state: which record, and whether it's closed. */
function stateKey(today: Attendance | null): string {
  if (!today) return "none";
  return `${today.id}|${today.checkOutTime ? String(today.checkOutTime) : "open"}`;
}

/**
 * Shared geofenced check-in/out action (doc §17) behind both the full
 * `CheckInOutCard` and the compact navbar widget — the browser's own
 * `Geolocation` API supplies raw coordinates, which the server always
 * re-validates against the assigned outlet's radius; this hook never
 * decides "am I in range" client-side, it only reports what
 * `navigator.geolocation` returns and surfaces whatever the server decides.
 *
 * The header widget and the Attendance page card each run their own copy
 * of this hook. `today` therefore follows `initialToday` whenever the
 * server sends a different day state (after `router.refresh()`), so
 * acting in one place updates the other instead of leaving it offering a
 * check-in that the server then refuses as "Already checked in today".
 */
export function useAttendanceCheckInOut(initialToday: Attendance | null) {
  const router = useRouter();
  const [today, setToday] = useState(initialToday);
  const [syncedKey, setSyncedKey] = useState(() => stateKey(initialToday));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const serverKey = stateKey(initialToday);
  if (serverKey !== syncedKey) {
    // React's "adjust state when a prop changes" pattern: done during
    // render, guarded, so it settles in one extra pass.
    setSyncedKey(serverKey);
    setToday(initialToday);
  }

  /** Resolves `true` on success so callers only close their dialog then —
   * closing it on failure hid the error (the header has no room to show
   * it on a phone). */
  async function performAction(
    action: "check-in" | "check-out",
    photo?: Blob,
  ): Promise<boolean> {
    setError(null);
    setIsSubmitting(true);

    try {
      const position = await getCheckInPosition();

      // Check-in carries the live camera capture, so it goes up as
      // multipart with the coordinates attached; check-out is unchanged
      // and stays JSON. `apiRequest` must not set a JSON content type on
      // the multipart body — the browser has to write its own boundary.
      const body =
        photo === undefined
          ? JSON.stringify({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
            })
          : (() => {
              const form = new FormData();
              form.set("latitude", String(position.coords.latitude));
              form.set("longitude", String(position.coords.longitude));
              form.set("accuracy", String(position.coords.accuracy));
              form.set("photo", photo, "check-in.jpg");
              return form;
            })();

      const result = await apiRequest<Attendance>(`/api/attendance/${action}`, {
        method: "POST",
        body,
      });
      setToday(result);
      router.refresh();
      return true;
    } catch (submitError) {
      if (isGeolocationError(submitError)) {
        setError(
          submitError.code === submitError.PERMISSION_DENIED
            ? "Location access was denied — allow it for this site and try again."
            : "Couldn't get your location. Please try again.",
        );
      } else if (submitError instanceof ApiClientError) {
        setError(submitError.message);
        // "Already checked in/out" means this screen is behind the server
        // (another tab, or the other widget). Pull the real state so the
        // button flips to what's actually possible now.
        if (submitError.status === 409) router.refresh();
      } else if (submitError instanceof TypeError) {
        // What `fetch` throws when the request never reached the server.
        setError(
          "Couldn't reach the server — check your internet connection and try again.",
        );
      } else if (submitError instanceof Error && submitError.message) {
        setError(submitError.message);
      } else {
        setError("Something went wrong. Please try again.");
      }
      return false;
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    today,
    isSubmitting,
    error,
    clearError: () => setError(null),
    checkIn: (photo: Blob) => performAction("check-in", photo),
    checkOut: () => performAction("check-out"),
    hasCheckedIn: Boolean(today),
    hasCheckedOut: Boolean(today?.checkOutTime),
  };
}
