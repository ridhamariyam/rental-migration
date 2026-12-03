"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircleIcon, SendIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ItemPicker } from "@/components/tenant/item-picker";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { tenantPaths } from "@/lib/tenant-paths";
import type { VariationSearchResult } from "@/server/variations/service";

type Receiver = { id: string; name: string; role: string };
type FieldErrors = Partial<Record<"variationId" | "toOutletId" | "assignedToId" | "quantity" | "notes", string>>;

const ROLE_LABEL: Record<string, string> = {
  admin: "Owner",
  manager: "Manager",
  staff: "Staff",
};

export function NewTransferForm({
  outlets,
  ownOutletId,
}: {
  outlets: { id: string; name: string; code: string }[];
  /** Set for outlet-scoped accounts, who can only send from their outlet. */
  ownOutletId: string | null;
}) {
  const router = useRouter();
  const [item, setItem] = useState<VariationSearchResult | null>(null);
  const [toOutletId, setToOutletId] = useState<string>("");
  const [receivers, setReceivers] = useState<Receiver[] | null>(null);
  const [loadingReceivers, setLoadingReceivers] = useState(false);
  const [assignedToId, setAssignedToId] = useState<string>("");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const destinations = outlets.filter((outlet) => outlet.id !== item?.outletId);
  const outletName = (id: string) => outlets.find((outlet) => outlet.id === id)?.name ?? "";
  const wrongOutlet =
    item !== null && ownOutletId !== null && item.outletId !== ownOutletId;

  function chooseItem(next: VariationSearchResult | null) {
    setItem(next);
    setQuantity("1");
    setFieldErrors({});
    // An item can't go to the outlet it's already at.
    if (next && next.outletId === toOutletId) {
      setToOutletId("");
      setReceivers(null);
      setAssignedToId("");
    }
  }

  async function chooseOutlet(outletId: string) {
    setToOutletId(outletId);
    setAssignedToId("");
    setReceivers(null);
    if (!outletId) return;
    setLoadingReceivers(true);
    try {
      const list = await apiRequest<Receiver[]>(
        `/api/transfers/receivers?outletId=${encodeURIComponent(outletId)}`,
      );
      setReceivers(list);
      if (list.length === 1) setAssignedToId(list[0].id);
    } catch {
      setReceivers([]);
    } finally {
      setLoadingReceivers(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const errors: FieldErrors = {};
    if (!item) errors.variationId = "Pick the item to transfer";
    if (!toOutletId) errors.toOutletId = "Pick the outlet it's going to";
    if (!assignedToId) errors.assignedToId = "Pick who will receive it";
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) errors.quantity = "Enter a whole number, at least 1";
    else if (item && qty > item.quantity) errors.quantity = `At most ${item.quantity}`;
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await apiRequest(`/api/transfers`, {
        method: "POST",
        body: JSON.stringify({
          variationId: item!.id,
          toOutletId,
          assignedToId,
          quantity: qty,
          notes: notes.trim() || undefined,
        }),
      });
      router.push(tenantPaths.transfers);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setFormError(error.message);
        const next: FieldErrors = {};
        for (const fieldError of error.fieldErrors) {
          next[fieldError.field as keyof FieldErrors] = fieldError.message;
        }
        setFieldErrors(next);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardContent>
        <form onSubmit={submit} noValidate className="flex flex-col gap-6">
          {formError ? (
            <Alert variant="destructive" className="border-destructive/25 bg-destructive/5">
              <AlertCircleIcon />
              <AlertDescription className="text-destructive font-medium">
                {formError}
              </AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field data-invalid={!!fieldErrors.variationId || wrongOutlet}>
              <FieldLabel>Item</FieldLabel>
              <ItemPicker
                value={item}
                onSelect={chooseItem}
                disabled={isSubmitting}
                invalid={!!fieldErrors.variationId || wrongOutlet}
                autoFocus
              />
              {item ? (
                <FieldDescription>
                  At {item.outletName ?? "no outlet"} · {item.quantity} unit
                  {item.quantity === 1 ? "" : "s"}
                  {item.status !== "available" ? ` · currently ${item.status.replace(/_/g, " ")}` : ""}
                </FieldDescription>
              ) : null}
              {wrongOutlet ? (
                <FieldError>You can only send items from your own outlet.</FieldError>
              ) : (
                <FieldError>{fieldErrors.variationId}</FieldError>
              )}
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={!!fieldErrors.toOutletId}>
                <FieldLabel>Send to</FieldLabel>
                <Select
                  value={toOutletId}
                  onValueChange={(value) => void chooseOutlet(String(value ?? ""))}
                  disabled={isSubmitting}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose an outlet">
                      {(value: string) => outletName(value) || "Choose an outlet"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {destinations.map((outlet) => (
                      <SelectItem key={outlet.id} value={outlet.id}>
                        {outlet.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{fieldErrors.toOutletId}</FieldError>
              </Field>

              <Field data-invalid={!!fieldErrors.assignedToId}>
                <FieldLabel>Receiver</FieldLabel>
                <Select
                  value={assignedToId}
                  onValueChange={(value) => setAssignedToId(String(value ?? ""))}
                  disabled={isSubmitting || !toOutletId || loadingReceivers}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={toOutletId ? "Choose a person" : "Pick an outlet first"}>
                      {(value: string) =>
                        receivers?.find((person) => person.id === value)?.name ??
                        (toOutletId ? "Choose a person" : "Pick an outlet first")
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(receivers ?? []).map((person) => (
                      <SelectItem key={person.id} value={person.id}>
                        {person.name} · {ROLE_LABEL[person.role] ?? person.role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {receivers && receivers.length === 0 ? (
                  <FieldDescription>
                    Nobody is assigned to this outlet yet — add staff to it first.
                  </FieldDescription>
                ) : null}
                <FieldError>{fieldErrors.assignedToId}</FieldError>
              </Field>
            </div>

            <Field data-invalid={!!fieldErrors.quantity} className="sm:max-w-40">
              <FieldLabel htmlFor="transfer-quantity">Quantity</FieldLabel>
              <Input
                id="transfer-quantity"
                type="number"
                inputMode="numeric"
                min={1}
                max={item?.quantity}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={isSubmitting}
                aria-invalid={!!fieldErrors.quantity}
              />
              <FieldError>{fieldErrors.quantity}</FieldError>
            </Field>

            <Field data-invalid={!!fieldErrors.notes}>
              <FieldLabel htmlFor="transfer-notes">Note (optional)</FieldLabel>
              <Textarea
                id="transfer-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                disabled={isSubmitting}
              />
              <FieldError>{fieldErrors.notes}</FieldError>
            </Field>
          </FieldGroup>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => router.push(tenantPaths.transfers)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || wrongOutlet} className="min-w-36">
              {isSubmitting ? <Spinner /> : <SendIcon aria-hidden="true" />}
              Send transfer
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
