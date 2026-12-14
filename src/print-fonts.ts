import { GARAMOND, LORA, MONO, SANS, SERIF, type PageStyle } from "./quote-card";

const displayFonts = {
  "Lobster": { family: '"Lobster", cursive', weight: 400, size: 103, leading: 1.24 },
  "Yeseva One": { family: '"Yeseva One", serif', weight: 400, size: 80, leading: 1.18 },
  "Marck Script": { family: '"Marck Script", cursive', weight: 400, size: 106, leading: 1.16 },
  "Russo One": { family: '"Russo One", sans-serif', weight: 400, size: 89, leading: 1.12 },
  "Cormorant Garamond": { family: '"Cormorant Garamond", serif', weight: 600, size: 109, leading: 1.12, italic: true },
  "Oswald": { family: '"Oswald", sans-serif', weight: 600, size: 126, leading: 1.23 },
};

export const printFonts = {
  ...displayFonts,
  "Lora": { family: LORA, weight: 500, size: 94, leading: 1.21 },
  "Golos Text": { family: SANS, weight: 700, size: 106, leading: 1.09 },
  "EB Garamond": { family: GARAMOND, weight: 500, size: 101, leading: 1.13 },
  "JetBrains Mono": { family: MONO, weight: 400, size: 67, leading: 1.3 },
  "PT Serif": { family: SERIF, weight: 700, size: 92, leading: 1.16 },
};

export type FontName = keyof typeof printFonts;
export const fontNames = Object.keys(printFonts) as FontName[];

export async function loadPrintFonts() {
  const sample = "Цитата Ѣ № 1 · Quote Č — «» … “";
  await Promise.all(Object.values(displayFonts).map(async face => {
    const italic = "italic" in face && face.italic ? "italic " : "";
    const loaded = await document.fonts.load(`${italic}${face.weight} 48px ${face.family}`, sample);
    if (!loaded.length) throw new Error(`Missing font: ${face.family}`);
  }));
}

export function templateFont(template: PageStyle) {
  return fontNames.find(name => printFonts[name].family === template.quote.family)!;
}

export function withFont(template: PageStyle, name?: FontName): PageStyle {
  if (!name || name === templateFont(template)) return template;
  // A script font needs its own case and line spacing, even on a poster.
  return {
    ...template,
    quote: { ...template.quote, uppercase: false, italic: false, ...printFonts[name] },
  };
}
