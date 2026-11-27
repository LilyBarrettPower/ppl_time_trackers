"use client";
// Client Component: takes the photo, shrinks it in the browser, uploads it.

import { Camera, CircleAlert, ImageUp } from "lucide-react";
import { useActionState, useEffect, useState, useTransition } from "react";
import { createReceipt } from "@/app/(app)/receipts/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/cn";
import { prepareReceiptImage } from "@/lib/receipts/prepare-image";
import type { JobOption } from "@/components/time/job-options";
import { ReceiptFields } from "./receipt-fields";

const pickerStyles = cn(
  "flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-medium",
  "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent",
);

export function ReceiptUploadForm({
  jobs,
  today,
}: {
  jobs: JobOption[];
  today: string;
}) {
  const [state, formAction, isSaving] = useActionState(createReceipt, {});
  const [, startTransition] = useTransition();
  const [photo, setPhoto] = useState<{ image: Blob; thumb: Blob } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "reading" | "failed">("idle");

  // Free the preview's memory when it's replaced or the form goes away.
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  async function choose(file: File | undefined) {
    if (!file) return;
    setStatus("reading");
    try {
      const prepared = await prepareReceiptImage(file);
      setPhoto(prepared);
      setPreview(URL.createObjectURL(prepared.thumb));
      setStatus("idle");
    } catch {
      setPhoto(null);
      setPreview(null);
      setStatus("failed");
    }
  }

  const photoError =
    status === "failed"
      ? "Couldn't open that photo. Try taking it again, or choose a JPEG or PNG."
      : state.errors?.image;
  const hasErrors =
    state.message || (state.errors && Object.keys(state.errors).length > 0);

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        // Send the shrunk photo instead of the original file.
        const formData = new FormData(e.currentTarget);
        formData.delete("camera");
        formData.delete("library");
        if (photo) {
          formData.set("image", photo.image, "receipt.jpg");
          formData.set("thumb", photo.thumb, "receipt-thumb.jpg");
        }
        startTransition(() => formAction(formData));
      }}
    >
      {hasErrors && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-danger/30 bg-danger-subtle px-4 py-3 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {state.message ?? "Please fix the highlighted fields."}
        </div>
      )}

      <Card>
        <CardContent className="space-y-4">
          {preview ? (
            // A local preview (blob: URL), so next/image doesn't apply.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="The receipt photo"
              className="mx-auto max-h-80 rounded-lg border border-border object-contain"
            />
          ) : (
            <div className="flex h-40 items-center justify-center rounded-lg border-2 border-dashed border-border text-sm text-muted">
              {status === "reading" ? "Preparing photo…" : "No photo yet"}
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            {/* capture="environment" opens the back camera on phones. */}
            <label
              className={cn(
                pickerStyles,
                "bg-accent text-accent-foreground hover:bg-accent/90",
              )}
            >
              <Camera className="size-5" aria-hidden />
              {preview ? "Retake photo" : "Take photo"}
              <input
                type="file"
                name="camera"
                accept="image/*"
                capture="environment"
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0])}
              />
            </label>
            <label
              className={cn(
                pickerStyles,
                "border border-border bg-surface hover:bg-subtle",
              )}
            >
              <ImageUp className="size-5" aria-hidden />
              Choose from photos
              <input
                type="file"
                name="library"
                accept="image/*"
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0])}
              />
            </label>
          </div>
          {photoError && (
            <p role="alert" className="text-sm text-danger">
              {photoError}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <ReceiptFields
            jobs={jobs}
            errors={state.errors}
            defaults={{
              date: state.values?.date ?? today,
              jobId: state.values?.jobId ?? "",
              note: state.values?.note ?? "",
            }}
          />
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <ButtonLink href="/receipts" variant="secondary">
          Cancel
        </ButtonLink>
        <Button
          type="submit"
          disabled={isSaving || status === "reading" || !photo}
        >
          {isSaving ? "Uploading…" : "Save receipt"}
        </Button>
      </div>
    </form>
  );
}
