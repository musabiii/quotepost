// A Canvas PNG can contain a default 96 dpi pHYs chunk or none at all.
// Insert or replace it before the image data, without recompressing the pixels.
async function setPrintDensity(file: Blob) {
  // PNG length, "pHYs", 11,811 pixels per metre on both axes (300 dpi), unit and CRC32.
  const density = new Uint8Array([
    0, 0, 0, 9, 0x70, 0x48, 0x59, 0x73,
    0, 0, 0x2e, 0x23, 0, 0, 0x2e, 0x23, 1, 0x78, 0xa5, 0x3f, 0x76,
  ]);
  const data = new DataView(await file.arrayBuffer());
  for (let offset = 8; offset + 12 <= data.byteLength;) {
    const type = String.fromCharCode(...new Uint8Array(data.buffer, offset + 4, 4));
    const next = offset + 12 + data.getUint32(offset);
    if (type === "pHYs" || type === "IDAT") {
      return new Blob([file.slice(0, offset), density, file.slice(type === "pHYs" ? next : offset)], { type: "image/png" });
    }
    offset = next;
  }
  throw new Error("Missing PNG image data");
}

async function png(canvas: HTMLCanvasElement, print: boolean) {
  const file = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(file => file ? resolve(file) : reject(new Error("PNG encoding failed")), "image/png");
  });
  return print ? setPrintDensity(file) : file;
}

export async function downloadCard(canvas: HTMLCanvasElement, template: string, print: boolean) {
  const link = document.createElement("a");
  link.download = `quotepost-${template}${print ? "-a4" : ""}-${canvas.width}x${canvas.height}.png`;
  const url = URL.createObjectURL(await png(canvas, print));
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function copyCard(canvas: HTMLCanvasElement, print: boolean) {
  // Start the clipboard operation within the original click, including on Safari.
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png(canvas, print) })]);
}
