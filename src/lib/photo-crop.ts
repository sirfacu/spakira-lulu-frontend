export type PhotoSize = { width: number; height: number };
/** Centro del recuadro en píxeles de la foto, y acercamiento (1 = el lado menor completo). */
export type Crop = { cx: number; cy: number; zoom: number };

export const MAX_ZOOM = 4;
/** Alcanza para verse bien en grande y queda lejos del máximo de 5 MB del servidor. */
const OUTPUT_SIDE = 1200;

const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function sideOf(photo: PhotoSize, zoom: number) {
  return Math.min(photo.width, photo.height) / zoom;
}

export function initialCrop(photo: PhotoSize): Crop {
  return { cx: photo.width / 2, cy: photo.height / 2, zoom: 1 };
}

export function clampCrop(photo: PhotoSize, crop: Crop): Crop {
  const zoom = between(crop.zoom, 1, MAX_ZOOM);
  const half = sideOf(photo, zoom) / 2;
  return {
    zoom,
    cx: between(crop.cx, half, photo.width - half),
    cy: between(crop.cy, half, photo.height - half),
  };
}

/** `dx` y `dy` son píxeles de pantalla; `frame`, el lado del recuadro en pantalla. */
export function panCrop(photo: PhotoSize, crop: Crop, dx: number, dy: number, frame: number): Crop {
  const perPixel = sideOf(photo, crop.zoom) / frame;
  return clampCrop(photo, {
    ...crop,
    cx: crop.cx - dx * perPixel,
    cy: crop.cy - dy * perPixel,
  });
}

export function zoomCrop(photo: PhotoSize, crop: Crop, zoom: number): Crop {
  return clampCrop(photo, { ...crop, zoom });
}

export function cropRect(photo: PhotoSize, crop: Crop) {
  const side = sideOf(photo, crop.zoom);
  return { x: crop.cx - side / 2, y: crop.cy - side / 2, side };
}

export async function renderCrop(img: HTMLImageElement, crop: Crop, name: string): Promise<File> {
  const { x, y, side } = cropRect({ width: img.naturalWidth, height: img.naturalHeight }, crop);
  const out = Math.max(1, Math.round(Math.min(OUTPUT_SIDE, side)));
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No pudimos preparar la foto.");
  // JPEG no tiene transparencia: sin fondo, lo transparente sale negro.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out, out);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, x, y, side, side, 0, 0, out, out);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
  if (!blob) throw new Error("No pudimos preparar la foto.");
  return new File([blob], `${name.replace(/\.\w+$/, "") || "foto"}.jpg`, { type: "image/jpeg" });
}
