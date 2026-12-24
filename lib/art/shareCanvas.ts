"use client";

// Hands a finished canvas to the person: the system share sheet where the
// browser can share files (phones), a normal download everywhere else.

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("empty canvas"))), "image/png"),
  );
}

export async function downloadCanvas(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  const url = URL.createObjectURL(await toBlob(canvas));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function shareCanvas(canvas: HTMLCanvasElement, fileName: string): Promise<void> {
  const file = new File([await toBlob(canvas)], fileName, { type: "image/png" });
  if (!navigator.canShare?.({ files: [file] })) return downloadCanvas(canvas, fileName);
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    // Closing the share sheet is a choice, not a failure.
    if ((e as Error).name !== "AbortError") await downloadCanvas(canvas, fileName);
  }
}
