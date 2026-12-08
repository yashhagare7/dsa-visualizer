import { TrieNode } from "../engine";
import { lerpColor, rgba } from "../engine/math";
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
import { applyViewTransform, TrieRenderState, ViewTransform, worldToScreen } from "./types";

export function renderTrieScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform,
  state: TrieRenderState
): { hitboxes: Hitbox[] } {
  const hitboxes: Hitbox[] = [];
  const {
    trie,
    query,
    traversedNodes: inputTraversed,
    isValid: inputValid,
    shockwaves = [],
    nodeScales = new Map(),
    shakeOffset = 0,
    shimmerChildren = false,
    pulsePhase = 1,
    activeTip = null,
    activeEdgeBeam = null,
    bannerTag = null,
  } = state;

  let traversedNodes = inputTraversed;
  let isValid = inputValid;
  if (!traversedNodes) {
    const res = trie.searchPrefix(query);
    traversedNodes = res.traversed;
    isValid = res.isValid;
  }

  const traversedSet = new Set(traversedNodes);
  const tipNode = activeTip ?? traversedNodes[traversedNodes.length - 1] ?? null;
  const root = trie.root;

  const legendItems = [
    { color: ENGINE_COLORS.yellow, label: "Active Traversal Tip" },
    { color: ENGINE_COLORS.blue, label: "O(L) Traversed Path" },
    { color: ENGINE_COLORS.green, label: "Terminal Word / Candidate" },
    { color: ENGINE_COLORS.red, label: "Prefix Miss / Dead Branch" },
  ];

  const { height: legendH } = measureLegendSize(ctx, legendItems);
  const bottomPad = legendH + 38;
  const availHPrelim = Math.max(180, h - 68 - bottomPad);
  const maxRows = Math.max(4, Math.min(7, Math.floor(availHPrelim / 54) + 1));

  const activeDepth = Math.max(0, traversedNodes.length - 1);
  let startDepth = 0;
  if (query && activeDepth + 2 > maxRows) {
    startDepth = Math.min(activeDepth, activeDepth + 2 - maxRows);
  }

  const topY = startDepth > 0 ? 92 : 68;
  const availH = Math.max(160, h - topY - bottomPad);
  const visRoot = startDepth < traversedNodes.length ? traversedNodes[startDepth] : root;
  const endDepth = startDepth + maxRows - 1;

  const nodePrefixes = new Map<TrieNode, string>([[root, ""]]);
  const visKids = new Map<TrieNode, TrieNode[]>();
  const collapsedInfo = new Map<TrieNode, number>();

  const buildVis = (node: TrieNode, depth: number, prefixStr: string): void => {
    nodePrefixes.set(node, prefixStr);
    const kidsKeys = Array.from(node.children.keys()).sort();
    if (kidsKeys.length === 0 || depth >= endDepth) {
      visKids.set(node, []);
      if (kidsKeys.length > 0) collapsedInfo.set(node, kidsKeys.length);
      return;
    }

    let chosen: string[] = [];
    if (!query) {
      if (depth === 0) chosen = kidsKeys;
      else if (depth === 1) chosen = kidsKeys.slice(0, 3);
    } else if (traversedSet.has(node)) {
      if (kidsKeys.length <= 5) {
        chosen = kidsKeys;
      } else {
        const nextCh = depth < query.length ? query[depth].toLowerCase() : null;
        chosen = kidsKeys.slice(0, 4);
        if (nextCh && kidsKeys.includes(nextCh) && !chosen.includes(nextCh)) {
          chosen.push(nextCh);
          chosen.sort();
        }
      }
    }

    if (kidsKeys.length > chosen.length) {
      collapsedInfo.set(node, kidsKeys.length - chosen.length);
    }

    const childrenNodes: TrieNode[] = [];
    for (const ch of chosen) {
      const child = node.children.get(ch)!;
      childrenNodes.push(child);
      buildVis(child, depth + 1, prefixStr + ch);
    }
    visKids.set(node, childrenNodes);
  };

  const rootPrefix = startDepth > 0 ? query.slice(0, startDepth).toLowerCase() : "";
  buildVis(visRoot, startDepth, rootPrefix);

  const leafUnits = new Map<TrieNode, number>();
  const computeUnits = (node: TrieNode): number => {
    const kids = visKids.get(node) ?? [];
    if (kids.length === 0) {
      leafUnits.set(node, 1);
      return 1;
    }
    let sum = 0;
    for (const c of kids) sum += computeUnits(c);
    const total = Math.max(1, sum);
    leafUnits.set(node, total);
    return total;
  };
  const totalUnits = computeUnits(visRoot);

  const coords = new Map<TrieNode, [number, number]>();
  const edges: Array<[TrieNode, TrieNode]> = [];
  const vGap = Math.min(76, availH / Math.max(1, maxRows - 1));

  const assignCoords = (node: TrieNode, x1: number, x2: number, relDepth: number): void => {
    const cx = (x1 + x2) / 2;
    const cy = topY + relDepth * vGap;
    coords.set(node, [cx, cy]);
    const kids = visKids.get(node) ?? [];
    if (kids.length === 0) return;

    const span = x2 - x1;
    let curX = x1;
    const uSum = kids.reduce((acc, c) => acc + (leafUnits.get(c) ?? 1), 0) || 1;
    for (const c of kids) {
      const cSpan = span * ((leafUnits.get(c) ?? 1) / uSum);
      edges.push([node, c]);
      assignCoords(c, curX, curX + cSpan, relDepth + 1);
      curX += cSpan;
    }
  };

  const marginX = 28;
  assignCoords(visRoot, marginX, Math.max(marginX + 120, w - marginX), 0);

  const slotPx = Math.max(120, w - 2 * marginX) / Math.max(1, totalUnits);
  const baseRadius = Math.max(11, Math.min(19, slotPx * 0.38));

  if (tipNode && coords.has(tipNode) && shakeOffset !== 0) {
    const [tx, ty] = coords.get(tipNode)!;
    coords.set(tipNode, [tx + shakeOffset, ty]);
  }

  ctx.save();
  applyViewTransform(ctx, w, h, vt);

  if (startDepth > 0 && coords.has(visRoot)) {
    const [rx] = coords.get(visRoot)!;
    drawFloatingBadge(ctx, w, rx, 52, `↑ depth ${startDepth}`, "#0F172A", ENGINE_COLORS.blue, ENGINE_COLORS.border, 10);
  }

  // Edges
  const candEdgeCol = lerpColor("#065F46", ENGINE_COLORS.green, 0.35 + 0.65 * pulsePhase);
  for (const [pNode, cNode] of edges) {
    const pp = coords.get(pNode);
    const cp = coords.get(cNode);
    if (!pp || !cp) continue;
    const [px, py] = pp;
    const [cx, cy] = cp;
    const isPath = traversedSet.has(pNode) && traversedSet.has(cNode);
    const isCandidate = shimmerChildren && pNode === tipNode && !traversedSet.has(cNode);

    ctx.save();
    ctx.lineCap = "round";
    if (isPath) {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = rgba(ENGINE_COLORS.yellow, 0.28);
      ctx.lineWidth = 6.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = ENGINE_COLORS.yellow;
      ctx.lineWidth = 3;
      ctx.stroke();
    } else if (isCandidate) {
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = candEdgeCol;
      ctx.lineWidth = 2.3;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(cx, cy);
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Active Edge Laser Comet
  if (activeEdgeBeam) {
    const bp = coords.get(activeEdgeBeam.parent);
    const bc = coords.get(activeEdgeBeam.child);
    if (bp && bc) {
      drawCometBeam(ctx, bp[0], bp[1], bc[0], bc[1], activeEdgeBeam.prog, ENGINE_COLORS.cyan, 3.2, 4.8);
    }
  }

  // Shockwaves
  if (shockwaves.length > 0) {
    const resolved: ShockwaveSpec[] = [];
    for (const sw of shockwaves) {
      const pos = coords.get(sw.node);
      if (pos) resolved.push({ pos, t: sw.t, color: sw.color });
    }
    drawShockwaves(ctx, resolved);
  }

  // Nodes
  const candFill = lerpColor("#064E3B", "#047857", pulsePhase);
  for (const [node, [x, y]] of coords.entries()) {
    const sc = nodeScales.get(node) ?? 1;
    let radius = baseRadius * sc;
    const isTrav = traversedSet.has(node);
    const isTip = node === tipNode;
    const isCandidate =
      shimmerChildren && tipNode !== null && Array.from(tipNode.children.values()).includes(node) && !isTrav;

    let fill = ENGINE_COLORS.card;
    let outline = ENGINE_COLORS.border;
    let ow = 1.6;

    if (isTip) {
      if (isValid) {
        drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.yellow, 3);
        fill = ENGINE_COLORS.glowYellow;
        outline = ENGINE_COLORS.yellow;
        ow = 3.2;
      } else {
        drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.red, 3);
        fill = "#7F1D1D";
        outline = ENGINE_COLORS.red;
        ow = 3.2;
      }
    } else if (isTrav) {
      drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.blue, 2);
      fill = "#0C4A6E";
      outline = ENGINE_COLORS.blue;
      ow = 2.8;
    } else if (isCandidate) {
      radius *= 1 + 0.05 * pulsePhase;
      fill = candFill;
      outline = candEdgeCol;
      ow = 2;
    }

    ctx.save();
    if (node.isTerminal) {
      ctx.beginPath();
      ctx.arc(x, y, radius + 3.8, 0, Math.PI * 2);
      ctx.strokeStyle = ENGINE_COLORS.green;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = ow;
    ctx.stroke();

    let label = "";
    let fs = 11;
    if (node === root) {
      label = "ROOT";
      fs = Math.max(8, Math.round((radius >= 15 ? 9.5 : 8) * sc));
    } else if (node.char === " ") {
      label = "_";
      fs = Math.max(9, Math.round(11 * sc));
    } else {
      label = node.char.toUpperCase();
      fs = Math.max(9, Math.round((radius >= 14 ? 12 : 9.5) * sc));
    }

    ctx.font = `700 ${fs}px "JetBrains Mono", monospace`;
    ctx.fillStyle = node.char === " " && !isTrav && !isTip ? ENGINE_COLORS.textMuted : "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x, y + 0.5);

    const more = collapsedInfo.get(node);
    if (more) {
      const mx = x + radius + 11;
      const my = y + 6;
      drawRoundedRect(ctx, mx - 11, my - 8, 22, 16, 4);
      ctx.fillStyle = ENGINE_COLORS.bg;
      ctx.fill();
      ctx.strokeStyle = ENGINE_COLORS.border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.font = `700 9px "JetBrains Mono", monospace`;
      ctx.fillStyle = ENGINE_COLORS.textDim;
      ctx.fillText(`+${more}`, mx, my + 0.5);
    }
    ctx.restore();

    const [sx, sy] = worldToScreen(x, y, w, h, vt);
    const pref = nodePrefixes.get(node) ?? "";
    const sampleW =
      node.fullWords.slice(0, 3).join(", ") + (node.fullWords.length > 3 ? "…" : "");
    const termLine = node.isTerminal ? "✓ Complete word endpoint" : `Prefix '${pref || "ROOT"}'`;
    hitboxes.push({
      shape: "circle",
      geom: [sx, sy, radius * vt.zoom],
      kind: "trie_node",
      payload: pref,
      title: `Trie Node '${label}'  (${node.fullWords.length} matches)`,
      lines: [termLine, `Matches: ${sampleW || "None"}`, "Click to filter by this prefix"],
    });
  }

  ctx.restore();

  if (bannerTag) {
    drawFloatingBadge(ctx, w, w / 2, 26, bannerTag.text, "#0F172A", bannerTag.color, bannerTag.color);
  } else if (query && !isValid) {
    drawFloatingBadge(
      ctx,
      w,
      w / 2,
      26,
      `✗ Prefix '${query}' not found in Trie`,
      "#450A0A",
      ENGINE_COLORS.red,
      ENGINE_COLORS.red
    );
  }

  drawLegend(ctx, w, h, legendItems);

  return { hitboxes };
}
