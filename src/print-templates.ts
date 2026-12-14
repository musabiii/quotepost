import { GARAMOND, LORA, MONO, SANS, SERIF, line, type PageStyle } from "./quote-card";
import { printFonts } from "./print-fonts";
import { deco, letter, meadow, orbit, rhythm, tide } from "./print-illustrations";

type Pen = CanvasRenderingContext2D;
const ink = "#000";
const centered = { x: 540, width: 820, align: "center", color: ink } as const;

function ornament(ctx: Pen, y: number) {
  line(ctx, 342, y, 489, y, ink);
  line(ctx, 591, y, 738, y, ink);
  for (const offset of [-28, 0, 28]) {
    const radius = offset ? 5 : 11;
    ctx.save();
    ctx.translate(540 + offset, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
    ctx.restore();
  }
}

function mountains(ctx: Pen, vertical: number) {
  // Draw the sun in unscaled coordinates so it stays round on both A5 orientations.
  ctx.save();
  ctx.scale(1, 1 / vertical);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(740, 1030 * vertical, 89 * Math.min(1, vertical), 0, 2 * Math.PI);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#fff";
  ctx.lineWidth = 3;
  const ridges = [
    [1096, 1055, 1070, 990, 1026, 960, 1020, 1055, 1022, 1086, 1045, 1000, 1040],
    [1073, 1128, 1098, 1152, 1112, 1146, 1110, 1084, 1106, 1035, 1074, 1054, 1098],
    [1120, 1152, 1182, 1167, 1206, 1190, 1218, 1172, 1154, 1170, 1128, 1146, 1103],
  ];
  for (const ridge of ridges) {
    ctx.beginPath();
    ctx.moveTo(90, ridge[0]);
    ridge.forEach((y, i) => { if (i) ctx.lineTo(90 + i * 75, y); });
    ctx.lineTo(990, 1242);
    ctx.lineTo(90, 1242);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  for (const [x, base, size] of [[121, 1133, 103], [166, 1150, 159], [202, 1165, 91], [887, 1155, 88], [928, 1140, 120], [960, 1120, 64]]) {
    line(ctx, x, base - size, x, base, ink, 3);
    for (let j = 1; j <= 7; j++) {
      const y = base - size + j * size / 10;
      const span = size * (.03 + .024 * j);
      line(ctx, x, y, x + span, y + span * .9, ink, 3);
      line(ctx, x, y, x - span, y + span * .9, ink, 3);
    }
  }
}

function sprig(ctx: Pen) {
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(174, 4, 280, -155);
  ctx.stroke();
  for (const [x, y, direction, length] of [
    [37, -2, -2.04, 75], [61, -6, .35, 83], [98, -17, -1.78, 99], [130, -30, .1, 95],
    [165, -49, -1.46, 90], [193, -68, -.15, 103], [222, -89, -1.3, 76], [251, -120, -.3, 84], [270, -140, -.98, 76],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(direction);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * .28, -19, length * .67, -21, length, 0);
    ctx.bezierCurveTo(length * .73, 14, length * .32, 19, 0, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(length * .35, -4, length * .82, 0);
    ctx.stroke();
    ctx.restore();
  }
}

export const inkTemplates: readonly PageStyle[] = [
  {
    id: "tide", name: "Прибой", monochrome: true,
    quote: { ...centered, ...printFonts.Lobster, y: 425, width: 864, height: 590 },
    credit: { ...centered, y: 745, height: 112, size: 37, weight: 500, rules: ink },
    background(ctx, _assets, vertical) { tide(ctx, vertical); },
  },
  {
    id: "deco", name: "Ар-деко", monochrome: true,
    quote: { ...centered, ...printFonts["Yeseva One"], y: 596, width: 762, height: 543 },
    credit: { ...centered, y: 918, height: 110, size: 37, weight: 500, uppercase: true },
    background: deco,
  },
  {
    id: "letter", name: "Письмо", monochrome: true,
    quote: { ...centered, ...printFonts["Marck Script"], y: 648, width: 860, height: 581 },
    credit: { ...centered, ...printFonts["Marck Script"], y: 1012, height: 138, size: 65 },
    background: letter,
  },
  {
    id: "orbit", name: "Орбита", monochrome: true,
    quote: { ...centered, ...printFonts["Russo One"], y: 467, width: 850, height: 510 },
    credit: { ...centered, y: 765, height: 102, size: 39, family: MONO, weight: 400 },
    background(ctx, _assets, vertical) { orbit(ctx, vertical); },
  },
  {
    id: "meadow", name: "Луг", monochrome: true,
    quote: { ...centered, ...printFonts["Cormorant Garamond"], y: 482, width: 849, height: 506 },
    credit: { ...centered, y: 792, height: 116, size: 47, family: GARAMOND, weight: 600, rules: ink },
    background(ctx, _assets, vertical) { meadow(ctx, vertical); },
  },
  {
    id: "rhythm", name: "Ритм", monochrome: true,
    quote: { ...printFonts.Oswald, x: 90, y: 661, width: 703, height: 737, uppercase: true, color: ink },
    credit: { x: 93, y: 1110, width: 450, height: 131, family: MONO, weight: 400, size: 36, color: ink },
    background: rhythm,
  },
  {
    id: "classic", name: "Классика", monochrome: true,
    quote: { ...centered, y: 587, height: 674, size: 94, family: LORA, weight: 500, leading: 1.21 },
    credit: { ...centered, y: 989, height: 135, size: 40, weight: 500, rules: ink },
    background(ctx) {
      ctx.lineWidth = 4;
      ctx.strokeRect(70, 76, 940, 1198);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(83, 89, 914, 1172);
      ornament(ctx, 185);
      ornament(ctx, 1165);
    },
  },
  {
    id: "peaks", name: "Вершины", monochrome: true,
    quote: { ...centered, y: 415, width: 878, height: 578, size: 97, family: GARAMOND, weight: 600, leading: 1.12 },
    credit: { ...centered, y: 759, height: 126, size: 36, weight: 500, rules: ink },
    background(ctx, _assets, vertical) { mountains(ctx, vertical); },
  },
  {
    id: "accent", name: "Акцент", monochrome: true,
    quote: { x: 108, y: 644, width: 864, height: 720, size: 106, family: SANS, leading: 1.09, color: ink },
    credit: { x: 108, y: 1114, width: 864, height: 135, size: 39, color: ink },
    background(ctx, _assets, vertical) {
      ctx.scale(1, 1 / vertical);
      ctx.font = `700 ${226 * Math.min(1, vertical)}px ${SERIF}`;
      ctx.textAlign = "left";
      ctx.fillStyle = ink;
      ctx.fillText("“", 98, 126 * vertical + ctx.measureText("“").actualBoundingBoxAscent);
      line(ctx, 108, 1060 * vertical, 255, 1060 * vertical, ink, 8);
    },
  },
  {
    id: "sprig", name: "Ботаника", monochrome: true,
    quote: { ...centered, y: 577, height: 574, size: 101, family: GARAMOND, weight: 500, leading: 1.13 },
    credit: { ...centered, y: 917, height: 120, size: 40, weight: 500 },
    background(ctx) {
      ctx.save();
      ctx.translate(136, 102);
      ctx.scale(1, -1);
      sprig(ctx);
      ctx.restore();
      ctx.translate(944, 1248);
      ctx.scale(-1, 1);
      sprig(ctx);
    },
  },
  {
    id: "typewriter", name: "Машинка", monochrome: true,
    quote: { x: 124, y: 600, width: 832, height: 755, size: 67, family: MONO, weight: 400, leading: 1.3, color: ink },
    credit: { x: 124, y: 1107, width: 832, height: 118, family: MONO, size: 32, weight: 400, color: ink },
    background(ctx) {
      ctx.setLineDash([16, 11]);
      line(ctx, 114, 139, 966, 139, ink, 3);
      line(ctx, 114, 1038, 966, 1038, ink, 3);
      for (let i = 0; i < 21; i++) {
        for (const x of [65, 1015]) {
          ctx.beginPath();
          ctx.arc(x, 105 + i * 57, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
  {
    id: "bill", name: "Афиша", monochrome: true,
    quote: { x: 95, y: 608, width: 890, height: 846, size: 126, family: SANS, uppercase: true, leading: 1.05, color: ink },
    credit: { x: 95, y: 1130, width: 890, height: 116, size: 37, color: ink },
    background(ctx) {
      line(ctx, 95, 116, 985, 116, ink, 16);
      line(ctx, 95, 1073, 985, 1073, ink, 4);
    },
  },
];
