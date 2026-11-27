"use server";
/**
 * Receipt Server Actions. Same safety pattern as everywhere: identify the
 * caller, validate (including the photo's actual bytes), scope to their
 * organisation. Anyone in the business can see and process receipts.
 */
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { repo } from "@/lib/data";
import {
  MAX_IMAGE_BYTES,
  MAX_THUMB_BYTES,
  readJpeg,
} from "@/lib/receipts/files";
import { getCurrentMember } from "@/lib/session/current-member";
import {
  fieldErrors,
  formDataToObject,
  type FormState,
} from "@/lib/validation/form-state";
import { receiptDetailsSchema } from "@/lib/validation/receipt";
import type {
  JobId,
  OrganisationId,
  ReceiptId,
  ReceiptStatus,
} from "@/types/domain";

async function jobExists(orgId: OrganisationId, jobId: JobId | null) {
  return jobId === null || (await repo.jobs.get(orgId, jobId)) !== null;
}

export async function createReceipt(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = receiptDetailsSchema.safeParse(values);
  const image = await readJpeg(formData.get("image"), MAX_IMAGE_BYTES);
  const thumb = await readJpeg(formData.get("thumb"), MAX_THUMB_BYTES);
  if (!parsed.success || !image.ok || !thumb.ok) {
    return {
      errors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...(image.ok ? {} : { image: image.message }),
        ...(!image.ok || thumb.ok ? {} : { image: thumb.message }),
      },
      values,
    };
  }
  if (!(await jobExists(orgId, parsed.data.jobId))) {
    return { errors: { jobId: "Choose a job" }, values };
  }

  // The photos are stored first, named after the receipt, in the
  // organisation's own folder. If saving the details then fails, they're
  // removed again so nothing is left behind.
  const id = crypto.randomUUID() as ReceiptId;
  const imagePath = `${orgId}/${id}.jpg`;
  const thumbPath = `${orgId}/${id}-thumb.jpg`;
  await repo.receiptFiles.upload(imagePath, image.bytes, "image/jpeg");
  try {
    await repo.receiptFiles.upload(thumbPath, thumb.bytes, "image/jpeg");
    await repo.receipts.create(orgId, id, {
      ...parsed.data,
      memberId: member.id,
      status: "to_process",
      imagePath,
      thumbPath,
    });
  } catch (error) {
    await repo.receiptFiles.remove([imagePath, thumbPath]).catch(() => {});
    throw error;
  }
  redirect("/receipts");
}

export async function updateReceipt(
  receiptId: string,
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await getCurrentMember();
  const orgId = member.organisationId;
  const values = formDataToObject(formData);

  const parsed = receiptDetailsSchema.safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  if (!(await jobExists(orgId, parsed.data.jobId))) {
    return { errors: { jobId: "Choose a job" }, values };
  }
  const updated = await repo.receipts.update(
    orgId,
    receiptId as ReceiptId,
    parsed.data,
  );
  if (!updated) return { message: "This receipt no longer exists.", values };
  refresh();
  return { success: "Saved." };
}

/** Marking one processed goes back to the list, ready for the next. */
export async function setReceiptStatus(
  receiptId: string,
  status: ReceiptStatus,
): Promise<void> {
  const member = await getCurrentMember();
  await repo.receipts.setStatus(
    member.organisationId,
    receiptId as ReceiptId,
    status === "processed" ? "processed" : "to_process",
  );
  if (status === "processed") redirect("/receipts");
  refresh();
}

export async function deleteReceipt(formData: FormData): Promise<void> {
  const member = await getCurrentMember();
  const receiptId = formData.get("receiptId");
  if (typeof receiptId === "string") {
    const deleted = await repo.receipts.delete(
      member.organisationId,
      receiptId as ReceiptId,
    );
    if (deleted) {
      await repo.receiptFiles.remove([deleted.imagePath, deleted.thumbPath]);
    }
  }
  redirect("/receipts");
}
