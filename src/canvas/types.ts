import { FeedPost, GraphNetwork, MessagePacket, SearchTrie, TrieNode } from "../engine";
import { Hitbox, ShockwaveSpec } from "./primitives";

export interface ViewTransform {
  panX: number;
  panY: number;
  zoom: number;
}

export interface GraphRenderState {
  graph: GraphNetwork;
  selectedA: string;
  selectedB: string;
  mutuals: Set<string>;
  revealedMutuals?: Set<string>;
  sharedEdgeProgress: number;
  activePulses?: Array<{ from: string; to: string; prog: number; color: string }>;
  shockwaves?: Array<{ target: string | [number, number]; t: number; color: string }>;
  nodeScales?: Record<string, number>;
  highlightTint?: Record<string, string>;
  overrideCoords?: Record<string, [number, number]>;
  suppressedEdge?: [string, string];
  highlightedEdge?: { u: string; v: string; color: string; strength: number };
  severingEdge?: { u: string; v: string; t: number };
  bfsPath?: string[];
  bfsEdgeProgress?: number;
  bfsVisited?: Set<string>;
  pulseOffset?: number;
  bannerText?: string;
}

export interface HeapRenderState {
  nodes: FeedPost[];
  highlightIdx?: number | null;
  highlightColor?: string;
  swapPair?: [number, number] | null;
  tAnim?: number;
  arcDir?: number;
  comparisonPair?: [number, number] | null;
  compareProg?: number;
  siblingIdx?: number | null;
  poppedPost?: FeedPost | null;
  poppedIndex?: number;
  poppedLabel?: string;
  poppedColor?: string;
  poppedYOffset?: number;
  poppedAlpha?: number;
  nodeScales?: Record<number, number>;
  shockwaves?: Array<{ target: number | [number, number]; t: number; color: string }>;
  hiddenIndices?: Set<number>;
  flyingNode?: { post: FeedPost; fromIdx: number; toIdx: number; t: number } | null;
  bannerText?: string;
}

export interface MessagingRenderState {
  items: MessagePacket[];
  incoming?: MessagePacket | null;
  inX?: number | null;
  inScale?: number;
  inLinkProg?: number;
  dequeued?: MessagePacket | null;
  outOff?: number;
  outScale?: number;
  outAlpha?: number;
  severProg?: number | null;
  queueShift?: number;
  shockwaves?: ShockwaveSpec[];
  floatingTag?: { x: number; y: number; text: string; color: string } | null;
  headGlow?: boolean;
  newTailDocked?: boolean;
  chevronPhase: number;
}

export interface TrieRenderState {
  trie: SearchTrie;
  query: string;
  traversedNodes?: TrieNode[];
  isValid: boolean;
  shockwaves?: Array<{ node: TrieNode; t: number; color: string }>;
  nodeScales?: Map<TrieNode, number>;
  shakeOffset?: number;
  shimmerChildren?: boolean;
  pulsePhase?: number;
  activeTip?: TrieNode | null;
  activeEdgeBeam?: { parent: TrieNode; child: TrieNode; prog: number } | null;
  bannerTag?: { text: string; color: string } | null;
}

export function worldToScreen(
  wx: number,
  wy: number,
  w: number,
  h: number,
  vt: ViewTransform
): [number, number] {
  const cx = w / 2;
  const cy = h / 2;
  return [
    (wx - cx) * vt.zoom + cx + vt.panX,
    (wy - cy) * vt.zoom + cy + vt.panY,
  ];
}

export function applyViewTransform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vt: ViewTransform
): void {
  ctx.translate(w / 2 + vt.panX, h / 2 + vt.panY);
  ctx.scale(vt.zoom, vt.zoom);
  ctx.translate(-w / 2, -h / 2);
}

export type RendererHitboxList = Hitbox[];
