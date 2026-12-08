import { easeOutQuart, lerp, lerpColor, rgba } from "../engine/math";

export const ENGINE_COLORS = {
  bg: "#070B14",
  bgAlt: "#0B1120",
  card: "#1E293B",
  cardAlt: "#162032",
  border: "#334155",
  textBright: "#F8FAFC",
  textDim: "#CBD5E1",
  textMuted: "#94A3B8",
  gridDot: "#17233C",
  blue: "#38BDF8",
  green: "#22C55E",
  yellow: "#FACC15",
  purple: "#A855F7",
  red: "#EF4444",
  orange: "#F97316",
  cyan: "#06B6D4",
  pink: "#EC4899",
  glowYellow: "#854D0E",
};

export interface Hitbox {
  shape: "circle" | "rect";
  geom: [number, number, number] | [number, number, number, number];
  kind: "graph_node" | "heap_node" | "msg_card" | "trie_node";
  payload: unknown;
  title: string;
  lines: string[];
}

export interface ShockwaveSpec {
  pos: [number, number];
  t: number;
  color: string;
}

export interface LegendItem {
  color: string;
  label: string;
  isLine?: boolean;
}

export function drawDotGrid(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  panX = 0,
  panY = 0,
  zoom = 1
): void {
  const spacing = 28 * zoom;
  if (spacing < 8) return;
  const offX = ((panX % spacing) + spacing) % spacing;
  const offY = ((panY % spacing) + spacing) % spacing;

  ctx.fillStyle = ENGINE_COLORS.gridDot;
  for (let x = offX + 14; x < w + spacing; x += spacing) {
    for (let y = offY + 14; y < h + spacing; y += spacing) {
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
}

export function drawGlowRings(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  rings = 3,
  alpha = 1
): void {
  ctx.save();
  for (let i = rings; i >= 1; i--) {
    const r = radius + i * 5.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(color, alpha * (0.14 + 0.28 / i));
    ctx.lineWidth = Math.max(0.8, 2.2 / i);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  halo = true,
  alpha = 1
): void {
  ctx.save();
  if (halo) {
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(color, alpha * 0.55);
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius * 2.8);
    grad.addColorStop(0, rgba(color, alpha * 0.5));
    grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = rgba(color, alpha);
  ctx.strokeStyle = rgba("#FFFFFF", alpha * 0.9);
  ctx.lineWidth = 1;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawCometBeam(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  prog: number,
  color: string,
  width = 3,
  headR = 5,
  trailLen = 0.28
): void {
  const p = Math.max(0, Math.min(1, prog));
  if (p <= 0) return;

  const px = lerp(x1, x2, p);
  const py = lerp(y1, y2, p);

  ctx.save();
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(px, py);
  ctx.strokeStyle = rgba(color, 0.35);
  ctx.lineWidth = width * 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(px, py);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();

  for (const k of [3, 2, 1]) {
    const tSub = Math.max(0, p - k * (trailLen / 3.5));
    if (tSub > 0) {
      const tx = lerp(x1, x2, tSub);
      const ty = lerp(y1, y2, tSub);
      const fade = Math.max(0.18, 1 - k * 0.26);
      const tr = Math.max(1.6, headR * (1 - k * 0.2));
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, Math.PI * 2);
      ctx.fillStyle = rgba(color, fade);
      ctx.fill();
    }
  }

  drawParticle(ctx, px, py, headR, color, true);
  ctx.restore();
}

export function drawShockwaves(
  ctx: CanvasRenderingContext2D,
  shockwaves: ShockwaveSpec[],
  echo = true
): void {
  if (!shockwaves.length) return;
  ctx.save();
  for (const wave of shockwaves) {
    const wt = Math.max(0, Math.min(1, wave.t));
    const [x, y] = wave.pos;
    const eased = easeOutQuart(wt);
    const r = 20 + eased * 56;
    const lw = Math.max(0.6, 3.4 * (1 - wt));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(wave.color, Math.max(0, 1 - wt * 0.92));
    ctx.lineWidth = lw;
    ctx.stroke();

    if (echo && wt > 0.16 && wt < 0.96) {
      const et = (wt - 0.16) / 0.8;
      const er = 18 + easeOutQuart(et) * 44;
      const ew = Math.max(0.5, 2 * (1 - et));
      ctx.beginPath();
      ctx.arc(x, y, er, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(wave.color, Math.max(0, 0.72 * (1 - et)));
      ctx.lineWidth = ew;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawFloatingBadge(
  ctx: CanvasRenderingContext2D,
  w: number,
  x: number,
  y: number,
  text: string,
  bgCol: string,
  fgCol = "#FFFFFF",
  borderCol?: string,
  fontSize = 11
): void {
  ctx.save();
  ctx.font = `700 ${fontSize}px "JetBrains Mono", Consolas, monospace`;
  const cap = Math.max(180, w - 48);
  let disp = text;
  while (disp.length > 14 && ctx.measureText(disp).width + 24 > cap) {
    disp = disp.slice(0, -4) + "…";
  }
  const tw = ctx.measureText(disp).width;
  const bw = Math.min(cap, tw + 24);
  const bh = 26;
  const cx = Math.max(bw / 2 + 12, Math.min(w - bw / 2 - 12, x));

  ctx.shadowColor = rgba(borderCol || bgCol, 0.35);
  ctx.shadowBlur = 12;
  drawRoundedRect(ctx, cx - bw / 2, y - bh / 2, bw, bh, 11);
  ctx.fillStyle = bgCol;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = borderCol || bgCol;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = fgCol;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(disp, cx, y + 0.5);
  ctx.restore();
}

export function measureLegendSize(
  ctx: CanvasRenderingContext2D,
  items: LegendItem[]
): { width: number; height: number; itemH: number } {
  ctx.save();
  ctx.font = `500 11.5px "Inter", "Segoe UI", sans-serif`;
  let maxW = 120;
  for (const item of items) {
    maxW = Math.max(maxW, ctx.measureText(item.label).width);
  }
  ctx.restore();
  const itemH = 21;
  return {
    width: Math.max(195, maxW + 48),
    height: 28 + items.length * itemH + 8,
    itemH,
  };
}

export function drawLegend(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  items: LegendItem[]
): void {
  const { width: boxW, height: boxH, itemH } = measureLegendSize(ctx, items);
  const bx = Math.max(12, w - boxW - 14);
  const by = Math.max(12, h - boxH - 12);

  ctx.save();
  drawRoundedRect(ctx, bx, by, boxW, boxH, 10);
  ctx.fillStyle = "rgba(15, 23, 42, 0.86)";
  ctx.fill();
  ctx.strokeStyle = ENGINE_COLORS.border;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.font = `700 10px "JetBrains Mono", Consolas, monospace`;
  ctx.fillStyle = ENGINE_COLORS.textMuted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("LEGEND", bx + 12, by + 14);

  ctx.font = `500 11.5px "Inter", "Segoe UI", sans-serif`;
  items.forEach((item, i) => {
    const iy = by + 32 + i * itemH;
    if (item.isLine || item.label.includes("Edge") || item.label.includes("Pointer")) {
      ctx.beginPath();
      ctx.moveTo(bx + 11, iy);
      ctx.lineTo(bx + 24, iy);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(bx + 17, iy, 4.8, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.fill();
    }
    ctx.fillStyle = ENGINE_COLORS.textBright;
    ctx.fillText(item.label, bx + 32, iy);
  });
  ctx.restore();
}

export function findHitbox(hitboxes: Hitbox[], x: number, y: number): Hitbox | null {
  for (let i = hitboxes.length - 1; i >= 0; i--) {
    const hb = hitboxes[i];
    if (hb.shape === "circle") {
      const [cx, cy, r] = hb.geom as [number, number, number];
      if ((x - cx) ** 2 + (y - cy) ** 2 <= (r + 5) ** 2) {
        return hb;
      }
    } else {
      const [x1, y1, x2, y2] = hb.geom as [number, number, number, number];
      if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
        return hb;
      }
    }
  }
  return null;
}

export function drawTooltip(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mx: number,
  my: number,
  hb: Hitbox
): void {
  ctx.save();
  const titleFont = `700 12px "Inter", "Segoe UI", sans-serif`;
  const lineFont = `400 11px "Inter", "Segoe UI", sans-serif`;

  ctx.font = titleFont;
  let maxTextW = ctx.measureText(hb.title).width;
  ctx.font = lineFont;
  for (const ln of hb.lines) {
    maxTextW = Math.max(maxTextW, ctx.measureText(ln).width);
  }

  const tw = Math.min(340, Math.max(190, maxTextW + 28));
  const wrapLine = (text: string, maxW: number): string[] => {
    const words = text.split(" ");
    const out: string[] = [];
    let cur = "";
    for (const word of words) {
      const cand = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(cand).width > maxW && cur) {
        out.push(cur);
        cur = word;
      } else {
        cur = cand;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  ctx.font = lineFont;
  const wrappedLines: string[] = [];
  for (const ln of hb.lines) {
    wrappedLines.push(...wrapLine(ln, tw - 22));
  }

  const th = 32 + wrappedLines.length * 16 + 10;
  let tx = mx + 16;
  let ty = my + 16;
  if (tx + tw > w - 12) tx = Math.max(12, mx - tw - 16);
  if (ty + th > h - 12) ty = Math.max(12, my - th - 16);

  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 18;
  drawRoundedRect(ctx, tx, ty, tw, th, 10);
  ctx.fillStyle = "rgba(10, 16, 30, 0.94)";
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = ENGINE_COLORS.blue;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.font = titleFont;
  ctx.fillStyle = ENGINE_COLORS.cyan;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(hb.title, tx + 11, ty + 10, tw - 22);

  ctx.font = lineFont;
  ctx.fillStyle = ENGINE_COLORS.textBright;
  wrappedLines.forEach((ln, idx) => {
    ctx.fillText(ln, tx + 11, ty + 30 + idx * 16);
  });
  ctx.restore();
}

export function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  size = 7
): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawDimmedBackgroundLink(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  dash?: number[]
): void {
  ctx.save();
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

export { lerpColor };
