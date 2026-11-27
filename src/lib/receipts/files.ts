/**
 * Checking uploaded receipt photos on the server. The browser shrinks
 * photos to JPEG before sending them (see prepare-image.ts), but anything
 * can be sent to a Server Action, so the server checks again.
 */

/** Largest photo we accept. Shrunk photos are usually well under 1 MB. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_THUMB_BYTES = 1024 * 1024;

/** Every JPEG file starts with these three bytes. */
export function isJpeg(bytes: Uint8Array): boolean {
  return (
    bytes.length > 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

/**
 * An uploaded form value → JPEG bytes, or a reason it can't be used.
 * Checks the actual bytes, not the file name or type the browser claims.
 */
export async function readJpeg(
  value: FormDataEntryValue | Blob | null,
  maxBytes: number,
): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; message: string }> {
  if (!(value instanceof Blob) || value.size === 0) {
    return { ok: false, message: "Take or choose a photo of the receipt" };
  }
  if (value.size > maxBytes) {
    return { ok: false, message: "That photo is too large" };
  }
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (!isJpeg(bytes)) {
    return { ok: false, message: "That file isn't a photo we can use" };
  }
  return { ok: true, bytes };
}
