/**
 * Shrink a photo in the browser before it's uploaded. Phone photos are
 * often 3 to 10 MB; a receipt is perfectly readable at 2000px, which is
 * usually a few hundred KB. Also makes a small copy for the list, and
 * turns any format the browser can open (e.g. iPhone HEIC in Safari) into
 * JPEG, which every browser can show.
 *
 * Browser only: uses createImageBitmap and canvas.
 */

const FULL_SIZE = 2000;
const THUMB_SIZE = 480;

async function toJpeg(
  bitmap: ImageBitmap,
  maxSide: number,
  quality: number,
): Promise<Blob> {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas isn't available");
  // JPEG has no transparency: give see-through images (PNG) a white page.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't save"))),
      "image/jpeg",
      quality,
    ),
  );
}

export async function prepareReceiptImage(
  file: File,
): Promise<{ image: Blob; thumb: Blob }> {
  // "from-image" turns the photo the right way up, as the camera held it.
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  try {
    const [image, thumb] = await Promise.all([
      toJpeg(bitmap, FULL_SIZE, 0.82),
      toJpeg(bitmap, THUMB_SIZE, 0.75),
    ]);
    return { image, thumb };
  } finally {
    bitmap.close();
  }
}
