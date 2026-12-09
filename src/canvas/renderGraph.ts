import { easeOutBounce, easeOutQuart, lerp, lerpColor, rgba } from "../engine/math";
import {
  drawCometBeam,
  drawFloatingBadge,
  drawGlowRings,
  drawLegend,
  drawParticle,
  drawRoundedRect,
  drawShockwaves,
  ENGINE_COLORS,
  Hitbox,
  measureLegendSize,
  ShockwaveSpec,
} from "./primitives";
import { applyViewTransform, GraphRenderState, ViewTransform, worldToScreen } from "./types";

export function computeGraphCoords(
  ctx: CanvasRenderingContext2D,
  users: string[],
  w: number,
  h: number
): {
  coords: Record<string, [number, number]>;
  angles: Record<string, number>;
  baseRadius: number;
} {
  const n = users.length;
  if (n === 0) return { coords: {}, angles: {}, baseRadius: 24 };

  const { height: legendH } = measureLegendSize(ctx, [
    { color: ENGINE_COLORS.blue, label: "Selected Members (A & B)" },
    { color: ENGINE_COLORS.green, label: "Mutual Connection(s)" },
    { color: ENGINE_COLORS.yellow, label: "Shared Edges" },
  ]);

  const safeTop = 54;
  const safeBottom = Math.max(54, legendH - 10);
  const cx = w / 2;
  const cy = safeTop + (h - safeTop - safeBottom) / 2;
  const rx = Math.max(100, Math.min(w * 0.35, w / 2 - 125));
  const ry = Math.max(85, Math.min((h - safeTop - safeBottom) * 0.39, (h - safeTop - safeBottom) / 2 - 48));
  const baseRadius = Math.min(26, Math.max(15, Math.floor((2 * Math.PI * Math.min(rx, ry)) / (Math.max(n, 1) * 3.1))));

  const coords: Record<string, [number, number]> = {};
  const angles: Record<string, number> = {};
  users.forEach((user, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    angles[user] = angle;
    coords[user] = [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });

  return { coords, angles, baseRadius };
}

export function renderGraphScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform,
  state: GraphRenderState
): { hitboxes: Hitbox[]; coords: Record<string, [number, number]> } {
  const hitboxes: Hitbox[] = [];
  const {
    graph,
    selectedA,
    selectedB,
    mutuals,
    revealedMutuals,
    sharedEdgeProgress,
    activePulses,
    shockwaves,
    nodeScales = {},
    highlightTint = {},
    overrideCoords,
    suppressedEdge,
    highlightedEdge,
    severingEdge,
    bfsPath,
    bfsEdgeProgress = 1,
    bfsVisited,
    pulseOffset = 0,
    bannerText,
  } = state;

  const activeMutuals = revealedMutuals ?? mutuals;
  const users = graph.getUsers();
  const n = users.length;

  const legendItems = [
    { color: ENGINE_COLORS.blue, label: "Selected Members (A & B)" },
    { color: ENGINE_COLORS.green, label: "Mutual Connection(s)" },
    { color: ENGINE_COLORS.yellow, label: "Shared Edges", isLine: true },
    ...(bfsPath && bfsPath.length > 1
      ? [{ color: ENGINE_COLORS.purple, label: "BFS Shortest Path", isLine: true }]
      : []),
  ];

  if (n === 0) {
    ctx.save();
    ctx.fillStyle = ENGINE_COLORS.textDim;
    ctx.font = `500 14px "Inter", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("[ Graph is empty — add members on the left ]", w / 2, h / 2);
    ctx.restore();
    drawLegend(ctx, w, h, legendItems);
    return { hitboxes, coords: {} };
  }

  const { coords, angles, baseRadius } = computeGraphCoords(ctx, users, w, h);
  if (overrideCoords) {
    for (const [u, pt] of Object.entries(overrideCoords)) {
      if (coords[u]) coords[u] = pt;
    }
  }

  const suppressedKey = suppressedEdge ? [...suppressedEdge].sort().join("||") : null;
  const hlKey = highlightedEdge ? [highlightedEdge.u, highlightedEdge.v].sort().join("||") : null;

  const bfsEdgeSet = new Set<string>();
  if (bfsPath && bfsPath.length > 1) {
    for (let i = 0; i < bfsPath.length - 1; i++) {
      bfsEdgeSet.add([bfsPath[i], bfsPath[i + 1]].sort().join("||"));
    }
  }

  ctx.save();
  applyViewTransform(ctx, w, h, vt);

  // Base Edges
  const drawn = new Set<string>();
  for (const u of users) {
    for (const v of graph.adj.get(u) ?? []) {
      const key = [u, v].sort().join("||");
      if (drawn.has(key) || key === suppressedKey) continue;
      drawn.add(key);
      const p1 = coords[u];
      const p2 = coords[v];
      if (!p1 || !p2) continue;
      const [x1, y1] = p1;
      const [x2, y2] = p2;

      const isShared =
        Boolean(selectedA && selectedB && activeMutuals.size > 0) &&
        (((u === selectedA || u === selectedB) && activeMutuals.has(v)) ||
          ((v === selectedA || v === selectedB) && activeMutuals.has(u)));
      const isDirect = Boolean(selectedA && selectedB && key === [selectedA, selectedB].sort().join("||"));
      const touchesA = Boolean(selectedA && (u === selectedA || v === selectedA));
      const touchesB = Boolean(selectedB && (u === selectedB || v === selectedB));

      ctx.save();
      ctx.lineCap = "round";
      if (highlightedEdge && key === hlKey) {
        const glowC = lerpColor("#334155", highlightedEdge.color, Math.max(0, Math.min(1, highlightedEdge.strength)));
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = rgba(glowC, 0.45);
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = highlightedEdge.color;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (isShared || bfsEdgeSet.has(key)) {
        // Rendered in luminous overlay pass
      } else if (isDirect) {
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = ENGINE_COLORS.blue;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else if (selectedA && selectedB) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        if (touchesA) {
          ctx.strokeStyle = "#0369A1";
          ctx.lineWidth = 1.7;
        } else if (touchesB) {
          ctx.strokeStyle = "#155E75";
          ctx.lineWidth = 1.7;
        } else {
          ctx.strokeStyle = "#1E293B";
          ctx.lineWidth = 1.2;
        }
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Severing Edge during Unlink
  if (severingEdge) {
    const p1 = coords[severingEdge.u];
    const p2 = coords[severingEdge.v];
    if (p1 && p2 && severingEdge.t < 0.94) {
      const [x1, y1] = p1;
      const [x2, y2] = p2;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const retract = easeOutQuart(severingEdge.t);
      const sx1 = lerp(mx, x1, retract);
      const sy1 = lerp(my, y1, retract);
      const sx2 = lerp(mx, x2, retract);
      const sy2 = lerp(my, y2, retract);
      const col = lerpColor(ENGINE_COLORS.red, ENGINE_COLORS.bg, Math.min(1, severingEdge.t * 0.7));

      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(sx1, sy1);
      ctx.moveTo(x2, y2);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.restore();

      drawParticle(ctx, sx1, sy1, 3.6, ENGINE_COLORS.orange, true, 1 - severingEdge.t);
      drawParticle(ctx, sx2, sy2, 3.6, ENGINE_COLORS.orange, true, 1 - severingEdge.t);
    }
  }

  // Active Signal Comet Pulses
  if (activePulses) {
    for (const p of activePulses) {
      const p1 = coords[p.from];
      const p2 = coords[p.to];
      if (p1 && p2) {
        drawCometBeam(ctx, p1[0], p1[1], p2[0], p2[1], p.prog, p.color, 2.8, 4.6);
      }
    }
  }

  // BFS Shortest Path Luminous Overlay
  if (bfsPath && bfsPath.length > 1 && bfsEdgeProgress > 0) {
    const totalSegs = bfsPath.length - 1;
    const scaled = bfsEdgeProgress * totalSegs;
    for (let i = 0; i < totalSegs; i++) {
      const p1 = coords[bfsPath[i]];
      const p2 = coords[bfsPath[i + 1]];
      if (!p1 || !p2) continue;
      const segProg = Math.max(0, Math.min(1, scaled - i));
      if (segProg <= 0) continue;
      const ex = lerp(p1[0], p2[0], segProg);
      const ey = lerp(p1[1], p2[1], segProg);

      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = rgba(ENGINE_COLORS.purple, 0.35);
      ctx.lineWidth = 8.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = ENGINE_COLORS.purple;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.restore();

      if (segProg < 1) {
        drawParticle(ctx, ex, ey, 5.2, "#FFFFFF", true);
      } else if (pulseOffset > 0) {
        const sparkT = ((pulseOffset + i * 27) % 100) / 100;
        drawParticle(ctx, lerp(p1[0], p2[0], sparkT), lerp(p1[1], p2[1], sparkT), 3.4, "#FFFFFF", true);
      }
    }
  }

  // Shared Golden Laser Edges
  if (selectedA && selectedB && activeMutuals.size > 0 && sharedEdgeProgress > 0) {
    for (const m of activeMutuals) {
      for (const src of [selectedA, selectedB]) {
        const p1 = coords[src];
        const p2 = coords[m];
        if (!p1 || !p2 || !graph.hasConnection(src, m)) continue;
        const [x1, y1] = p1;
        const [x2, y2] = p2;
        const ex = lerp(x1, x2, sharedEdgeProgress);
        const ey = lerp(y1, y2, sharedEdgeProgress);

        ctx.save();
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = rgba(ENGINE_COLORS.yellow, 0.28);
        ctx.lineWidth = 8;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = ENGINE_COLORS.yellow;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.restore();

        if (sharedEdgeProgress < 1) {
          drawParticle(ctx, ex, ey, 5.4, "#FFFFFF", true);
        } else if (pulseOffset > 0) {
          const hash = (src.charCodeAt(0) * 17 + m.charCodeAt(0) * 31) % 50;
          const sparkT = ((pulseOffset + hash) % 100) / 100;
          drawParticle(ctx, lerp(x1, x2, sparkT), lerp(y1, y2, sparkT), 3.6, "#FFFFFF", true);
        }
      }
    }
  }

  // Shockwaves
  if (shockwaves && shockwaves.length > 0) {
    const resolved: ShockwaveSpec[] = [];
    for (const sw of shockwaves) {
      const pos = Array.isArray(sw.target) ? sw.target : coords[sw.target];
      if (pos) resolved.push({ pos, t: sw.t, color: sw.color });
    }
    drawShockwaves(ctx, resolved);
  }

  // Nodes & Radial Pills
  const mutualBadges: Array<[number, number]> = [];
  const bfsSet = new Set(bfsPath ?? []);

  for (const user of users) {
    const pt = coords[user];
    if (!pt) continue;
    const [x, y] = pt;
    const isA = user === selectedA;
    const isB = user === selectedB;
    const isSel = isA || isB;
    const isMut = activeMutuals.has(user);
    const isOnBfs = bfsSet.has(user) && !isSel;
    const isBfsVis = bfsVisited?.has(user) && !isSel && !isOnBfs;
    const sc = nodeScales[user] ?? 1;
    const radius = baseRadius * sc;

    let fill = ENGINE_COLORS.card;
    let outline = ENGINE_COLORS.border;
    let ow = 1.8;

    if (isA) {
      drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.blue, 3);
      fill = "#0C4A6E";
      outline = ENGINE_COLORS.blue;
      ow = 3.2;
    } else if (isB) {
      drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.cyan, 3);
      fill = "#164E63";
      outline = ENGINE_COLORS.cyan;
      ow = 3.2;
    } else if (isMut) {
      drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.green, 3);
      fill = "#14532D";
      outline = ENGINE_COLORS.green;
      ow = 3.2;
      const badgeY =
        Math.sin(angles[user]) < -0.35 || y - radius < 68 ? y + radius + 19 : y - radius - 19;
      mutualBadges.push([x, badgeY]);
    } else if (isOnBfs) {
      drawGlowRings(ctx, x, y, radius, ENGINE_COLORS.purple, 3);
      fill = "#3B0764";
      outline = ENGINE_COLORS.purple;
      ow = 3.0;
    } else if (isBfsVis) {
      fill = "#1E3A8A";
      outline = ENGINE_COLORS.cyan;
      ow = 2.2;
    } else if (highlightTint[user]) {
      fill = highlightTint[user];
      outline = ENGINE_COLORS.cyan;
      ow = 2.4;
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = ow;
    ctx.stroke();

    if (sc > 0.35) {
      const initials = user
        .split(" ")
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("");
      const fs = Math.max(9, Math.round(12 * Math.min(1.25, sc)));
      ctx.font = `700 ${fs}px "Inter", sans-serif`;
      ctx.fillStyle = lerpColor(fill, "#FFFFFF", Math.min(1, (sc - 0.35) / 0.45));
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials, x, y + 0.5);
    }

    if (isSel) {
      const tag = isA ? "A" : "B";
      const tagCol = isA ? ENGINE_COLORS.blue : ENGINE_COLORS.cyan;
      const bx = x + radius * 0.72;
      const by = y - radius * 0.72;
      ctx.beginPath();
      ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = "#0F172A";
      ctx.fill();
      ctx.strokeStyle = tagCol;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = `700 9px "JetBrains Mono", monospace`;
      ctx.fillStyle = tagCol;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, bx, by + 0.5);
    }

    // Radial label pill
    const ang = angles[user];
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const lblDist = radius + 12;
    const lx = x + ca * lblDist;
    const ly = y + sa * lblDist;

    let align: CanvasTextAlign = "center";
    let baseline: CanvasTextBaseline = "middle";
    if (Math.abs(ca) < 0.35) {
      align = "center";
      baseline = sa < 0 ? "bottom" : "top";
    } else if (ca > 0) {
      align = "left";
      baseline = "middle";
    } else {
      align = "right";
      baseline = "middle";
    }

    ctx.font = `600 11.5px "Inter", sans-serif`;
    const lblW = ctx.measureText(user).width + 12;
    const lblH = 19;
    const px1 = align === "left" ? lx - 4 : align === "right" ? lx - lblW + 4 : lx - lblW / 2;
    const py1 = baseline === "top" ? ly - 2 : baseline === "bottom" ? ly - lblH + 2 : ly - lblH / 2;

    drawRoundedRect(ctx, px1, py1, lblW, lblH, 5);
    ctx.fillStyle = rgba(ENGINE_COLORS.bg, 0.85);
    ctx.fill();

    ctx.fillStyle = isSel || isMut || isOnBfs ? ENGINE_COLORS.textBright : ENGINE_COLORS.textDim;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(user, lx, ly);
    ctx.restore();

    const [sx, sy] = worldToScreen(x, y, w, h, vt);
    const deg = graph.degree(user);
    const role = graph.roles.get(user) ?? "LinkedIn Member";
    hitboxes.push({
      shape: "circle",
      geom: [sx, sy, radius * vt.zoom],
      kind: "graph_node",
      payload: user,
      title: user,
      lines: [
        role,
        `Connections (deg): ${deg}`,
        "Click: Select A  |  Shift+Click: Select B  |  Del / Ctrl+D: Delete",
      ],
    });
  }

  for (const [bx, by] of mutualBadges) {
    drawFloatingBadge(ctx, w, bx, by, "✓ MUTUAL", "#064E3B", ENGINE_COLORS.green, ENGINE_COLORS.green, 10);
  }

  ctx.restore();

  if (bannerText) {
    drawFloatingBadge(ctx, w, w / 2, 26, bannerText, "#0F172A", ENGINE_COLORS.cyan, ENGINE_COLORS.blue);
  }

  drawLegend(ctx, w, h, legendItems);

  return { hitboxes, coords };
}

export function getGraphBounceScale(t: number): number {
  return 1 + 0.3 * (1 - easeOutBounce(Math.min(1, t * 1.15)));
}
