// Original black ink ornaments in the same 1080 × 1350 coordinates as the templates.
type Pen = CanvasRenderingContext2D;

function stroke(ctx: Pen, path: string, width: number) {
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}

function mirrored(ctx: Pen, draw: () => void) {
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) {
      ctx.translate(0, 1350);
      ctx.scale(1, -1);
    }
    draw();
    ctx.restore();
  }
}

export function tide(ctx: Pen, vertical: number) {
  ctx.save();
  ctx.translate(746, 1098);
  ctx.scale(Math.min(1, vertical), Math.min(1, 1 / vertical));
  ctx.beginPath();
  ctx.arc(0, 0, 144, 0, 2 * Math.PI);
  ctx.fill();
  ctx.restore();

  for (const [x, y, scale] of [[255, 961, .56], [409, 914, .92], [505, 983, .45]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fill(new Path2D("M-88 -19 Q-32 -22 0 7 Q35 -35 91 -26 Q37 -21 0 23 Q-36 -10 -88 -19Z"));
    ctx.restore();
  }

  // Each pair of curves makes one tapered line of the woodcut.
  const wave = (x: number, row: number) => {
    const t = row / 15;
    return 1090 + row * 10.1 + (1 - t) *
      (39 * Math.sin(x / 88 + row * .12) + 18 * Math.sin(x / 47 - row * .07));
  };
  ctx.beginPath();
  ctx.moveTo(72, 1260);
  for (let x = 72; x <= 1008; x += 3) ctx.lineTo(x, wave(x, 0) - 5);
  ctx.lineTo(1008, 1260);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.fillStyle = "#000";
  for (let r = 0; r <= 15; r++) {
    ctx.beginPath();
    for (let x = 72; x <= 1008; x += 3) ctx.lineTo(x, wave(x, r));
    for (let x = 1008; x >= 72; x -= 3) {
      const thickness = 3 + (1 - r / 16) * (4 + 3 * Math.cos(x / 61 - r * .3));
      ctx.lineTo(x, wave(x, r) + thickness);
    }
    ctx.fill();
  }
}

export function deco(ctx: Pen) {
  mirrored(ctx, () => {
    for (const side of [1, -1]) {
      ctx.save();
      if (side < 0) {
        ctx.translate(1080, 0);
        ctx.scale(-1, 1);
      }
      stroke(ctx, "M72 675V172H116V128H160V84H540", 5);
      stroke(ctx, "M88 675V188H132V144H176V100H540", 2);
      stroke(ctx, "M104 455V204H148V160H192V116H370", 3);
      ctx.fill(new Path2D("M72 84H136L72 148Z M104 222L114 265L104 308L94 265Z"));
      ctx.restore();
    }
    ctx.save();
    ctx.translate(540, 254);
    for (let i = -10; i <= 10; i++) {
      ctx.save();
      ctx.rotate(i * .136);
      const length = i % 2 ? 104 : 132;
      ctx.fill(new Path2D(`M0 -9 L-5 -${length - 12} L0 -${length} L5 -${length - 12}Z`));
      ctx.restore();
    }
    ctx.fill(new Path2D("M-215 0H-20L0 -16L20 0H215L20 5L0 21L-20 5Z"));
    ctx.restore();
  });
}

export function letter(ctx: Pen) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.setLineDash([12, 14]);
  stroke(ctx, "M93 158C246 60 313 360 514 269C637 214 485 101 456 187C427 286 657 295 774 202", 4);
  ctx.setLineDash([]);
  stroke(ctx, "M730 173L956 80L870 286L819 221L773 251L781 190Z M781 190L956 80L797 196L773 251M797 196L819 221", 5);
  ctx.fill(new Path2D("M797 196L956 80L781 190L773 251Z"));
  ctx.fill(new Path2D("M266 1210Q490 1165 815 1200Q491 1188 266 1210 M355 1222Q490 1195 633 1210Z"));
}

function star(ctx: Pen, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 50, size / 50);
  ctx.fill(new Path2D("M0 -50Q3 -3 38 0Q3 3 0 50Q-3 3 -38 0Q-3 -3 0 -50Z"));
  ctx.restore();
}

export function orbit(ctx: Pen, vertical: number) {
  for (const [x, y, r] of [[129, 128, 39], [188, 171, 15], [878, 131, 18], [939, 93, 34],
    [182, 1026, 43], [242, 983, 17], [325, 1172, 19], [850, 1179, 36], [925, 1135, 15]]) {
    star(ctx, x, y, r);
  }
  ctx.translate(540, 1080);
  ctx.scale(Math.min(1, vertical), Math.min(1, 1 / vertical));
  ctx.rotate(-.29);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(0, 0, 263, 49, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 142, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let y = -140; y <= 160; y += 14) {
    stroke(ctx, `M-163 ${y}Q0 ${y + 60} 163 ${y}`, 2 + (y + 140) / 31);
  }
  ctx.restore();
  for (const [color, width] of [["#fff", 25], ["#000", 12]] as const) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 263, 49, 0, .24, Math.PI - .24);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function flower(ctx: Pen, x: number, y: number, angle: number, size: number, vertical: number) {
  ctx.save();
  ctx.translate(x, y);
  const radius = size * Math.min(1, vertical * 1.2);
  ctx.scale(radius, radius / vertical);
  ctx.rotate(angle);
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 9; i++) {
    ctx.rotate(2 * Math.PI / 9);
    const length = 57 + 6 * Math.sin(i * 12.3);
    const petal = new Path2D(`M-5 0Q-34 -${length} -8 -${length}Q3 -${length - 5} 10 -${length}Q30 -${length} 4 0Z`);
    ctx.fill(petal);
    ctx.lineWidth = 2.8;
    ctx.stroke(petal);
    stroke(ctx, "M0 0L-6 -36M1 -4L5 -25", 1.8);
  }
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.restore();
}

export function meadow(ctx: Pen, vertical: number) {
  ctx.lineCap = "round";
  for (const [x, y, bend, scale] of [[152, 1080, 68, .68], [280, 1146, -29, .45], [406, 1026, -64, .94],
    [531, 1126, -34, .58], [660, 1084, 20, .64], [796, 1012, -48, .9], [925, 1114, -61, .54]]) {
    const root = x + bend;
    stroke(ctx, `M${root} 1255Q${x - bend / 3} 1176 ${x} ${y}`, 3.8);
    flower(ctx, x, y, bend * .01, scale, vertical);
  }
  for (let i = 0; i < 31; i++) {
    const x = 117 + 28 * i;
    const h = 42 + (i * 43) % 70;
    const d = 48 * Math.sin(i * 17);
    ctx.fill(new Path2D(`M${x} 1257q${d / 3} -${h * .56} ${d} -${h}q${-d * .8} ${h * .37} ${-d} ${h}Z`));
  }
  ctx.translate(732, 153);
  ctx.scale(Math.min(1, vertical), Math.min(1, 1 / vertical));
  ctx.rotate(-.4);
  ctx.fill(new Path2D("M0 3C-102 -93 -59 -7 -28 -2C-66 26 -6 40 0 7C15 61 74 9 33 -3C118 -85 19 -67 0 3Z"));
  stroke(ctx, "M0 4Q1 -24 9 -34M0 1Q-6 -25 -16 -29", 2.5);
}

export function rhythm(ctx: Pen) {
  // Nested quarter circles connect the stripe at the top to the side of the poster.
  for (let i = 0; i < 8; i++) {
    const r = 55 + i * 19;
    ctx.beginPath();
    ctx.moveTo(88, 286 - r);
    ctx.lineTo(793, 286 - r);
    ctx.arc(793, 286, r, -Math.PI / 2, 0);
    ctx.lineTo(793 + r, 1045);
    ctx.arc(793, 1045, r, 0, Math.PI / 2);
    ctx.lineTo(705, 1045 + r);
    ctx.lineWidth = 4 + i * 1.55;
    ctx.stroke();
  }
  ctx.fill(new Path2D("M688 1064L590 1166L688 1268Z"));
}
