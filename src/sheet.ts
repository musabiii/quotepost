import { type CardAssets, type PageStyle, drawQuoteCard } from "./quote-card";

export const sizes = [
  { parts: 1, name: "Весь лист" },
  { parts: 2, name: "Половина" },
  { parts: 4, name: "Четверть" },
] as const;

export type Parts = typeof sizes[number]["parts"];
export type Position = 0 | 1 | 2 | 3 | "all";

export function sheetLayout(width: number, height: number, parts: Parts) {
  // Bisect the longer edge first, so each half has A5 proportions.
  const columns = parts === 4 || (parts === 2 && width > height) ? 2 : 1;
  const rows = parts / columns;
  const positions = parts === 4 ? ["Сверху слева", "Сверху справа", "Снизу слева", "Снизу справа"]
    : columns === 2 ? ["Слева", "Справа"] : ["Сверху", "Снизу"];
  return { width: width / columns, height: height / rows, columns, rows, parts, positions };
}

export function drawSheet(canvas: HTMLCanvasElement, template: PageStyle, text: string, author: string,
  assets: CardAssets, layout: ReturnType<typeof sheetLayout>, position: Position) {
  if (layout.parts === 1) return drawQuoteCard(canvas, template, text, author, assets);

  // Typeset once at the final print resolution. Half sheets change the text orientation.
  const tile = document.createElement("canvas");
  tile.width = layout.width;
  tile.height = layout.height;
  const result = drawQuoteCard(tile, template, text, author, assets);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas is unavailable");
  context.resetTransform();
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < layout.parts; i++) {
    if (position === "all" || position === i) {
      context.drawImage(tile, (i % layout.columns) * tile.width, Math.floor(i / layout.columns) * tile.height);
    }
  }
  tile.width = 0;
  return result;
}

// Reducing an entire 300 dpi sheet to a phone screen in one step can lose thin
// horizontal rules. Halve it in stages, keeping the full canvas for print and PNG.
export function scalePreview(source: HTMLCanvasElement, screen: HTMLCanvasElement) {
  const width = Math.round(source.clientWidth * window.devicePixelRatio);
  if (!width || width * 2 >= source.width) {
    screen.hidden = true;
    return;
  }
  screen.hidden = false;
  screen.width = width;
  screen.height = Math.round(width * source.height / source.width);
  const buffer = document.createElement("canvas");
  let w = buffer.width = source.width / 2;
  let h = buffer.height = source.height / 2;
  const ctx = buffer.getContext("2d")!;
  ctx.drawImage(source, 0, 0, w, h);
  while (w > width * 2) {
    const nextW = Math.round(w / 2);
    const nextH = Math.round(h / 2);
    ctx.drawImage(buffer, 0, 0, w, h, 0, 0, nextW, nextH);
    w = nextW;
    h = nextH;
  }
  screen.getContext("2d")!.drawImage(buffer, 0, 0, w, h, 0, 0, screen.width, screen.height);
  buffer.width = 0;
}
