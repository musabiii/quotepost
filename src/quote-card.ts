// Adapted from the card renderer in bookquotes. Coordinates use a 1080 × 1350 artboard.
export const QUOTE_CARD_WIDTH = 1080;
export const QUOTE_CARD_HEIGHT = 1350;
const W = QUOTE_CARD_WIDTH;
const H = QUOTE_CARD_HEIGHT;

export const SERIF = '"PT Serif", Georgia, serif';
export const SANS = '"Golos Text", Arial, sans-serif';
export const MONO = '"JetBrains Mono", Consolas, monospace';
export const GARAMOND = '"EB Garamond", Georgia, serif';
export const LORA = '"Lora", Georgia, serif';
const cardFonts = [`700 48px ${SERIF}`, `500 48px ${SANS}`, `400 48px ${MONO}`, `500 48px ${GARAMOND}`, `500 48px ${LORA}`];

type Surface = CanvasRenderingContext2D;
export type CardAssets = { grain: HTMLCanvasElement; rain: HTMLImageElement; horizon: HTMLImageElement };
type TextStyle = {
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  color: string;
  family?: string;
  italic?: boolean;
  weight?: number;
  align?: "left" | "center";
  leading?: number;
  uppercase?: boolean;
  highlight?: "alternating" | "ending";
  rules?: string;
};
export type PageStyle = {
  id: string;
  name: string;
  quote: TextStyle;
  credit: TextStyle;
  quoteRotation?: number;
  monochrome?: boolean;
  background: (context: Surface, assets: CardAssets, vertical: number) => void;
};

function makeGrain() {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  const pixels = context.createImageData(W, H);
  let seed = 219;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < pixels.data.length; i += 4) {
    const tint = random() < .51 ? 20 : 255;
    pixels.data[i] = tint;
    pixels.data[i + 1] = tint;
    pixels.data[i + 2] = tint;
    pixels.data[i + 3] = Math.floor(random() * 47);
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

async function loadImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

export async function quoteCardAssets(): Promise<CardAssets> {
  const [horizon, rain] = await Promise.all([
    loadImage(`${import.meta.env.BASE_URL}images/horizon.webp`),
    loadImage(`${import.meta.env.BASE_URL}images/rain-glass.jpg`),
    ...cardFonts.map(font => document.fonts.load(font, "Цитата Ѣ № 1 · Quote Č — «» … “")),
  ]);
  return { rain, horizon, grain: makeGrain() };
}

function fill(context: Surface, color: string | CanvasGradient) {
  context.fillStyle = color;
  context.fillRect(0, 0, W, H);
}

function grain(context: Surface, assets: CardAssets, amount = .6) {
  context.globalAlpha = amount;
  context.drawImage(assets.grain, 0, 0);
  context.globalAlpha = 1;
}

export function line(context: Surface, x: number, y: number, x2: number, y2: number, color: string, width = 2) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(x2, y2);
  context.stroke();
}

function circle(context: Surface, x: number, y: number, radius: number) {
  const { a, d } = context.getTransform();
  const r = radius * Math.min(a, d);
  context.beginPath();
  context.ellipse(x, y, r / a, r / d, 0, 0, Math.PI * 2);
}

function polygon(context: Surface, points: readonly (readonly [number, number])[], color: string) {
  const [[x, y], ...rest] = points;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(x, y);
  for (const [px, py] of rest) context.lineTo(px, py);
  context.closePath();
  context.fill();
}

function rotateAroundCenter(context: Surface, rotation: number, vertical = 1) {
  const centerY = H * vertical / 2;
  context.translate(W / 2, centerY);
  context.rotate(Math.atan2(vertical * Math.sin(rotation), Math.cos(rotation)));
  context.translate(-W / 2, -centerY);
}

function print(context: Surface, value: string, x: number, y: number, font: string, color: string,
  align: CanvasTextAlign = "left") {
  context.font = font;
  context.fillStyle = color;
  context.textAlign = align;
  context.fillText(value, x, y);
}

const graphemes = new Intl.Segmenter("ru", { granularity: "grapheme" });

function wrap(context: Surface, value: string, width: number, limit: number) {
  const lines: string[] = [];
  let splitWord = false;
  for (const paragraph of value.split("\n")) {
    let row = "";
    const words = paragraph.trim()
      .replace(/(^|\s)([авикосуя]|из|за|на|по|от|до|не|но|для|со) (?=\S)/giu, "$1$2\u00a0")
      .replace(/ (ли|бы|же|ль|б|ж|—)(?=\s|[,.!?]|$)/giu, "\u00a0$1")
      .split(/[ \t]+/);
    for (const word of words) {
      const candidate = row ? row + " " + word : word;
      if (context.measureText(candidate).width <= width) {
        row = candidate;
        continue;
      }
      if (row) lines.push(row);
      if (lines.length > limit) return { lines, splitWord };
      row = "";
      if (context.measureText(word).width <= width) {
        row = word;
        continue;
      }
      splitWord = true;
      for (const { segment: character } of graphemes.segment(word)) {
        if (row && context.measureText(row + character).width > width) {
          lines.push(row);
          if (lines.length > limit) return { lines, splitWord };
          row = "";
        }
        row += character;
      }
    }
    lines.push(row);
    if (lines.length > limit) break;
  }
  return { lines, splitWord };
}

function fitText(context: Surface, value: string, style: TextStyle, minimum: number, centered: boolean) {
  const { family = SERIF, weight = 700, leading = 1.13, align = "left" } = style;
  const text = style.uppercase ? value.toLocaleUpperCase("ru") : value;
  function measure(size: number) {
    const font = `${style.italic ? "italic " : ""}${weight} ${size}px ${family}`;
    const rowHeight = size * leading;
    const maxLines = Math.floor(style.height / rowHeight);
    context.font = font;
    const { lines, splitWord } = wrap(context, text, style.width, maxLines);
    return { font, rowHeight, maxLines, lines, size, fits: !splitWord && lines.length <= maxLines };
  }
  // Find the largest readable size, including for long paragraphs in the gallery.
  let layout = measure(style.size);
  if (!layout.fits) {
    let low = minimum;
    let high = style.size - 1;
    while (low < high) {
      const next = Math.ceil((low + high) / 2);
      const trial = measure(next);
      if (trial.fits) low = next;
      else high = next - 1;
    }
    layout = measure(low);
  }
  const { font, rowHeight, maxLines, lines, size } = layout;
  if (layout.fits && align === "center" && lines.length > 1 && lines.length <= 5 && !text.includes("\n")) {
    // Balance short verses without inserting line breaks into the editor.
    let low = Math.max(style.width / 2, ...text.split(/[ \t]+/).map(word => context.measureText(word).width));
    let high = style.width;
    while (high - low > 2) {
      const width = (high + low) / 2;
      const balanced = wrap(context, text, width, lines.length);
      if (!balanced.splitWord && balanced.lines.length === lines.length) {
        high = width;
        lines.splice(0, lines.length, ...balanced.lines);
      } else low = width;
    }
  }
  const truncated = lines.length > maxLines;
  if (truncated) {
    lines.length = maxLines;
    const last = Array.from(graphemes.segment(lines[maxLines - 1].trimEnd()), item => item.segment);
    while (last.length && context.measureText(last.join("") + "…").width > style.width) last.pop();
    lines[maxLines - 1] = last.join("").trimEnd() + "…";
  }
  const top = centered ? style.y - lines.length * rowHeight / 2 : style.y;
  const paragraphBreak = style.highlight === "ending" ? text.trimEnd().lastIndexOf("\n") : -1;
  const ending = paragraphBreak < 0 ? lines.length - 1
    : Math.min(lines.length - 1, wrap(context, text.slice(0, paragraphBreak).trimEnd(), style.width, maxLines).lines.length);
  lines.forEach((row, i) => {
    const y = top + i * rowHeight;
    if (style.rules && lines.length === 1 && align === "center") {
      const gap = context.measureText(row).width / 2 + 28;
      const middle = y + size * .6;
      if (gap < 380) {
        line(context, style.x - gap - 70, middle, style.x - gap, middle, style.rules, 2.5);
        line(context, style.x + gap, middle, style.x + gap + 70, middle, style.rules, 2.5);
      }
    }
    const accented = row && (style.highlight === "ending" ? i >= ending : style.highlight === "alternating" && i % 3 === 0);
    if (accented) {
      const { x } = style;
      const right = x + context.measureText(row).width;
      const bold = style.highlight === "ending";
      polygon(context, [[x - 14, y + size * (bold ? .1 : .22)], [right + 24, y + size * (bold ? .015 : .16)],
        [right + 15, y + size * (bold ? .94 : .88)], [x - 11, y + size * (bold ? 1.01 : .94)]], bold ? "#d0fa40" : "#caf951");
    }
    print(context, row, style.x, y + size * .87, font,
      accented && style.highlight === "ending" ? "#18200c" : style.color, align);
  });
  return truncated;
}

function leaf(context: Surface, x: number, y: number, length: number, width: number, angle: number) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(0, 0);
  context.bezierCurveTo(length * .38, -width, length * .8, -width * .88, length, 0);
  context.bezierCurveTo(length * .67, width * .67, length * .33, width * .66, 0, 0);
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(0, 0);
  context.quadraticCurveTo(length * .51, -width * .37, length, 0);
  context.stroke();
  context.restore();
}

export const QUOTE_CARD_TEMPLATES: readonly PageStyle[] = [
  {
    id: "horizon",
    name: "Горизонт",
    quote: { x: 540, y: 370, width: 900, height: 384, family: LORA, weight: 500, size: 87, leading: 1.18, color: "#102e48", align: "center" },
    credit: { x: 540, y: 609, width: 850, height: 105, size: 38, weight: 500, color: "#20374b", align: "center", rules: "#cc4d29" },
    background(context, { horizon }, vertical) {
      // Vary the blank paper above the mountains without stretching the sun.
      context.save();
      context.scale(1, 1 / vertical);
      const height = H * vertical;
      const zoom = Math.sqrt(vertical);
      const sceneWidth = Math.max(W, W * zoom);
      const sky = Math.round(height - H * zoom * .46);
      const cut = Math.round(horizon.naturalHeight * .54);
      context.drawImage(horizon, 0, 0, horizon.naturalWidth, cut, 0, 0, W, sky + 1);
      const lake = Math.round(horizon.naturalHeight * (height < W ? .75 : .80));
      const ridgeHeight = Math.round(sceneWidth * (lake - cut) / horizon.naturalWidth);
      const x = (W - sceneWidth) / 2;
      context.drawImage(horizon, 0, cut, horizon.naturalWidth, lake - cut, x, sky, sceneWidth, ridgeHeight + 1);
      const lakeY = sky + ridgeHeight;
      // Keep the boat in proportion on a wide page by compressing the distant shoreline.
      if (height < W) {
        const boat = Math.round(horizon.naturalHeight * .872);
        const boatY = height - 122;
        context.drawImage(horizon, 0, lake, horizon.naturalWidth, boat - lake,
          x, lakeY, sceneWidth, boatY - lakeY + 1);
        context.drawImage(horizon, 0, boat, horizon.naturalWidth, horizon.naturalHeight - boat,
          x, boatY, sceneWidth, height - boatY);
      } else {
        context.drawImage(horizon, 0, lake, horizon.naturalWidth, horizon.naturalHeight - lake,
          x, lakeY, sceneWidth, height - lakeY);
      }
      const mark = `700 ${205 * Math.min(vertical, 1.15)}px ${GARAMOND}`;
      context.font = mark;
      const metrics = context.measureText("“");
      print(context, "“", W / 2, 125 * vertical + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2,
        mark, "#d94b27", "center");
      context.restore();
    },
  },
  {
    id: "paper",
    name: "Поля книги",
    quote: { x: 108, y: 704, width: 856, height: 640, size: 92, color: "#352a1d" },
    credit: { x: 108, y: 1164, width: 856, height: 154, size: 32, color: "#5e422c" },
    background(context, assets) {
      const shade = context.createRadialGradient(640, 565, 80, 540, 640, 880);
      shade.addColorStop(0, "#fbefcc");
      shade.addColorStop(.71, "#ecdbaf");
      shade.addColorStop(1, "#c9ad76");
      fill(context, shade);
      grain(context, assets, .72);
      context.fillStyle = "#543a1c17";
      context.fillRect(0, 0, 30, H);
      line(context, 100, 103, 980, 103, "#856746");
      line(context, 100, 112, 980, 112, "#856746", 1);
      context.fillStyle = "#804029";
      context.fillRect(98, 0, 38, 151);
      context.beginPath();
      context.moveTo(98, 151);
      context.lineTo(117, 168);
      context.lineTo(136, 151);
      context.fill();
      print(context, "«", 104, 379, `700 142px ${SERIF}`, "#804029");
      line(context, 108, 1130, 240, 1130, "#804029", 3);
    },
  },
  {
    id: "rain",
    name: "Ночной кадр",
    quote: { x: 540, y: 676, width: 858, height: 820, size: 92, color: "#fff5d9", align: "center" },
    credit: { x: 540, y: 1104, width: 830, height: 122, size: 32, color: "#d2dec7", align: "center" },
    background(context, { rain }, vertical) {
      const zoom = Math.max(W / rain.naturalWidth, H * vertical / rain.naturalHeight);
      const width = rain.naturalWidth * zoom;
      const height = rain.naturalHeight * zoom / vertical;
      context.drawImage(rain, W - width, (H - height) / 2, width, height);
      const shade = context.createLinearGradient(0, 0, W, H);
      shade.addColorStop(0, "#06181939");
      shade.addColorStop(.55, "#07131655");
      shade.addColorStop(1, "#08191a22");
      fill(context, shade);
      line(context, 84, 108, 996, 108, "#dbe8cd90");
      line(context, 84, 1240, 996, 1240, "#dbe8cd90");
      line(context, 84, 108, 84, 167, "#dbe8cd90");
      line(context, 996, 1181, 996, 1240, "#dbe8cd90");
    },
  },
  {
    id: "poster",
    name: "Плакат",
    quote: { x: 110, y: 665, width: 847, height: 885, size: 118, color: "#19211d", family: SANS, leading: 1.04 },
    credit: { x: 109, y: 1164, width: 853, height: 98, size: 30, color: "#562b20" },
    background(context, assets) {
      fill(context, "#db452c");
      grain(context, assets, .64);
      context.save();
      context.beginPath();
      context.rect(69, 72, 942, 1204);
      context.clip();
      fill(context, "#f5e8cc");
      grain(context, assets);
      context.restore();
      line(context, 106, 120, 977, 120, "#1d211c", 3);
      line(context, 109, 1133, 977, 1133, "#1d211c", 3);
    },
  },
  {
    id: "herbarium",
    name: "Гербарий",
    quote: { x: 111, y: 523, width: 853, height: 581, size: 94, color: "#293b2b", leading: 1.18 },
    credit: { x: 111, y: 1088, width: 555, height: 185, size: 32, color: "#293b2b" },
    background(context, assets) {
      const shade = context.createLinearGradient(0, 0, W, H);
      shade.addColorStop(0, "#e5e8c7");
      shade.addColorStop(1, "#b8c5a1");
      fill(context, shade);
      grain(context, assets, .65);
      context.strokeStyle = "#4a6047";
      context.lineWidth = 1.8;
      context.strokeRect(56, 57, 968, 1236);
      context.save();
      context.translate(1013, 1298);
      context.rotate(.14);
      context.strokeStyle = "#365943";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(0, 0);
      context.bezierCurveTo(-75, -115, -151, -195, -185, -348);
      context.stroke();
      context.fillStyle = "#53734988";
      context.strokeStyle = "#365943cc";
      context.lineWidth = 1.3;
      const leaves = [
        [-65, -99, 158, 28, -1.03], [-78, -125, 210, 41, -2.62], [-110, -176, 124, 27, -.82],
        [-132, -217, 166, 31, -2.48], [-159, -268, 142, 24, -1.22], [-175, -316, 108, 21, -1.83],
      ] as const;
      for (const [x, y, length, width, angle] of leaves) leaf(context, x, y, length, width, angle);
      context.restore();
      context.save();
      context.translate(108, 96);
      context.rotate(.06);
      context.fillStyle = "#beca9e";
      context.fillRect(0, 0, 74, 28);
      context.restore();
      line(context, 111, 1053, 285, 1053, "#52694b", 3);
    },
  },
  {
    id: "index",
    name: "Синий индекс",
    quote: { x: 131, y: 685, width: 818, height: 637, size: 66, color: "#f3f5ff", family: MONO, weight: 400, leading: 1.2 },
    credit: { x: 130, y: 1148, width: 790, height: 100, size: 26, color: "#e7ecff", family: MONO, weight: 400 },
    background(context, assets) {
      fill(context, "#173eaa");
      grain(context, assets, .63);
      for (let x = 85; x < 1020; x += 65) line(context, x, 80, x, 1270, "#d4e4ff26", 1);
      for (let y = 80; y <= 1270; y += 50) line(context, 85, y, 995, y, "#d4e4ff26", 1);
      context.strokeStyle = "#dce8ff99";
      context.lineWidth = 1;
      context.strokeRect(85, 80, 910, 1190);
      context.fillStyle = "#cbdcff";
      context.fillRect(85, 80, 143, 12);
      context.fillRect(852, 1258, 143, 12);
      context.fillStyle = "#163b9f";
      context.fillRect(99, 212, 882, 902);
      grain(context, assets, .45);
      print(context, "“", 120, 354, `400 148px ${MONO}`, "#b7cbff");
      line(context, 129, 1115, 952, 1115, "#d1e0ff");
    },
  },
  {
    id: "light",
    name: "Тёплый свет",
    quote: { x: 540, y: 662, width: 788, height: 815, size: 86, color: "#512c39", align: "center", leading: 1.22 },
    credit: { x: 540, y: 1110, width: 800, height: 151, size: 32, color: "#512c39", align: "center" },
    background(context, assets) {
      const shade = context.createLinearGradient(0, 0, W, H);
      shade.addColorStop(0, "#e7b5af");
      shade.addColorStop(.55, "#efccbd");
      shade.addColorStop(1, "#facfa4");
      fill(context, shade);
      context.save();
      context.beginPath();
      context.moveTo(164, H);
      context.lineTo(164, 630);
      context.bezierCurveTo(164, 119, 924, 98, 924, 623);
      context.lineTo(924, H);
      context.clip();
      const inner = context.createRadialGradient(540, 520, 70, 540, 560, 780);
      inner.addColorStop(0, "#fff3d3");
      inner.addColorStop(1, "#e5977e");
      fill(context, inner);
      context.restore();
      grain(context, assets, .64);
      context.strokeStyle = "#f8e6d9aa";
      context.lineWidth = 2;
      context.strokeRect(62, 66, 956, 1218);
    },
  },
  {
    id: "brutalism",
    name: "Брутализм",
    quote: { x: 80, y: 609, width: 874, height: 790, size: 120, family: SANS, color: "#141610", leading: 1.04, uppercase: true },
    credit: { x: 104, y: 1084, width: 800, height: 89, size: 33, color: "#151710" },
    background(context, assets) {
      fill(context, "#ced872");
      context.fillStyle = "#151710";
      context.fillRect(65, 70, 973, 1199);
      context.fillStyle = "#ecedce";
      context.fillRect(38, 42, 970, 1200);
      grain(context, assets, .54);
      context.strokeStyle = "#151710";
      context.lineWidth = 10;
      context.strokeRect(38, 42, 970, 1200);
      context.fillStyle = "#151710";
      context.fillRect(39, 44, 969, 125);
      print(context, "«", 74, 151, `700 135px ${SANS}`, "#ced872");
      context.fillStyle = "#daeb71";
      context.fillRect(77, 1028, 894, 160);
      context.lineWidth = 7;
      context.strokeRect(77, 1028, 894, 160);
    },
  },
  {
    id: "bauhaus",
    name: "Баухаус",
    quote: { x: 82, y: 665, width: 644, height: 891, size: 103, color: "#172122", family: SANS, leading: 1.08 },
    credit: { x: 82, y: 1138, width: 615, height: 82, size: 30, color: "#192124" },
    background(context, assets) {
      fill(context, "#f1e7d4");
      grain(context, assets, .52);
      context.fillStyle = "#e54933";
      context.fillRect(828, 0, 252, 385);
      context.fillStyle = "#edb738";
      context.fillRect(794, 440, 286, 910);
      context.fillStyle = "#254f91";
      circle(context, 916, 353, 170);
      context.fill();
      polygon(context, [[831, 719], [1080, 964], [831, 1209]], "#e54933");
      context.fillStyle = "#252524";
      context.fillRect(0, 1223, 794, 127);
      line(context, 83, 130, 670, 130, "#1b2428", 7);
    },
  },
  {
    id: "japanese-minimalism",
    name: "Япония",
    quote: { x: 169, y: 788, width: 747, height: 538, size: 84, family: GARAMOND, weight: 500, color: "#302d23", leading: 1.16 },
    credit: { x: 169, y: 1123, width: 830, height: 130, size: 30, color: "#675e4e" },
    background(context, assets) {
      fill(context, "#f2eee2");
      const red = context.createRadialGradient(758, 344, 18, 744, 359, 159);
      red.addColorStop(0, "#be412c");
      red.addColorStop(.85, "#a73829");
      red.addColorStop(1, "#952b20");
      context.fillStyle = red;
      circle(context, 744, 359, 142);
      context.fill();
      grain(context, assets, .57);
      line(context, 130, 515, 130, 1081, "#a39c89", 1);
    },
  },
  {
    id: "constructivism",
    name: "Конструктивизм",
    quote: { x: 132, y: 646, width: 816, height: 562, size: 105, family: SANS, color: "#22251f", leading: 1.05, uppercase: true },
    credit: { x: 73, y: 1259, width: 660, height: 76, size: 28, color: "#272722" },
    quoteRotation: -.16,
    background(context, assets) {
      fill(context, "#e8d5b3");
      polygon(context, [[0, 0], [1080, 0], [1080, 212], [0, 488]], "#c4372c");
      polygon(context, [[0, 1133], [1080, 844], [1080, 929], [0, 1231]], "#272722");
      polygon(context, [[815, 1350], [1080, 1045], [1080, 1350]], "#bd3429");
      context.save();
      rotateAroundCenter(context, -.16);
      context.fillStyle = "#e8d5b3";
      context.fillRect(70, 314, 950, 652);
      line(context, 132, 333, 276, 333, "#c4372c", 11);
      context.restore();
      grain(context, assets, .72);
    },
  },
  {
    id: "swiss",
    name: "Швейцария",
    quote: { x: 334, y: 637, width: 655, height: 845, size: 104, family: SANS, color: "#151819", leading: 1.09 },
    credit: { x: 334, y: 1217, width: 650, height: 112, size: 29, color: "#353636" },
    background(context, assets) {
      fill(context, "#f0f0e9");
      grain(context, assets, .33);
      line(context, 84, 139, 991, 139, "#252525", 2);
      line(context, 84, 1174, 991, 1174, "#252525", 2);
      line(context, 300, 139, 300, 1174, "#b8b8b0", 1);
      context.fillStyle = "#df332e";
      context.fillRect(83, 65, 136, 35);
      print(context, "«", 77, 372, `700 164px ${SANS}`, "#df332e");
    },
  },
  {
    id: "vaporwave",
    name: "Вейпорвейв",
    quote: { x: 540, y: 445, width: 864, height: 600, size: 83, color: "#fff0f8", family: MONO, weight: 400, align: "center", leading: 1.13 },
    credit: { x: 540, y: 1237, width: 830, height: 92, size: 28, color: "#fff1f7", align: "center" },
    background(context, assets) {
      const sky = context.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#211136");
      sky.addColorStop(.57, "#39225d");
      sky.addColorStop(.76, "#6b2b6f");
      sky.addColorStop(1, "#1c1738");
      fill(context, sky);
      context.save();
      circle(context, 540, 984, 228);
      context.clip();
      const sun = context.createLinearGradient(0, 740, 0, 1165);
      sun.addColorStop(0, "#ffd49e");
      sun.addColorStop(.57, "#ff8baf");
      sun.addColorStop(1, "#a946ba");
      fill(context, sun);
      context.fillStyle = "#4a265e";
      for (let y = 923; y < 1220; y += 31) context.fillRect(290, y, 500, 5 + (y - 923) * .045);
      context.restore();
      context.fillStyle = "#25183e";
      context.fillRect(0, 1124, 1080, 226);
      for (let i = -12; i <= 12; i++) line(context, 540 + i * 21, 1125, 540 + i * 143, H, "#6bd7cf80", 2);
      for (const y of [1125, 1143, 1165, 1193, 1231, 1281, 1347]) line(context, 0, y, W, y, "#6bd7cf80", 2);
      grain(context, assets, .5);
    },
  },
  {
    id: "neon-marker",
    name: "Маркер",
    quote: { x: 85, y: 715, width: 880, height: 760, size: 116, family: SANS, color: "#161c16", leading: 1.05, highlight: "alternating" },
    credit: { x: 86, y: 1217, width: 915, height: 106, size: 30, color: "#252f23" },
    background(context, assets) {
      fill(context, "#f2f1e9");
      grain(context, assets, .3);
      line(context, 83, 147, 996, 147, "#232920", 3);
      line(context, 83, 1182, 996, 1182, "#232920", 3);
      print(context, "«", 82, 306, `700 142px ${SANS}`, "#1e261d");
    },
  },
  {
    id: "first-step",
    name: "Первый шаг",
    quote: { x: 85, y: 627, width: 869, height: 744, size: 140, family: SANS, color: "#f8f6e8", leading: 1.04, uppercase: true, highlight: "ending" },
    credit: { x: 85, y: 1138, width: 755, height: 130, size: 31, color: "#f8f6e8" },
    background(context, assets) {
      const asphalt = context.createLinearGradient(0, 0, W, H);
      asphalt.addColorStop(0, "#292d29");
      asphalt.addColorStop(.51, "#181c19");
      asphalt.addColorStop(1, "#0f1311");
      fill(context, asphalt);
      grain(context, assets, .64);
      for (let i = 0; i < 8; i++) {
        const x = -155 + i * 142;
        line(context, x, H, x + 486, 970, i % 3 === 0 ? "#c8d6a64f" : "#b9c3ac24", i % 3 === 0 ? 4 : 2);
      }
      context.strokeStyle = "#f4f4d75c";
      context.lineWidth = 2;
      context.strokeRect(54, 55, 972, 1239);
      context.fillStyle = "#d0fa40";
      context.fillRect(54, 55, 208, 12);
      context.fillRect(944, 1137, 52, 5);
      context.fillRect(963, 1151, 33, 5);
      polygon(context, [[878, 158], [917, 119], [889, 119], [889, 107], [939, 107], [939, 157], [927, 157], [927, 129], [888, 168]], "#d0fa40");
      print(context, "«", 87, 180, `700 105px ${SANS}`, "#d0fa40");
      line(context, 83, 217, 996, 217, "#aeb4a676");
      line(context, 84, 1087, 996, 1087, "#aeb4a676");
    },
  },
  {
    id: "focus",
    name: "Фокус",
    quote: { x: 540, y: 648, width: 720, height: 465, size: 88, family: MONO, weight: 400, align: "center", color: "#103765" },
    credit: { x: 540, y: 1203, width: 805, height: 118, size: 29, color: "#103765", align: "center" },
    background(context, assets) {
      fill(context, "#e1ebfb");
      grain(context, assets, .29);
      context.strokeStyle = "#204e85";
      context.lineWidth = 3;
      context.strokeRect(87, 201, 905, 903);
      for (let i = 1; i <= 5; i++) {
        line(context, 87 + i * 151, 201, 87 + i * 151, 1104, "#204e8535", 1);
        line(context, 87, 201 + i * 151, 992, 201 + i * 151, "#204e8535", 1);
      }
      context.fillStyle = "#e1ebfb";
      context.fillRect(145, 410, 789, 487);
    },
  },
  {
    id: "time",
    name: "Время",
    quote: { x: 95, y: 774, width: 837, height: 596, size: 103, family: GARAMOND, weight: 500, color: "#3d314b", leading: 1.08 },
    credit: { x: 95, y: 1203, width: 835, height: 118, size: 29, color: "#3d314b" },
    background(context, assets, vertical) {
      fill(context, "#e1ddd2");
      grain(context, assets, .53);
      context.strokeStyle = "#433c5966";
      context.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        circle(context, 787, 296, 73 + i * 20);
        context.stroke();
      }
      line(context, 787, 296, 787 + 99 * Math.min(1, vertical), 296 - 99 * Math.min(1, 1 / vertical), "#672f41", 4);
    },
  },
];

export function drawQuoteCard(canvas: HTMLCanvasElement, template: PageStyle, text: string, credit: string, assets: CardAssets) {
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("Canvas is unavailable");
  const scale = canvas.width / W;
  const vertical = canvas.height / H / scale;
  context.textBaseline = "alphabetic";
  context.setTransform(scale, 0, 0, scale * vertical, 0, 0);
  context.save();
  if (template.monochrome) {
    fill(context, "#fff");
    context.strokeStyle = context.fillStyle = "#000";
  }
  template.background(context, assets, vertical);
  context.restore();
  context.setTransform(scale, 0, 0, scale, 0, 0);
  const fitHeight = (style: TextStyle) => ({ ...style, y: style.y * vertical, height: style.height * vertical });
  context.save();
  if (template.quoteRotation) rotateAroundCenter(context, template.quoteRotation, vertical);
  const quote = fitHeight(template.quote);
  const author = fitHeight(template.credit);
  const landscape = canvas.width > canvas.height;
  if (template.id === "horizon") {
    if (landscape) {
      // The mountain ridge starts higher on a horizontal sheet.
      Object.assign(quote, { y: 180, height: 170, size: 66 });
      Object.assign(author, { y: 270, height: 58, size: 28 });
    } else if (vertical < 1) {
      quote.y -= 6;
      quote.height -= 27;
      author.y -= 24;
      author.height -= 12;
    } else if (vertical > 1) {
      const extra = (vertical - 1) / (1920 / H - 1);
      quote.size += Math.round(12 * extra);
      quote.height += 120 * extra;
      quote.y += 60 * extra;
      author.y += 120 * extra;
      author.size += Math.round(6 * extra);
    }
    if (!credit) {
      quote.y += author.height / 2;
      quote.height += author.height;
    }
  }
  const quoteClipped = fitText(context, text, quote, landscape ? 18 : 26, true);
  context.restore();
  const creditClipped = !!credit && fitText(context, credit, { family: SANS, weight: 600, ...author }, landscape ? 16 : 20, false);
  // Color emoji fonts can ignore fillStyle. Skip the full-page readback for ordinary text.
  if (template.monochrome && /[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u20E3]/u.test(text + credit)) {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = image.data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === pixels[i + 1] && pixels[i] === pixels[i + 2]) continue;
      const gray = Math.round(pixels[i] * .299 + pixels[i + 1] * .587 + pixels[i + 2] * .114);
      pixels[i] = pixels[i + 1] = pixels[i + 2] = gray;
    }
    context.putImageData(image, 0, 0);
  }
  return { quoteClipped, creditClipped };
}
