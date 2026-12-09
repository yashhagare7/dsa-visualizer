import { describe, expect, it } from "vitest";
import { GraphNetwork, MaxHeapFeed, MessagingQueue, SearchTrie } from "../../engine";
import { StageTimeline } from "../animator";
import { findHitbox } from "../primitives";
import { renderGraphScene } from "../renderGraph";
import { renderHeapScene } from "../renderHeap";
import { renderMessagingScene } from "../renderMessaging";
import { renderTrieScene } from "../renderTrie";
import { ViewTransform } from "../types";

function createMockCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy(
    {
      measureText: (text: string) => ({ width: text.length * 7 }),
      createRadialGradient: () => grad,
      createLinearGradient: () => grad,
      roundRect: noop,
      beginPath: noop,
      closePath: noop,
      moveTo: noop,
      lineTo: noop,
      arc: noop,
      fill: noop,
      stroke: noop,
      fillRect: noop,
      fillText: noop,
      save: noop,
      restore: noop,
      translate: noop,
      scale: noop,
      setLineDash: noop,
      clearRect: noop,
    },
    {
      get(target, prop) {
        if (prop in target) return (target as Record<string | symbol, unknown>)[prop];
        return noop;
      },
      set(target, prop, value) {
        (target as Record<string | symbol, unknown>)[prop] = value;
        return true;
      },
    }
  ) as unknown as CanvasRenderingContext2D;
}

const DEFAULT_VT: ViewTransform = { panX: 0, panY: 0, zoom: 1 };

describe("Canvas 2D Renderers & StageTimeline", () => {
  it("renders GraphNetwork scene with hitboxes and animations", () => {
    const ctx = createMockCtx();
    const graph = new GraphNetwork();
    const mutuals = graph.getMutualConnections("Jordan Lee", "Elena Rostova");
    const res = renderGraphScene(ctx, 800, 600, DEFAULT_VT, {
      graph,
      selectedA: "Jordan Lee",
      selectedB: "Elena Rostova",
      mutuals,
      sharedEdgeProgress: 0.75,
      activePulses: [{ from: "Jordan Lee", to: "Priya Nair", prog: 0.5, color: "#38BDF8" }],
      shockwaves: [{ target: "Priya Nair", t: 0.4, color: "#22C55E" }],
      bfsPath: ["Marcus Vance", "Elena Rostova", "Lucas Meyer"],
      bfsEdgeProgress: 0.8,
      bannerText: "TEST BANNER",
    });

    expect(res.hitboxes.length).toBe(graph.vertexCount());
    const firstHb = res.hitboxes[0];
    const [cx, cy] = firstHb.geom as [number, number, number];
    expect(findHitbox(res.hitboxes, cx, cy)?.payload).toBe(firstHb.payload);

    // Empty graph edge case
    const emptyGraph = new GraphNetwork(false);
    const emptyRes = renderGraphScene(ctx, 800, 600, DEFAULT_VT, {
      graph: emptyGraph,
      selectedA: "",
      selectedB: "",
      mutuals: new Set(),
      sharedEdgeProgress: 1,
    });
    expect(emptyRes.hitboxes).toHaveLength(0);
  });

  it("renders MaxHeapFeed scene with tree nodes, array cells, swaps, and flying nodes", () => {
    const ctx = createMockCtx();
    const heap = new MaxHeapFeed();
    const res = renderHeapScene(ctx, 800, 600, DEFAULT_VT, {
      nodes: heap.treeNodes,
      highlightIdx: 2,
      highlightColor: "#22D3EE",
      swapPair: [0, 1],
      tAnim: 0.5,
      comparisonPair: [0, 2],
      compareProg: 0.7,
      siblingIdx: 1,
      poppedPost: heap.treeNodes[0],
      poppedIndex: 2,
      poppedLabel: "✕ DELETED",
      poppedColor: "#EF4444",
      poppedAlpha: 0.6,
      poppedYOffset: 15,
      bannerText: "HEAP TEST",
    });
    // Tree nodes + bottom array cells
    expect(res.hitboxes.length).toBeGreaterThanOrEqual(heap.treeNodes.length);
  });

  it("renders MessagingQueue scene with DLL pointers, enqueue, and dequeue", () => {
    const ctx = createMockCtx();
    const q = new MessagingQueue();
    const items = q.toArray();
    const res = renderMessagingScene(ctx, 800, 600, DEFAULT_VT, {
      items,
      incoming: items[items.length - 1],
      inX: 600,
      inScale: 1.05,
      inLinkProg: 0.8,
      dequeued: items[0],
      outOff: 30,
      outScale: 0.9,
      outAlpha: 0.8,
      severProg: 0.4,
      queueShift: 40,
      headGlow: true,
      chevronPhase: 1.2,
    });
    expect(res.hitboxes.length).toBeGreaterThanOrEqual(items.length);
  });

  it("renders SearchTrie scene for valid prefixes, misses, and deep windows", () => {
    const ctx = createMockCtx();
    const trie = new SearchTrie();
    const hit = trie.searchPrefix("soft");
    const resHit = renderTrieScene(ctx, 800, 600, DEFAULT_VT, {
      trie,
      query: "soft",
      traversedNodes: hit.traversed,
      isValid: hit.isValid,
      shimmerChildren: true,
      pulsePhase: 0.5,
      activeEdgeBeam: {
        parent: hit.traversed[0],
        child: hit.traversed[1],
        prog: 0.6,
      },
    });
    expect(resHit.hitboxes.length).toBeGreaterThan(0);

    const miss = trie.searchPrefix("xyz");
    const resMiss = renderTrieScene(ctx, 800, 600, DEFAULT_VT, {
      trie,
      query: "xyz",
      traversedNodes: miss.traversed,
      isValid: miss.isValid,
      shakeOffset: 4,
    });
    expect(resMiss.hitboxes.length).toBeGreaterThan(0);
  });

  it("advances and completes StageTimeline stages cleanly", () => {
    const tl = new StageTimeline();
    const seen: number[] = [];
    let completed = false;
    tl.start(
      [
        { durationMs: 100, evaluate: (t) => seen.push(t) },
        { durationMs: 100, evaluate: (t) => seen.push(1 + t) },
      ],
      0,
      { onComplete: () => (completed = true) }
    );
    expect(tl.step(50, 1)).toBe(true);
    expect(tl.step(150, 1)).toBe(true);
    expect(tl.step(250, 1)).toBe(false);
    expect(completed).toBe(true);
    expect(seen).toEqual([0.5, 1.5, 2]);
  });
});
