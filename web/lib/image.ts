const MAX_SIDE = 1024;

type Drawable = { source: CanvasImageSource; width: number; height: number; close?: () => void };

async function decode(blob: Blob): Promise<Drawable> {
  try {   // honours EXIF orientation (phone photos from the file picker)
    const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  } catch {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("Could not read image")); img.src = url; });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  }
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode image"))), "image/jpeg", quality));
}

function render(src: CanvasImageSource, w: number, h: number, maxSide: number) {
  const s = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
  canvas.getContext("2d")!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export type Prepared = { blob: Blob; thumb: string };

/** Re-encode to JPEG: orientation baked in, aspect ratio kept, longest side <= 1024 px. */
export async function prepareImage(input: Blob | HTMLVideoElement): Promise<Prepared> {
  let canvas: HTMLCanvasElement;
  if (input instanceof HTMLVideoElement) {
    canvas = render(input, input.videoWidth, input.videoHeight, MAX_SIDE);
  } else {
    const d = await decode(input);
    try { canvas = render(d.source, d.width, d.height, MAX_SIDE); } finally { d.close?.(); }
  }
  const thumbCanvas = render(canvas, canvas.width, canvas.height, 96);
  return { blob: await toBlob(canvas, 0.85), thumb: thumbCanvas.toDataURL("image/jpeg", 0.6) };
}
