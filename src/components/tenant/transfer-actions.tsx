"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, PackageCheckIcon, XIcon } from "lucide-react";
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
import { ApiClientError, apiRequest } from "@/lib/api-client";

type Action = "receive" | "cancel";

const COPY: Record<Action, { title: string; body: string; confirm: string }> = {
  receive: {
    title: "Mark as received?",
    body: "Confirm the items physically arrived. They move to this outlet and can be booked here straight away.",
    confirm: "Received",
  },
  cancel: {
    title: "Cancel this transfer?",
    body: "The items stay at the sending outlet and become bookable there again.",
    confirm: "Cancel transfer",
  },
};

/** Receive / cancel buttons for one in-transit transfer. Which buttons
 * show is decided server-side from the same rules the service enforces;
 * the service still re-checks on submit. */
export function TransferActions({
  transferId,
  transferNumber,
  canReceive,
  canCancel,
}: {
  transferId: string;
  transferNumber: string;
  canReceive: boolean;
  canCancel: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Action | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!canReceive && !canCancel) return null;

  function open(action: Action) {
    setError(null);
    setPending(action);
  }

  async function confirm() {
    if (!pending) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await apiRequest(`/api/transfers/${transferId}/${pending}`, {
        method: "POST",
      });
      setPending(null);
      router.refresh();
    } catch (submitError) {
      setError(
        submitError instanceof ApiClientError
          ? submitError.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const copy = pending ? COPY[pending] : null;

  return (
    <div className="flex items-center justify-end gap-2">
      {canReceive ? (
        <Button size="sm" onClick={() => open("receive")}>
          <PackageCheckIcon aria-hidden="true" />
          Receive
        </Button>
      ) : null}
      {canCancel ? (
        <Button size="sm" variant="outline" onClick={() => open("cancel")}>
          <XIcon aria-hidden="true" />
          Cancel
        </Button>
      ) : null}

      <Dialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (!next && !isSubmitting) setPending(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {copy?.title} <span className="text-muted-foreground">{transferNumber}</span>
            </DialogTitle>
            <DialogDescription>{copy?.body}</DialogDescription>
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
              onClick={() => setPending(null)}
            >
              Back
            </Button>
            <Button
              type="button"
              variant={pending === "cancel" ? "destructive" : "default"}
              disabled={isSubmitting}
              onClick={confirm}
              className="min-w-32"
            >
              {isSubmitting ? <Spinner /> : copy?.confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
