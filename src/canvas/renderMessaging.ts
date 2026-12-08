import { MessagePacket } from "../engine";
import { easeOutQuart, lerp, lerpColor, rgba } from "../engine/math";
import {
  drawArrowHead,
  drawCometBeam,
  drawFloatingBadge,
  drawGlowRings,
  drawLegend,
  drawParticle,
  drawRoundedRect,
  drawShockwaves,
  ENGINE_COLORS,
  Hitbox,
} from "./primitives";
import { applyViewTransform, MessagingRenderState, ViewTransform, worldToScreen } from "./types";

export interface MessagingLayout {
  railX1: number;
  railX2: number;
  py: number;
  bw: number;
  bh: number;
  sp: number;
  sx: number;
  maxVis: number;
}

export function computeMessagingLayout(w: number, h: number, nItems: number): MessagingLayout {
  const railX1 = 42;
  const railX2 = Math.max(railX1 + 220, w - 42);
  const availW = railX2 - railX1 - 24;
  const sp = Math.max(36, Math.min(48, Math.floor(w * 0.055)));

  const targetSlots = 4;
  const bw = Math.max(122, Math.min(170, Math.floor((availW - (targetSlots - 1) * sp) / targetSlots)));
  const bh = Math.min(130, Math.max(110, Math.floor(h * 0.25)));
  let maxVis = Math.max(1, Math.floor((availW + sp) / (bw + sp)));
  if (nItems > maxVis) {
    maxVis = Math.max(1, Math.floor((Math.max(120, availW - 88) + sp) / (bw + sp)));
  }
  const sx = railX1 + bw / 2 + 12;
  const py = Math.max(142, (h - 72) / 2);

  return { railX1, railX2, py, bw, bh, sp, sx, maxVis };
}

function drawMsgCard(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform,
  x: number,
  y: number,
  cwBase: number,
  chBase: number,
  msg: MessagePacket,
  highlighted: boolean,
  scale: number,
  alpha: number,
  hitboxes: Hitbox[]
): void {
  const cw = cwBase * scale;
  const ch = chBase * scale;
  const x1 = x - cw / 2;
  const y1 = y - ch / 2;
  const hdrH = 24 * scale;
  const bc = highlighted ? ENGINE_COLORS.yellow : msg.color;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  drawRoundedRect(ctx, x1, y1, cw, ch, 10);
  ctx.fillStyle = ENGINE_COLORS.card;
  ctx.fill();
  ctx.strokeStyle = bc;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  drawRoundedRect(ctx, x1 + 3, y1 + 3, cw - 6, hdrH, 7);
  ctx.fillStyle = msg.color;
  ctx.fill();

  ctx.font = `700 ${Math.max(9, Math.round(10.5 * scale))}px "JetBrains Mono", monospace`;
  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`#${msg.msgId}`, x1 + 9 * scale, y1 + 3 + hdrH / 2);

  if (scale >= 0.72) {
    ctx.font = `500 9.5px "JetBrains Mono", monospace`;
    ctx.fillStyle = "#F8FAFC";
    ctx.textAlign = "right";
    ctx.fillText(msg.timestamp, x1 + cw - 9 * scale, y1 + 3 + hdrH / 2);
  }

  const senderTxt = msg.sender.length <= 18 ? msg.sender : msg.sender.slice(0, 16) + "…";
  ctx.font = `700 ${Math.max(9, Math.round(11 * scale))}px "Inter", sans-serif`;
  ctx.fillStyle = ENGINE_COLORS.cyan;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(senderTxt, x1 + 9 * scale, y1 + hdrH + 10 * scale);

  if (scale >= 0.72) {
    ctx.font = `400 10.5px "Inter", sans-serif`;
    ctx.fillStyle = ENGINE_COLORS.textBright;
    const maxW = Math.max(60, cw - 18 * scale);
    const words = msg.text.split(" ");
    const lines: string[] = [];
    let cur = "";
    for (const word of words) {
      const cand = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(cand).width > maxW && cur) {
        lines.push(cur);
        cur = word;
      } else {
        cur = cand;
      }
    }
    if (cur) lines.push(cur);
    lines.slice(0, 3).forEach((ln, idx) => {
      const disp = idx === 2 && lines.length > 3 ? ln.slice(0, Math.max(0, ln.length - 2)) + "…" : ln;
      ctx.fillText(disp, x1 + 9 * scale, y1 + hdrH + 27 * scale + idx * 14);
    });
  }
  ctx.restore();

  if (alpha > 0.35) {
    const [sx1, sy1] = worldToScreen(x1, y1, w, h, vt);
    const [sx2, sy2] = worldToScreen(x1 + cw, y1 + ch, w, h, vt);
    hitboxes.push({
      shape: "rect",
      geom: [sx1, sy1, sx2, sy2],
      kind: "msg_card",
      payload: msg,
      title: `Packet #${msg.msgId}  ·  ${msg.sender}`,
      lines: [`Time: ${msg.timestamp}`, `"${msg.text.slice(0, 100)}"`],
    });
  }
}

export function renderMessagingScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform,
  state: MessagingRenderState
): { hitboxes: Hitbox[] } {
  const hitboxes: Hitbox[] = [];
  const {
    items,
    incoming = null,
    inX = null,
    inScale = 1,
    inLinkProg = 1,
    dequeued = null,
    outOff = 0,
    outScale = 1,
    outAlpha = 1,
    severProg = null,
    queueShift = 0,
    shockwaves = [],
    floatingTag = null,
    headGlow = false,
    newTailDocked = false,
    chevronPhase,
  } = state;

  const n = items.length;
  const { railX1, railX2, py, bw, bh, sp, sx, maxVis } = computeMessagingLayout(w, h, n);
  const pipeH = bh + 78;
  const pipeTop = py - pipeH / 2;
  const pipeBot = py + pipeH / 2;

  ctx.save();
  applyViewTransform(ctx, w, h, vt);

  // Guide Rails + Glow
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(railX1 - 4, pipeTop - 1);
  ctx.lineTo(railX2 + 4, pipeTop - 1);
  ctx.moveTo(railX1 - 4, pipeBot + 1);
  ctx.lineTo(railX2 + 4, pipeBot + 1);
  ctx.strokeStyle = rgba("#0369A1", 0.55);
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(railX1, pipeTop);
  ctx.lineTo(railX2, pipeTop);
  ctx.moveTo(railX1, pipeBot);
  ctx.lineTo(railX2, pipeBot);
  ctx.strokeStyle = ENGINE_COLORS.blue;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.font = `700 10.5px "JetBrains Mono", monospace`;
  ctx.fillStyle = ENGINE_COLORS.green;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillText("◀ DEQUEUE [HEAD / EXIT]", railX1 + 4, pipeTop - 10);

  ctx.fillStyle = ENGINE_COLORS.blue;
  ctx.textAlign = "right";
  ctx.fillText("[TAIL / ENQUEUE] ◀", railX2 - 4, pipeTop - 10);

  // Animated conveyor chevrons
  const stepX = 68;
  const shiftX = (chevronPhase * stepX) % stepX;
  let ax = railX1 + 28 + stepX - shiftX;
  ctx.font = `700 11px "JetBrains Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  while (ax < railX2 - 16) {
    const distNorm = (ax - railX1) / Math.max(1, railX2 - railX1);
    ctx.fillStyle = lerpColor("#172554", "#38BDF8", 0.25 + 0.55 * Math.sin(distNorm * Math.PI));
    ctx.fillText("◀", ax, pipeBot + 9);
    ax += stepX;
  }
  ctx.restore();

  if (n === 0 && !dequeued) {
    ctx.save();
    ctx.fillStyle = ENGINE_COLORS.textDim;
    ctx.font = `500 13px "Inter", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("[ Pipeline Empty — Send a message to enqueue at Tail ]", w / 2, py);
    ctx.restore();
  }

  const visItems = n <= maxVis ? items : items.slice(0, maxVis);
  const hiddenCnt = Math.max(0, n - visItems.length);
  const tailIdx = visItems.length - 1;
  const cardCenters: Array<[number, number, MessagePacket]> = [];

  visItems.forEach((msg, i) => {
    let cx = sx + i * (bw + sp) + (dequeued ? queueShift : -queueShift);
    const cy = py;
    let cardScale = 1;

    if (incoming && msg.msgId === incoming.msgId && inX !== null) {
      cx = inX;
      cardScale = inScale;
      const trailFade = Math.max(0, 1 - Math.max(0, (inLinkProg - 0.35) / 0.65));
      const trailStart = Math.min(w + bw, cx + bw * 0.9);
      if (trailStart > cx + 6 && trailFade > 0.05) {
        const tCol = lerpColor(ENGINE_COLORS.bg, ENGINE_COLORS.cyan, trailFade);
        drawCometBeam(ctx, trailStart, py, cx + bw * 0.45, py, 1, tCol, 2.4, 3.6);
      }
    }

    const isHead = i === 0 && !dequeued;
    const isTail = i === tailIdx && hiddenCnt === 0 && !dequeued;

    if (isHead && headGlow) {
      drawGlowRings(ctx, cx, cy, bh * 0.46, ENGINE_COLORS.green, 3);
    }
    if (isTail && newTailDocked) {
      drawGlowRings(ctx, cx, cy, bh * 0.46, ENGINE_COLORS.blue, 2);
    }

    drawMsgCard(ctx, w, h, vt, cx, cy, bw, bh, msg, isHead && headGlow, cardScale, 1, hitboxes);
    cardCenters.push([cx, cy, msg]);

    if (isHead && isTail) {
      drawFloatingBadge(ctx, w, cx, cy - bh / 2 - 18, "HEAD / TAIL", "#064E3B", ENGINE_COLORS.green, ENGINE_COLORS.blue, 10);
    } else if (isHead) {
      drawFloatingBadge(ctx, w, cx, cy - bh / 2 - 18, "HEAD", "#064E3B", ENGINE_COLORS.green, ENGINE_COLORS.green, 10);
    } else if (isTail) {
      drawFloatingBadge(ctx, w, cx, cy - bh / 2 - 18, "TAIL", "#0C4A6E", ENGINE_COLORS.blue, ENGINE_COLORS.blue, 10);
    }

    // Doubly-Linked List Arrows (next & prev)
    if (i > 0) {
      const prevX = cardCenters[i - 1][0];
      const isInc = Boolean(incoming && msg.msgId === incoming.msgId);
      const linkP = isInc ? inLinkProg : 1;
      if (linkP > 0.05) {
        const lx1 = prevX + bw * 0.5 + 3;
        const lx2 = cx - bw * 0.5 - 3;
        if (lx2 - lx1 >= 10) {
          const ex2 = lerp(lx1, lx2, linkP);
          const ex1 = lerp(lx2, lx1, linkP);

          ctx.save();
          ctx.lineWidth = 2;
          ctx.strokeStyle = ENGINE_COLORS.yellow;
          ctx.beginPath();
          ctx.moveTo(lx1, py - 5);
          ctx.lineTo(ex2, py - 5);
          ctx.stroke();
          drawArrowHead(ctx, lx1, py - 5, ex2, py - 5, ENGINE_COLORS.yellow, 7);

          ctx.strokeStyle = ENGINE_COLORS.cyan;
          ctx.beginPath();
          ctx.moveTo(lx2, py + 5);
          ctx.lineTo(ex1, py + 5);
          ctx.stroke();
          drawArrowHead(ctx, lx2, py + 5, ex1, py + 5, ENGINE_COLORS.cyan, 7);
          ctx.restore();
        }
      }
    }
  });

  // Dequeued Card at HEAD
  if (dequeued) {
    const dx = sx - outOff;
    const dy = py - 6 * outAlpha;
    drawGlowRings(ctx, dx, dy, bh * 0.45, ENGINE_COLORS.green, 3, outAlpha);
    drawMsgCard(ctx, w, h, vt, dx, dy, bw, bh, dequeued, true, outScale, outAlpha, hitboxes);

    if (outAlpha > 0.25) {
      const bFg = lerpColor(ENGINE_COLORS.bg, ENGINE_COLORS.green, outAlpha);
      const bBg = lerpColor(ENGINE_COLORS.bg, "#166534", outAlpha);
      drawFloatingBadge(
        ctx,
        w,
        dx,
        dy - (bh * outScale) / 2 - 18,
        headGlow ? "HEAD -> POP" : "POPPED O(1)",
        bBg,
        bFg,
        bFg,
        10
      );
    }

    if (severProg !== null && cardCenters.length > 0) {
      const nx = cardCenters[0][0];
      const lx1 = dx + bw * outScale * 0.5 + 3;
      const lx2 = nx - bw * 0.5 - 3;
      if (lx2 - lx1 >= 10 && severProg < 0.95) {
        const mx = (lx1 + lx2) / 2;
        let scol = lerpColor(ENGINE_COLORS.yellow, ENGINE_COLORS.red, Math.min(1, severProg * 1.4));
        scol = lerpColor(scol, ENGINE_COLORS.bg, Math.max(0, (severProg - 0.5) * 2));
        const cut = easeOutQuart(severProg);
        ctx.save();
        ctx.strokeStyle = scol;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx1, py);
        ctx.lineTo(lerp(mx, lx1, cut), py);
        ctx.moveTo(lx2, py);
        ctx.lineTo(lerp(mx, lx2, cut), py);
        ctx.stroke();
        ctx.restore();
        drawParticle(ctx, mx, py, 3.6, ENGINE_COLORS.red, true, 1 - severProg);
      }
    }
  }

  if (hiddenCnt > 0) {
    const lastCx = cardCenters.length > 0 ? cardCenters[cardCenters.length - 1][0] : sx;
    const hx = Math.min(railX2 - 44, lastCx + bw / 2 + 46);
    drawFloatingBadge(ctx, w, hx, py, `+${hiddenCnt} more`, "#1E293B", ENGINE_COLORS.blue, ENGINE_COLORS.blue, 10);
  }

  drawShockwaves(ctx, shockwaves);

  if (floatingTag) {
    drawFloatingBadge(ctx, w, floatingTag.x, floatingTag.y, floatingTag.text, "#0F172A", floatingTag.color, floatingTag.color, 10.5);
  }

  ctx.restore();

  drawLegend(ctx, w, h, [
    { color: ENGINE_COLORS.green, label: "Head (Oldest — First Out)" },
    { color: ENGINE_COLORS.blue, label: "Tail (Newest — Enqueued)" },
    { color: ENGINE_COLORS.yellow, label: "Doubly-Linked Pointers (next / prev)", isLine: true },
  ]);

  return { hitboxes };
}
