import { IMAGE_MAX_BYTES } from "./schemas";

const LONG_EDGE = 1600;

/**
 * Resizes to a long edge of at most 1600 px and encodes as WebP. Browsers that
 * cannot encode WebP (older Safari) fall back to JPEG.
 */
export async function compressImage(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONG_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot process images.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode("image/webp", 0.8);
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", 0.82);
  if (!blob) throw new Error("The image could not be compressed.");
  if (blob.size > IMAGE_MAX_BYTES) throw new Error("This image is still over 5 MB after compression.");
  return blob;
}
