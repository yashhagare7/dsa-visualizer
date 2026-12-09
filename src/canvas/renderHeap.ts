import { easeInOutCubic, lerp, rgba } from "../engine/math";
import {
  drawCometBeam,
  drawFloatingBadge,
  drawGlowRings,
  drawLegend,
  drawRoundedRect,
  drawShockwaves,
  ENGINE_COLORS,
  Hitbox,
  measureLegendSize,
  ShockwaveSpec,
} from "./primitives";
import { applyViewTransform, HeapRenderState, ViewTransform, worldToScreen } from "./types";

export function computeHeapPositions(
  n: number,
  w: number,
  h: number,
  topY = 82,
  bottomPad = 122
): Array<[number, number]> {
  if (n === 0) return [];
  const dMax = Math.floor(Math.log2(n));
  const availH = Math.max(145, h - topY - bottomPad);
  const vGap = Math.min(86, availH / Math.max(1, dMax + 0.8));
  const positions: Array<[number, number]> = [];

  for (let i = 0; i < n; i++) {
    const depth = Math.floor(Math.log2(i + 1));
    const levelIdx = i - ((1 << depth) - 1);
    const numInLvl = 1 << depth;
    const slotW = (w - 40) / numInLvl;
    const x = 20 + (levelIdx + 0.5) * slotW;
    const y = topY + depth * vGap;
    positions.push([x, y]);
  }
  return positions;
}

export function renderHeapScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform,
  state: HeapRenderState
): { hitboxes: Hitbox[] } {
  const hitboxes: Hitbox[] = [];
  const {
    nodes,
    highlightIdx = null,
    highlightColor = ENGINE_COLORS.purple,
    swapPair = null,
    tAnim = 1,
    arcDir = 1,
    comparisonPair = null,
    compareProg = 1,
    siblingIdx = null,
    poppedPost = null,
    poppedIndex = 0,
    poppedLabel = "★ POPPED",
    poppedColor = ENGINE_COLORS.yellow,
    poppedYOffset = 0,
    poppedAlpha = 1,
    nodeScales = {},
    shockwaves = [],
    hiddenIndices = new Set<number>(),
    flyingNode = null,
    bannerText,
  } = state;

  const n = nodes.length;
  const legendItems = [
    { color: ENGINE_COLORS.green, label: "Root (Max Score Post)" },
    { color: ENGINE_COLORS.yellow, label: "Heapify Swapping Nodes" },
    { color: ENGINE_COLORS.purple, label: "Newly Inserted / Sifting" },
  ];

  if (n === 0 && !poppedPost && !flyingNode) {
    ctx.save();
    ctx.fillStyle = ENGINE_COLORS.textDim;
    ctx.font = `500 14px "Inter", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("[ Feed Priority Queue is Empty ]", w / 2, h / 2);
    ctx.restore();
    drawLegend(ctx, w, h, legendItems);
    return { hitboxes };
  }

  const { width: legendW, height: legendH } = measureLegendSize(ctx, legendItems);
  const topY = 82;
  const bottomPad = Math.max(118, legendH + 28);
  const pos = computeHeapPositions(n, w, h, topY, bottomPad);
  const dMax = n > 0 ? Math.floor(Math.log2(n)) : 0;
  const maxLvl = 1 << dMax;
  const slotW = (w - 40) / Math.max(1, maxLvl);
  const radius = Math.min(25, Math.max(13, Math.floor(slotW * 0.34)));

  ctx.save();
  applyViewTransform(ctx, w, h, vt);

  // Edges
  for (let i = 1; i < n; i++) {
    const parent = Math.floor((i - 1) / 2);
    if (hiddenIndices.has(i) || hiddenIndices.has(parent)) continue;
    const [px, py] = pos[parent];
    const [cx, cy] = pos[i];
    const isComp =
      comparisonPair &&
      ((parent === comparisonPair[0] && i === comparisonPair[1]) ||
        (i === comparisonPair[0] && parent === comparisonPair[1]));
    const isSib = siblingIdx !== null && i === siblingIdx && comparisonPair && parent === comparisonPair[0];

    ctx.save();
    ctx.lineCap = "round";
    if (isComp) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = ENGINE_COLORS.yellow;
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else if (isSib) {
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = ENGINE_COLORS.cyan;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Dissolving Popped Post
  if (poppedPost && pos.length > 0) {
    const pIdx = Math.min(Math.max(0, poppedIndex), pos.length - 1);
    const driftX = Math.min(96, w * 0.16) * (1 - poppedAlpha);
    const rx = Math.max(radius + 18, pos[pIdx][0] - driftX);
    const ry = Math.max(58, pos[pIdx][1] - poppedYOffset * 0.48);
    const popFill = poppedColor === ENGINE_COLORS.red ? "#7F1D1D" : "#78350F";

    drawGlowRings(ctx, rx, ry, radius, poppedColor, 3, poppedAlpha);

    ctx.save();
    ctx.beginPath();
    ctx.arc(rx, ry, radius, 0, Math.PI * 2);
    ctx.fillStyle = rgba(popFill, poppedAlpha);
    ctx.fill();
    ctx.strokeStyle = rgba(poppedColor, poppedAlpha);
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = `700 12px "JetBrains Mono", monospace`;
    ctx.fillStyle = rgba("#FFFFFF", poppedAlpha);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(poppedPost.score), rx, ry);

    ctx.font = `700 10px "JetBrains Mono", monospace`;
    ctx.fillStyle = rgba(poppedColor, poppedAlpha);
    ctx.fillText(poppedLabel, rx, Math.max(42, ry - radius - 12));
    ctx.restore();

    drawShockwaves(ctx, [{ pos: [rx, ry], t: 1 - poppedAlpha, color: poppedColor }]);
  }

  // Comparison Comet Beams
  if (comparisonPair && Math.max(comparisonPair[0], comparisonPair[1]) < pos.length) {
    const p1 = pos[comparisonPair[0]];
    const p2 = pos[comparisonPair[1]];
    if (siblingIdx !== null && siblingIdx < pos.length) {
      const ps = pos[siblingIdx];
      drawCometBeam(ctx, p1[0], p1[1], ps[0], ps[1], compareProg, ENGINE_COLORS.cyan, 2, 3.6);
    }
    drawCometBeam(ctx, p1[0], p1[1], p2[0], p2[1], compareProg, ENGINE_COLORS.yellow, 3, 4.8);
  }

  // Shockwaves
  if (shockwaves.length > 0) {
    const resolved: ShockwaveSpec[] = [];
    for (const sw of shockwaves) {
      const targetPos = Array.isArray(sw.target) ? sw.target : pos[sw.target];
      if (targetPos) resolved.push({ pos: targetPos, t: sw.t, color: sw.color });
    }
    drawShockwaves(ctx, resolved);
  }

  // Tree Nodes
  for (let i = 0; i < n; i++) {
    if (hiddenIndices.has(i)) continue;
    const post = nodes[i];
    let [x, y] = pos[i];

    if (swapPair && (i === swapPair[0] || i === swapPair[1])) {
      const [aIdx, bIdx] = swapPair;
      const [ax, ay] = pos[aIdx];
      const [bx, by] = pos[bIdx];
      const t = easeInOutCubic(tAnim);
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const arcH = Math.min(42, dist * 0.35) * Math.sin(t * Math.PI) * arcDir;

      if (i === aIdx) {
        x = lerp(ax, bx, t) + nx * arcH;
        y = lerp(ay, by, t) + ny * arcH;
      } else {
        x = lerp(bx, ax, t) - nx * arcH;
        y = lerp(by, ay, t) - ny * arcH;
      }

      // Motion afterimages
      for (const [k, dt] of [
        [0, 0.1],
        [1, 0.2],
        [2, 0.3],
      ] as const) {
        const rawSub = Math.max(0, tAnim - dt);
        if (rawSub <= 0) continue;
        const subT = easeInOutCubic(rawSub);
        const subArc = Math.min(42, dist * 0.35) * Math.sin(subT * Math.PI) * arcDir;
        const tx = i === aIdx ? lerp(ax, bx, subT) + nx * subArc : lerp(bx, ax, subT) - nx * subArc;
        const ty = i === aIdx ? lerp(ay, by, subT) + ny * subArc : lerp(by, ay, subT) - ny * subArc;
        const fade = 0.62 - k * 0.18;
        const trR = radius * (0.85 - k * 0.12);

        ctx.save();
        ctx.beginPath();
        ctx.arc(tx, ty, trR, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(ENGINE_COLORS.yellow, fade);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    const sc = nodeScales[i] ?? 1;
    const r = radius * sc;
    const isSwapping = Boolean(swapPair && (i === swapPair[0] || i === swapPair[1]));
    const isCompNode = Boolean(comparisonPair && (i === comparisonPair[0] || i === comparisonPair[1]));
    const isSibNode = siblingIdx !== null && i === siblingIdx;

    let fill = ENGINE_COLORS.card;
    let outline = ENGINE_COLORS.border;
    let ow = 1.8;

    if (isSwapping || isCompNode) {
      drawGlowRings(ctx, x, y, r, ENGINE_COLORS.yellow, 3);
      fill = "#7C2D12";
      outline = ENGINE_COLORS.yellow;
      ow = 3;
    } else if (isSibNode) {
      drawGlowRings(ctx, x, y, r, ENGINE_COLORS.cyan, 2);
      fill = "#164E63";
      outline = ENGINE_COLORS.cyan;
      ow = 2.4;
    } else if (i === highlightIdx) {
      drawGlowRings(ctx, x, y, r, highlightColor, 3);
      fill =
        highlightColor === ENGINE_COLORS.purple
          ? "#3B0764"
          : highlightColor === ENGINE_COLORS.cyan
            ? "#164E63"
            : "#14532D";
      outline = highlightColor;
      ow = 3;
    } else if (i === 0) {
      drawGlowRings(ctx, x, y, r, ENGINE_COLORS.green, 2);
      fill = "#1E293B";
      outline = ENGINE_COLORS.green;
      ow = 2.6;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = ow;
    ctx.stroke();

    if (sc > 0.35) {
      ctx.font = `700 ${Math.max(10, Math.round(12 * Math.min(1.25, sc)))}px "JetBrains Mono", monospace`;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(post.score), x, y + 0.5);
    }

    // Index micro-badge
    const ix = x - r * 0.72;
    const iy = y - r * 0.72;
    drawRoundedRect(ctx, ix - 10, iy - 8, 20, 16, 4);
    ctx.fillStyle = "#0F172A";
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `700 9px "JetBrains Mono", monospace`;
    ctx.fillStyle = ENGINE_COLORS.cyan;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), ix, iy + 0.5);

    // Author label pill
    const firstName = post.author.split(" ")[0] || post.author;
    ctx.font = `600 11px "Inter", sans-serif`;
    const lblW = ctx.measureText(firstName).width + 10;
    const ly = y + r + 14;
    drawRoundedRect(ctx, x - lblW / 2, ly - 9, lblW, 18, 4);
    ctx.fillStyle = rgba(ENGINE_COLORS.bg, 0.86);
    ctx.fill();
    ctx.fillStyle = ENGINE_COLORS.textBright;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(firstName, x, ly + 0.5);
    ctx.restore();

    const [sx, sy] = worldToScreen(x, y, w, h, vt);
    const pIdx = i > 0 ? Math.floor((i - 1) / 2) : null;
    const lIdx = 2 * i + 1 < n ? 2 * i + 1 : null;
    const rIdx = 2 * i + 2 < n ? 2 * i + 2 : null;
    const snippet = post.content.length <= 60 ? post.content : post.content.slice(0, 57) + "…";
    hitboxes.push({
      shape: "circle",
      geom: [sx, sy, r * vt.zoom],
      kind: "heap_node",
      payload: { idx: i, post },
      title: `[${i}] ${post.author}  ·  Score ${post.score}`,
      lines: [
        `"${snippet}"`,
        `Parent: ${pIdx ?? "None"}  |  Left: ${lIdx ?? "None"}  |  Right: ${rIdx ?? "None"}`,
        "Click: Inspect  |  Del / Ctrl+D: Delete",
      ],
    });
  }

  // Flying Last-Leaf-to-Root Node
  if (flyingNode && pos.length > 0) {
    const { post: fPost, fromIdx, toIdx, t: ft } = flyingNode;
    if (fromIdx < pos.length && toIdx < pos.length) {
      const [fx1, fy1] = pos[fromIdx];
      const [fx2, fy2] = pos[toIdx];
      const et = easeInOutCubic(ft);
      const arcX = Math.sin(et * Math.PI) * Math.min(55, w * 0.1);
      const fx = lerp(fx1, fx2, et) + arcX;
      const fy = lerp(fy1, fy2, et);

      drawCometBeam(ctx, fx1, fy1, fx, fy, 1, ENGINE_COLORS.purple, 2.4, 4, 0.35);
      drawGlowRings(ctx, fx, fy, radius, ENGINE_COLORS.purple, 3);

      ctx.save();
      ctx.beginPath();
      ctx.arc(fx, fy, radius, 0, Math.PI * 2);
      ctx.fillStyle = "#3B0764";
      ctx.fill();
      ctx.strokeStyle = ENGINE_COLORS.purple;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.font = `700 12px "JetBrains Mono", monospace`;
      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(fPost.score), fx, fy);
      ctx.restore();

      drawFloatingBadge(
        ctx,
        w,
        fx,
        fy - radius - 16,
        `[${fromIdx}] -> [0]`,
        "#3B0764",
        ENGINE_COLORS.purple,
        ENGINE_COLORS.purple,
        10
      );
    }
  }

  ctx.restore();

  // Bottom-Left Synchronized Heap Array Backing (Screen Space)
  if (n > 0) {
    const stripMaxW = Math.max(180, w - legendW - 38);
    const maxCells = Math.min(n, Math.max(1, Math.floor((stripMaxW - 30) / 44)));
    const cellW = Math.min(60, Math.max(36, Math.floor((stripMaxW - 36 - Math.max(0, maxCells - 1) * 4) / maxCells)));
    const cellH = 38;
    const stripY = h - cellH - 14;

    ctx.save();
    ctx.font = `700 10px "JetBrains Mono", monospace`;
    ctx.fillStyle = ENGINE_COLORS.textMuted;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText("HEAP ARRAY BACKING (treeNodes[])", 14, stripY - 5);

    for (let idx = 0; idx < maxCells; idx++) {
      if (hiddenIndices.has(idx)) continue;
      const post = nodes[idx];
      const cx1 = 14 + idx * (cellW + 4);
      const isSw = Boolean(swapPair && (idx === swapPair[0] || idx === swapPair[1]));
      const isCp = Boolean(comparisonPair && (idx === comparisonPair[0] || idx === comparisonPair[1]));
      const isHl = idx === highlightIdx;

      const cOut =
        isSw || isCp
          ? ENGINE_COLORS.yellow
          : isHl
            ? highlightColor
            : idx === 0
              ? ENGINE_COLORS.green
              : ENGINE_COLORS.border;
      const cBg =
        isHl && highlightColor === ENGINE_COLORS.purple
          ? "#3B0764"
          : isHl && highlightColor === ENGINE_COLORS.cyan
            ? "#164E63"
            : isSw || isCp
              ? "#7C2D12"
              : idx === 0
                ? "#14532D"
                : ENGINE_COLORS.card;

      drawRoundedRect(ctx, cx1, stripY, cellW, cellH, 6);
      ctx.fillStyle = cBg;
      ctx.fill();
      ctx.strokeStyle = cOut;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = `700 9px "JetBrains Mono", monospace`;
      ctx.fillStyle = ENGINE_COLORS.cyan;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`[${idx}]`, cx1 + cellW / 2, stripY + 11);

      ctx.font = `700 11.5px "JetBrains Mono", monospace`;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(String(post.score), cx1 + cellW / 2, stripY + 26);

      hitboxes.push({
        shape: "rect",
        geom: [cx1, stripY, cx1 + cellW, stripY + cellH],
        kind: "heap_node",
        payload: { idx, post },
        title: `Array [${idx}] ${post.author}  ·  Score ${post.score}`,
        lines: [
          post.content.slice(0, 62) + (post.content.length > 62 ? "…" : ""),
          "Click: Inspect  |  Del / Ctrl+D: Delete",
        ],
      });
    }

    if (n > maxCells) {
      ctx.font = `700 11px "JetBrains Mono", monospace`;
      ctx.fillStyle = ENGINE_COLORS.textDim;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`+${n - maxCells}`, 14 + maxCells * (cellW + 4) + 6, stripY + cellH / 2);
    }
    ctx.restore();
  }

  if (bannerText) {
    drawFloatingBadge(ctx, w, w / 2, 26, bannerText, "#0F172A", ENGINE_COLORS.cyan, ENGINE_COLORS.purple);
  }

  drawLegend(ctx, w, h, legendItems);

  return { hitboxes };
}
