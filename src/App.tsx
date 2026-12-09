import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Flame,
  MessageSquare,
  Network,
  Pause,
  Play,
  RotateCcw,
  Search,
  StepBack,
  StepForward,
} from "lucide-react";
import {
  BfsPathResult,
  easeInOutCubic,
  easeOutBack,
  easeOutBounce,
  easeOutQuart,
  FeedPost,
  GraphNetwork,
  lerp,
  lerpColor,
  MaxHeapFeed,
  MessagePacket,
  MessagingQueue,
  SearchTrie,
  TrieNode,
} from "./engine";
import { EngineCanvas, EngineCanvasHandle } from "./canvas/EngineCanvas";
import { StageTimeline, TimelineState } from "./canvas/animator";
import { ENGINE_COLORS, Hitbox } from "./canvas/primitives";
import { computeGraphCoords, renderGraphScene } from "./canvas/renderGraph";
import { renderHeapScene } from "./canvas/renderHeap";
import { computeMessagingLayout, renderMessagingScene } from "./canvas/renderMessaging";
import { renderTrieScene } from "./canvas/renderTrie";
import {
  GraphRenderState,
  HeapRenderState,
  MessagingRenderState,
  TrieRenderState,
  ViewTransform,
} from "./canvas/types";
import { NetworkTab } from "./components/NetworkTab";
import { FeedTab } from "./components/FeedTab";
import { MessagingTab } from "./components/MessagingTab";
import { SearchTab } from "./components/SearchTab";
import {
  matchNodeShortcut,
  pickNextQuickMember,
  pickQuickPost,
} from "./shortcuts/nodeShortcuts";

type TabId = "network" | "feed" | "messaging" | "search";

type TimelineStage = Parameters<StageTimeline["start"]>[0][number];

function buildHeapifyStages(
  initialNodes: FeedPost[],
  swaps: Array<[number, number]>,
  direction: "up" | "down",
  settledIdx: number,
  settleBanner: string,
  settleStatus: string,
  onFrame: (state: HeapRenderState) => void
): TimelineStage[] {
  const nodesSeq: FeedPost[][] = [initialNodes.map((p) => ({ ...p }))];
  for (const [aIdx, bIdx] of swaps) {
    const nxt = nodesSeq[nodesSeq.length - 1].map((p) => ({ ...p }));
    const tmp = nxt[aIdx];
    nxt[aIdx] = nxt[bIdx];
    nxt[bIdx] = tmp;
    nodesSeq.push(nxt);
  }

  const stages: TimelineStage[] = [];
  swaps.forEach(([aIdx, bIdx], si) => {
    const snap = nodesSeq[si];
    const ap = snap[aIdx];
    const bp = snap[bIdx];

    if (direction === "up") {
      stages.push({
        durationMs: 360,
        statusText: `Invariant Check: Child (${ap.score}) > Parent (${bp.score}) → Heapify-Up Swap!`,
        evaluate: (t) => {
          const pulse = 1 + 0.08 * Math.sin(t * Math.PI * 2);
          onFrame({
            nodes: snap,
            comparisonPair: [aIdx, bIdx],
            compareProg: easeOutQuart(t),
            highlightIdx: aIdx,
            highlightColor: ENGINE_COLORS.yellow,
            nodeScales: { [aIdx]: pulse, [bIdx]: pulse },
            bannerText: `COMPARE [${aIdx}] vs [${bIdx}]: ${ap.score} > ${bp.score}  ->  SWAP`,
          });
        },
      });
      stages.push({
        durationMs: 440,
        evaluate: (t) => {
          onFrame({
            nodes: snap,
            swapPair: [aIdx, bIdx],
            tAnim: t,
            arcDir: 1,
            bannerText: `SWAPPING: Sifting node up [${aIdx}] -> [${bIdx}]`,
          });
        },
      });
    } else {
      const lChild = 2 * aIdx + 1;
      const rChild = 2 * aIdx + 2;
      const sib =
        bIdx === lChild && rChild < snap.length
          ? rChild
          : bIdx === rChild && lChild < snap.length
            ? lChild
            : null;
      stages.push({
        durationMs: 370,
        statusText: `Invariant Check: Parent (${ap.score}) < Child (${bp.score}) → Sifting Down!`,
        evaluate: (t) => {
          const pulse = 1 + 0.08 * Math.sin(t * Math.PI * 2);
          onFrame({
            nodes: snap,
            comparisonPair: [aIdx, bIdx],
            compareProg: easeOutQuart(t),
            siblingIdx: sib,
            highlightIdx: aIdx,
            highlightColor: ENGINE_COLORS.yellow,
            nodeScales: { [aIdx]: pulse, [bIdx]: pulse },
            bannerText: `SIFT-DOWN [${aIdx}] (${ap.score}) < Larger Child [${bIdx}] (${bp.score})  ->  SWAP`,
          });
        },
      });
      stages.push({
        durationMs: 430,
        evaluate: (t) => {
          onFrame({
            nodes: snap,
            swapPair: [aIdx, bIdx],
            tAnim: t,
            arcDir: -1,
            bannerText: `SIFTING DOWN: Swapping [${aIdx}] -> [${bIdx}]`,
          });
        },
      });
    }
  });

  stages.push({
    durationMs: 390,
    statusText: settleStatus,
    evaluate: (t) => {
      const waves: NonNullable<HeapRenderState["shockwaves"]> = [
        { target: settledIdx, t, color: ENGINE_COLORS.green },
      ];
      if (direction === "down" && settledIdx !== 0) {
        waves.unshift({ target: 0, t, color: ENGINE_COLORS.green });
      }
      const scales: Record<number, number> = {
        [settledIdx]: 1 + 0.24 * (1 - easeOutBounce(t)),
      };
      if (direction === "down" && settledIdx !== 0) {
        scales[0] = 1 + 0.14 * Math.sin(t * Math.PI);
      }
      onFrame({
        nodes: nodesSeq[nodesSeq.length - 1],
        highlightIdx: direction === "down" && settledIdx === 0 ? 0 : settledIdx,
        highlightColor: ENGINE_COLORS.green,
        nodeScales: scales,
        shockwaves: waves,
        bannerText: settleBanner,
      });
    },
  });

  return stages;
}

const TABS: Array<{ id: TabId; label: string; icon: React.ReactNode; shortcut: string }> = [
  { id: "network", label: "Network", icon: <Network size={14} />, shortcut: "Alt+1" },
  { id: "feed", label: "Feed", icon: <Flame size={14} />, shortcut: "Alt+2" },
  { id: "messaging", label: "Messaging", icon: <MessageSquare size={14} />, shortcut: "Alt+3" },
  { id: "search", label: "Search", icon: <Search size={14} />, shortcut: "Alt+4" },
];

export const App: React.FC = () => {
  // Core DSA engines (persistent refs)
  const graphRef = useRef<GraphNetwork>(new GraphNetwork());
  const heapRef = useRef<MaxHeapFeed>(new MaxHeapFeed());
  const msgRef = useRef<MessagingQueue>(new MessagingQueue());
  const trieRef = useRef<SearchTrie>(new SearchTrie());

  const timelineRef = useRef<StageTimeline>(new StageTimeline());
  const canvasRef = useRef<EngineCanvasHandle>(null);

  const [activeTab, setActiveTab] = useState<TabId>("network");
  const [speed, setSpeed] = useState<number>(1);
  const speedRef = useRef<number>(1);
  speedRef.current = speed;
  const [timelineState, setTimelineState] = useState<TimelineState>(() =>
    timelineRef.current.getState()
  );

  useEffect(() => {
    const timeline = timelineRef.current;
    timeline.setStateListener(setTimelineState);
    setTimelineState(timeline.getState());
    return () => timeline.setStateListener(undefined);
  }, []);

  const [opsCount, setOpsCount] = useState(0);
  const [statusText, setStatusText] = useState(
    "Engine ready. Click graph nodes or select two members to inspect mutuals."
  );

  // Resizable Split Pane
  const [leftWidth, setLeftWidth] = useState(468);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // Network Tab State
  const [, setGraphVersion] = useState(0);
  const [connA, setConnA] = useState("Jordan Lee");
  const [connB, setConnB] = useState("Elena Rostova");
  const [inspectA, setInspectA] = useState("Jordan Lee");
  const [inspectB, setInspectB] = useState("Elena Rostova");
  const [mutualResult, setMutualResult] = useState<{
    u1: string;
    u2: string;
    mutuals: string[];
  } | null>(null);
  const [bfsResult, setBfsResult] = useState<BfsPathResult | null>(null);
  const [selectedNetworkNode, setSelectedNetworkNode] = useState<string | null>(null);

  // Feed Tab State
  const [, setHeapVersion] = useState(0);
  const [selectedHeapIdx, setSelectedHeapIdx] = useState<number | null>(null);
  const [lastPopped, setLastPopped] = useState<FeedPost | null>(null);

  // Messaging Tab State
  const [, setMsgVersion] = useState(0);

  // Search Tab State
  const [searchQuery, setSearchQuery] = useState("");
  const [, setTrieVersion] = useState(0);
  const prevTraversedRef = useRef<TrieNode[]>([]);

  // Imperative Canvas States (updated at 60fps with zero React re-renders)
  const graphFrameRef = useRef<GraphRenderState>({
    graph: graphRef.current,
    selectedA: "Jordan Lee",
    selectedB: "Elena Rostova",
    mutuals: new Set(),
    sharedEdgeProgress: 1,
  });
  const prevGraphCoordsRef = useRef<Record<string, [number, number]>>({});

  const heapFrameRef = useRef<HeapRenderState>({
    nodes: heapRef.current.treeNodes,
  });

  const msgFrameRef = useRef<MessagingRenderState>({
    items: msgRef.current.toArray(),
    chevronPhase: 0,
  });

  const trieFrameRef = useRef<TrieRenderState>({
    trie: trieRef.current,
    query: "",
    isValid: true,
  });

  const pulseStartRef = useRef<number>(performance.now());
  const chevronT0Ref = useRef<number>(performance.now());

  // Resizable splitter drag listeners
  useEffect(() => {
    if (!isDraggingSplit) return;
    const onMove = (e: MouseEvent) => {
      const next = Math.max(400, Math.min(window.innerWidth - 460, e.clientX - 10));
      setLeftWidth(next);
    };
    const onUp = () => setIsDraggingSplit(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [isDraggingSplit]);

  const bumpOps = useCallback(() => setOpsCount((c) => c + 1), []);

  const switchTab = useCallback(
    (tab: TabId) => {
      timelineRef.current.cancel({ clearPaused: true });
      setActiveTab(tab);
      pulseStartRef.current = performance.now();
      canvasRef.current?.resetView();

      if (tab === "network") {
        graphFrameRef.current = {
          graph: graphRef.current,
          selectedA: inspectA,
          selectedB: inspectB,
          mutuals: new Set(mutualResult?.mutuals ?? []),
          sharedEdgeProgress: 1,
          bfsPath: bfsResult?.path,
          bfsEdgeProgress: 1,
        };
        setStatusText("Graph view active. Click nodes or select two members to inspect mutuals.");
      } else if (tab === "feed") {
        heapFrameRef.current = {
          nodes: heapRef.current.treeNodes,
          highlightIdx: selectedHeapIdx,
          highlightColor: ENGINE_COLORS.cyan,
        };
        setStatusText("Complete binary tree + array view. Root [0] = max engagement score.");
      } else if (tab === "messaging") {
        msgFrameRef.current = {
          items: msgRef.current.toArray(),
          chevronPhase: 0,
        };
        setStatusText("Horizontal FIFO pipeline. First in, first out in strict O(1).");
      } else if (tab === "search") {
        const res = trieRef.current.searchPrefix(searchQuery);
        trieFrameRef.current = {
          trie: trieRef.current,
          query: searchQuery,
          traversedNodes: res.traversed,
          isValid: res.isValid,
          shimmerChildren: res.isValid && Boolean(searchQuery),
        };
        setStatusText("Tidy Trie view. Type to trace O(L) prefix traversal in real time.");
      }
    },
    [bfsResult, inspectA, inspectB, mutualResult, searchQuery, selectedHeapIdx]
  );

  // =========================================================================
  // 1. NETWORK ACTIONS & ANIMATIONS
  // =========================================================================
  const syncUserSelectorsAfterChange = useCallback(
    (preferredA?: string) => {
      const users = graphRef.current.getUsers();
      setGraphVersion((v) => v + 1);
      if (preferredA && users.includes(preferredA)) {
        setConnA(preferredA);
      } else if (!users.includes(connA)) {
        setConnA(users[0] ?? "");
      }
      if (!users.includes(connB)) setConnB(users[1] ?? users[0] ?? "");
      if (!users.includes(inspectA)) setInspectA(users[0] ?? "");
      if (!users.includes(inspectB)) setInspectB(users[1] ?? users[0] ?? "");
    },
    [connA, connB, inspectA, inspectB]
  );

  const handleAddUser = useCallback(
    (name: string, role: string): string | null => {
      const clean = name.trim();
      if (!clean) return "Please enter a member name.";
      if (!graphRef.current.addUser(clean, role)) {
        return `'${clean}' already exists in the graph.`;
      }
      bumpOps();
      setMutualResult(null);
      setBfsResult(null);
      setSelectedNetworkNode(clean);
      syncUserSelectorsAfterChange(clean);
      if (clean !== inspectB) {
        setInspectA(clean);
      }
      setStatusText(`Added member '${clean}' (${role || "LinkedIn Member"}) in O(1).`);

      const prevCoords = { ...prevGraphCoordsRef.current };
      const users = graphRef.current.getUsers();
      const canvasEl = typeof document !== "undefined" ? document.querySelector("canvas") : null;
      const w = canvasEl?.clientWidth || 720;
      const h = canvasEl?.clientHeight || 560;
      const ctx = canvasEl?.getContext("2d");
      const targetCoords = ctx
        ? computeGraphCoords(ctx, users, w, h).coords
        : prevCoords;

      timelineRef.current.start(
        [
          {
            durationMs: 480,
            evaluate: (t) => {
              const e = easeOutQuart(t);
              const interp: Record<string, [number, number]> = {};
              for (const u of users) {
                const tc = targetCoords[u];
                if (!tc) continue;
                const oc = prevCoords[u];
                interp[u] = oc ? [lerp(oc[0], tc[0], e), lerp(oc[1], tc[1], e)] : tc;
              }
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: "",
                selectedB: "",
                mutuals: new Set(),
                sharedEdgeProgress: 1,
                overrideCoords: interp,
                nodeScales: { [clean]: Math.max(0.08, easeOutBack(t)) },
                shockwaves: [{ target: clean, t, color: ENGINE_COLORS.cyan }],
                bannerText: `MEMBER ADDED: '${clean}' inserted into Adjacency List in O(1)`,
              };
            },
          },
        ],
        performance.now(),
        {
          onComplete: () => {
            graphFrameRef.current = {
              graph: graphRef.current,
              selectedA: clean,
              selectedB: inspectB,
              mutuals: new Set(),
              sharedEdgeProgress: 1,
            };
          },
        }
      );
      return null;
    },
    [bumpOps, inspectB, syncUserSelectorsAfterChange]
  );

  const handleRemoveUser = useCallback(
    (name: string) => {
      if (!graphRef.current.removeUser(name)) return;
      timelineRef.current.cancel({ clearPaused: true });
      bumpOps();
      setMutualResult(null);
      setBfsResult(null);
      setSelectedNetworkNode((prev) => (prev === name ? null : prev));
      syncUserSelectorsAfterChange();
      setStatusText(`Removed '${name}' and purged incident edges.`);

      const prevCoords = { ...prevGraphCoordsRef.current };
      const removedPos = prevCoords[name];
      const remainingUsers = graphRef.current.getUsers();
      const canvasEl = typeof document !== "undefined" ? document.querySelector("canvas") : null;
      const w = canvasEl?.clientWidth || 720;
      const h = canvasEl?.clientHeight || 560;
      const ctx = canvasEl?.getContext("2d");
      const targetCoords = ctx
        ? computeGraphCoords(ctx, remainingUsers, w, h).coords
        : null;

      if (removedPos && targetCoords) {
        timelineRef.current.start(
          [
            {
              durationMs: 360,
              evaluate: (t) => {
                const e = easeOutQuart(t);
                const interp: Record<string, [number, number]> = {};
                for (const u of remainingUsers) {
                  const tc = targetCoords[u];
                  if (!tc) continue;
                  const oc = prevCoords[u];
                  interp[u] = oc ? [lerp(oc[0], tc[0], e), lerp(oc[1], tc[1], e)] : tc;
                }
                graphFrameRef.current = {
                  graph: graphRef.current,
                  selectedA: "",
                  selectedB: "",
                  mutuals: new Set(),
                  sharedEdgeProgress: 1,
                  overrideCoords: interp,
                  shockwaves: [{ target: removedPos, t, color: ENGINE_COLORS.red }],
                  bannerText: `MEMBER REMOVED: '${name}' & incident edges purged`,
                };
              },
            },
          ],
          performance.now(),
          {
            onComplete: () => {
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: "",
                selectedB: "",
                mutuals: new Set(),
                sharedEdgeProgress: 1,
              };
            },
          }
        );
      } else {
        graphFrameRef.current = {
          graph: graphRef.current,
          selectedA: "",
          selectedB: "",
          mutuals: new Set(),
          sharedEdgeProgress: 1,
        };
      }
    },
    [bumpOps, syncUserSelectorsAfterChange]
  );

  const handleLinkPair = useCallback(
    (u: string, v: string): string | null => {
      if (!u || !v) return "Select two members.";
      if (u === v) return "Cannot connect a member to themselves.";
      if (!graphRef.current.addConnection(u, v)) return "Connection already exists.";
      bumpOps();
      setMutualResult(null);
      setBfsResult(null);
      setGraphVersion((x) => x + 1);
      setStatusText(`Connected '${u.split(" ")[0]}' ↔ '${v.split(" ")[0]}' in O(1).`);

      timelineRef.current.start(
        [
          {
            durationMs: 580,
            evaluate: (t) => {
              if (t < 0.55) {
                const p = easeOutQuart(t / 0.55) * 0.5;
                graphFrameRef.current = {
                  graph: graphRef.current,
                  selectedA: u,
                  selectedB: v,
                  mutuals: new Set(),
                  sharedEdgeProgress: 0,
                  suppressedEdge: [u, v],
                  activePulses: [
                    { from: u, to: v, prog: p, color: ENGINE_COLORS.cyan },
                    { from: v, to: u, prog: p, color: ENGINE_COLORS.blue },
                  ],
                  bannerText: `LINKING: Adding undirected edge '${u.split(" ")[0]}' ↔ '${v.split(" ")[0]}'`,
                };
              } else {
                const bt = (t - 0.55) / 0.45;
                const coords = prevGraphCoordsRef.current;
                const waves: GraphRenderState["shockwaves"] = [
                  { target: u, t: bt, color: ENGINE_COLORS.blue },
                  { target: v, t: bt, color: ENGINE_COLORS.cyan },
                ];
                if (coords[u] && coords[v]) {
                  waves.push({
                    target: [(coords[u][0] + coords[v][0]) / 2, (coords[u][1] + coords[v][1]) / 2],
                    t: bt,
                    color: ENGINE_COLORS.yellow,
                  });
                }
                graphFrameRef.current = {
                  graph: graphRef.current,
                  selectedA: u,
                  selectedB: v,
                  mutuals: new Set(),
                  sharedEdgeProgress: 0,
                  shockwaves: waves,
                  highlightedEdge: { u, v, color: ENGINE_COLORS.cyan, strength: 1 - bt * 0.4 },
                  bannerText: `✓ LINKED: O(1) symmetric insert into adj[${u.split(" ")[0]}] & adj[${v.split(" ")[0]}]`,
                };
              }
            },
          },
        ],
        performance.now(),
        {
          onComplete: () => {
            graphFrameRef.current = {
              graph: graphRef.current,
              selectedA: u,
              selectedB: v,
              mutuals: new Set(),
              sharedEdgeProgress: 1,
            };
          },
        }
      );
      return null;
    },
    [bumpOps]
  );

  const handleUnlinkPair = useCallback(
    (u: string, v: string): string | null => {
      if (!u || !v) return "Select two members.";
      if (!graphRef.current.removeConnection(u, v)) return "No connection exists between them.";
      bumpOps();
      setMutualResult(null);
      setBfsResult(null);
      setGraphVersion((x) => x + 1);
      setStatusText(`Unlinked '${u.split(" ")[0]}' and '${v.split(" ")[0]}' in O(1).`);

      timelineRef.current.start(
        [
          {
            durationMs: 440,
            evaluate: (t) => {
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u,
                selectedB: v,
                mutuals: new Set(),
                sharedEdgeProgress: 0,
                shockwaves: [
                  { target: u, t, color: ENGINE_COLORS.red },
                  { target: v, t, color: ENGINE_COLORS.red },
                ],
                severingEdge: { u, v, t },
                bannerText: `UNLINKING: Removing edge '${u.split(" ")[0]}' ↔ '${v.split(" ")[0]}' in O(1)`,
              };
            },
          },
        ],
        performance.now(),
        {
          onComplete: () => {
            graphFrameRef.current = {
              graph: graphRef.current,
              selectedA: u,
              selectedB: v,
              mutuals: new Set(),
              sharedEdgeProgress: 1,
            };
          },
        }
      );
      return null;
    },
    [bumpOps]
  );

  const handleCheckMutuals = useCallback(
    (u1: string, u2: string) => {
      if (!u1 || !u2) return;
      setBfsResult(null);
      if (u1 === u2) {
        timelineRef.current.cancel({ clearPaused: true });
        setMutualResult({ u1, u2, mutuals: [] });
        setStatusText(`Member A and B are both ${u1}. Select two distinct members.`);
        graphFrameRef.current = {
          graph: graphRef.current,
          selectedA: u1,
          selectedB: u2,
          mutuals: new Set(),
          sharedEdgeProgress: 1,
        };
        return;
      }

      bumpOps();
      const mutualSet = graphRef.current.getMutualConnections(u1, u2);
      const sortedMutuals = Array.from(mutualSet).sort();
      setMutualResult({ u1, u2, mutuals: sortedMutuals });

      const adjA = graphRef.current.adj.get(u1) ?? new Set<string>();
      const adjB = graphRef.current.adj.get(u2) ?? new Set<string>();
      const aSmaller = adjA.size <= adjB.size;
      const smallU = aSmaller ? u1 : u2;
      const largeU = aSmaller ? u2 : u1;
      const smallAdj = aSmaller ? adjA : adjB;
      const smallCol = aSmaller ? ENGINE_COLORS.blue : ENGINE_COLORS.cyan;
      const largeCol = aSmaller ? ENGINE_COLORS.cyan : ENGINE_COLORS.blue;

      timelineRef.current.start(
        [
          {
            durationMs: 480,
            statusText: `[Phase 1/3] |adj[${u1.split(" ")[0]}]|=${adjA.size} vs |adj[${u2.split(" ")[0]}]|=${adjB.size} — Selecting smaller set '${smallU.split(" ")[0]}'…`,
            evaluate: (t) => {
              const e = easeOutQuart(t);
              const sc = 1 + 0.28 * Math.sin(t * Math.PI);
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u1,
                selectedB: u2,
                mutuals: new Set(),
                sharedEdgeProgress: 0,
                shockwaves: [
                  { target: u1, t: e, color: ENGINE_COLORS.blue },
                  { target: u2, t: e, color: ENGINE_COLORS.cyan },
                ],
                nodeScales: { [u1]: sc, [u2]: sc },
                bannerText: `SCANNING: |adj[${u1.split(" ")[0]}]|=${adjA.size} vs |adj[${u2.split(" ")[0]}]|=${adjB.size}  ->  Probing '${smallU.split(" ")[0]}'`,
              };
            },
          },
          {
            durationMs: 740,
            statusText: `[Phase 2/3] Probing ${smallAdj.size} neighbor(s) of '${smallU.split(" ")[0]}' in O(1) hash lookup…`,
            evaluate: (t) => {
              const e = easeInOutCubic(t);
              const pulses: Array<{ from: string; to: string; prog: number; color: string }> = [];
              for (const nb of smallAdj) {
                pulses.push({ from: smallU, to: nb, prog: e, color: smallCol });
              }
              if (t > 0.35 && mutualSet.size > 0) {
                const cp = easeOutQuart((t - 0.35) / 0.65);
                for (const m of mutualSet) {
                  pulses.push({ from: largeU, to: m, prog: cp, color: largeCol });
                }
              }
              const tint: Record<string, string> = {};
              if (t > 0.28) {
                const strength = (t - 0.28) / 0.72;
                for (const nb of smallAdj) {
                  if (nb === largeU) continue;
                  if (mutualSet.has(nb) && t > 0.55) {
                    tint[nb] = lerpColor(ENGINE_COLORS.card, "#065F46", (t - 0.55) / 0.45);
                  } else {
                    tint[nb] = lerpColor(ENGINE_COLORS.card, "#1E3A8A", strength * 0.65);
                  }
                }
              }
              const sparks: GraphRenderState["shockwaves"] = [];
              if (t > 0.62) {
                const sp = (t - 0.62) / 0.38;
                for (const m of mutualSet) {
                  sparks.push({ target: m, t: sp, color: ENGINE_COLORS.green });
                }
              }
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u1,
                selectedB: u2,
                mutuals: new Set(),
                sharedEdgeProgress: 0,
                activePulses: pulses,
                highlightTint: tint,
                shockwaves: sparks,
                bannerText: `INTERSECTING: Probing ${smallAdj.size} edge(s) of '${smallU.split(" ")[0]}' against adj[${largeU.split(" ")[0]}]`,
              };
            },
          },
          {
            durationMs: 760,
            statusText:
              mutualSet.size > 0
                ? `✓ [Phase 3/3] Found ${mutualSet.size} mutual connection(s): ${sortedMutuals.join(", ")}`
                : `Intersection → ∅ (No shared connections between '${u1.split(" ")[0]}' and '${u2.split(" ")[0]}').`,
            evaluate: (t) => {
              const e = easeOutQuart(t);
              const waves: GraphRenderState["shockwaves"] = [];
              const scales: Record<string, number> = { [u1]: 1, [u2]: 1 };
              const tint: Record<string, string> = {};
              if (t < 0.38) {
                const fk = 1 - t / 0.38;
                for (const nb of smallAdj) {
                  if (nb !== u1 && nb !== u2 && !mutualSet.has(nb)) {
                    tint[nb] = lerpColor(ENGINE_COLORS.card, "#1E3A8A", fk * 0.65);
                  }
                }
              }
              if (mutualSet.size > 0) {
                for (const m of mutualSet) {
                  waves.push({ target: m, t, color: ENGINE_COLORS.green });
                  scales[m] = 1 + 0.3 * (1 - easeOutBounce(Math.min(1, t * 1.15)));
                }
              } else {
                waves.push({ target: u1, t, color: ENGINE_COLORS.red });
                waves.push({ target: u2, t, color: ENGINE_COLORS.red });
              }
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u1,
                selectedB: u2,
                mutuals: mutualSet,
                revealedMutuals: t > 0.08 ? mutualSet : new Set(),
                sharedEdgeProgress: e,
                shockwaves: waves,
                nodeScales: scales,
                highlightTint: tint,
                bannerText:
                  mutualSet.size > 0
                    ? `✓ MUTUAL DISCOVERY: ${mutualSet.size} Mutual(s) in O(min(deg(A), deg(B)))`
                    : `✗ EMPTY SET: adj[${u1.split(" ")[0]}] ∩ adj[${u2.split(" ")[0]}] = ∅`,
              };
            },
          },
        ],
        performance.now(),
        {
          onStatus: setStatusText,
          onComplete: () => {
            pulseStartRef.current = performance.now();
            graphFrameRef.current = {
              graph: graphRef.current,
              selectedA: u1,
              selectedB: u2,
              mutuals: mutualSet,
              sharedEdgeProgress: 1,
            };
          },
        }
      );
    },
    [bumpOps]
  );

  const handleFindShortestPath = useCallback(
    (u1: string, u2: string) => {
      if (!u1 || !u2) return;
      bumpOps();
      setMutualResult(null);
      const res = graphRef.current.findShortestPathBFS(u1, u2);
      setBfsResult(res);

      if (!res) {
        setStatusText(`No path exists between '${u1}' and '${u2}' (disconnected components).`);
        graphFrameRef.current = {
          graph: graphRef.current,
          selectedA: u1,
          selectedB: u2,
          mutuals: new Set(),
          sharedEdgeProgress: 0,
          bannerText: `✗ DISCONNECTED: No BFS path from '${u1.split(" ")[0]}' to '${u2.split(" ")[0]}'`,
        };
        return;
      }

      timelineRef.current.start(
        [
          {
            durationMs: 650,
            statusText: `[BFS Wavefront] Exploring ${res.visitedOrder.length} vertices in O(V + E)…`,
            evaluate: (t) => {
              const visCount = Math.max(1, Math.ceil(t * res.visitedOrder.length));
              const visited = new Set(res.visitedOrder.slice(0, visCount));
              const latest = res.visitedOrder[visCount - 1];
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u1,
                selectedB: u2,
                mutuals: new Set(),
                sharedEdgeProgress: 0,
                bfsVisited: visited,
                shockwaves: latest ? [{ target: latest, t: (t * res.visitedOrder.length) % 1, color: ENGINE_COLORS.cyan }] : [],
                bannerText: `BFS WAVEFRONT: Visited ${visCount}/${res.visitedOrder.length} members`,
              };
            },
          },
          {
            durationMs: 680,
            statusText: `✓ Shortest Path (${res.degree}° degree): ${res.path.join(" → ")}`,
            evaluate: (t) => {
              graphFrameRef.current = {
                graph: graphRef.current,
                selectedA: u1,
                selectedB: u2,
                mutuals: new Set(),
                sharedEdgeProgress: 0,
                bfsPath: res.path,
                bfsEdgeProgress: easeOutQuart(t),
                bfsVisited: new Set(res.visitedOrder),
                shockwaves: [{ target: u2, t, color: ENGINE_COLORS.purple }],
                bannerText: `✓ ${res.degree}° DEGREE PATH: ${res.path.map((n) => n.split(" ")[0]).join(" → ")}`,
              };
            },
          },
        ],
        performance.now(),
        {
          onStatus: setStatusText,
          onComplete: () => {
            pulseStartRef.current = performance.now();
            graphFrameRef.current = {
              graph: graphRef.current,
              selectedA: u1,
              selectedB: u2,
              mutuals: new Set(),
              sharedEdgeProgress: 0,
              bfsPath: res.path,
              bfsEdgeProgress: 1,
            };
          },
        }
      );
    },
    [bumpOps]
  );

  // =========================================================================
  // 2. MAX-HEAP FEED ACTIONS & ANIMATIONS
  // =========================================================================
  const playHeapifyUp = useCallback(
    (post: FeedPost, initialNodes: FeedPost[], swaps: Array<[number, number]>, verb = "NEW POST") => {
      const startIdx = initialNodes.findIndex((p) => p.postId === post.postId);
      const leaf = startIdx >= 0 ? startIdx : initialNodes.length - 1;
      const finalIdx = swaps.length > 0 ? swaps[swaps.length - 1][1] : leaf;

      const stages: TimelineStage[] = [
        {
          durationMs: 420,
          evaluate: (t) => {
            heapFrameRef.current = {
              nodes: initialNodes,
              highlightIdx: leaf,
              highlightColor: ENGINE_COLORS.purple,
              nodeScales: { [leaf]: Math.max(0.08, easeOutBack(t)) },
              shockwaves: [{ target: leaf, t, color: ENGINE_COLORS.purple }],
              bannerText: `${verb}: '${post.author.split(" ")[0]}' (Score ${post.score}) at [${leaf}]`,
            };
          },
        },
        ...buildHeapifyStages(
          initialNodes,
          swaps,
          "up",
          finalIdx,
          `✓ MAX-HEAP INVARIANT RESTORED at index [${finalIdx}]`,
          `Heapify-Up settled at index [${finalIdx}]. Max-heap invariant restored.`,
          (st) => {
            heapFrameRef.current = st;
          }
        ),
      ];

      timelineRef.current.start(stages, performance.now(), {
        onStatus: setStatusText,
        onComplete: () => {
          pulseStartRef.current = performance.now();
          heapFrameRef.current = { nodes: heapRef.current.treeNodes };
        },
      });
    },
    []
  );

  const handlePublishPost = useCallback(
    (author: string, content: string, score: number) => {
      timelineRef.current.cancel();
      bumpOps();
      setLastPopped(null);
      setSelectedHeapIdx(null);
      const trace = heapRef.current.prepareInsert(author, content, score);
      setHeapVersion((v) => v + 1);
      setStatusText(`New post at leaf (score=${trace.post.score}). Heapify-Up: ${trace.swaps.length} swap(s)…`);
      playHeapifyUp(trace.post, trace.initialNodes, trace.swaps, "NEW POST");
    },
    [bumpOps, playHeapifyUp]
  );

  const handleViralPost = useCallback(() => {
    const authors = [
      "Jordan Lee",
      "Priya Nair",
      "Marcus Vance",
      "Lucas Meyer",
      "Elena Rostova",
      "Chloe Bennett",
    ];
    const topics = [
      "Announcing our next-gen neural architecture for real-time reasoning!",
      "Honored to collaborate with our global distributed systems team.",
      "Scaling laws continue to unlock remarkable efficiency gains.",
      "Excited to open-source our high-throughput inference engine.",
    ];
    const author = authors[Math.floor(Math.random() * authors.length)];
    const content = topics[Math.floor(Math.random() * topics.length)];
    const score = 880 + Math.floor(Math.random() * 470);
    handlePublishPost(author, content, score);
  }, [handlePublishPost]);

  const handleBoostPost = useCallback(
    (idx: number) => {
      timelineRef.current.cancel();
      const trace = heapRef.current.boostPost(idx, 150);
      if (!trace) return;
      bumpOps();
      setLastPopped(null);
      setSelectedHeapIdx(null);
      setHeapVersion((v) => v + 1);
      setStatusText(`Boosted ${trace.post.author} (+150 → ${trace.post.score}). Heapify-Up: ${trace.swaps.length} swap(s)…`);
      playHeapifyUp(trace.post, trace.initialNodes, trace.swaps, "BOOST +150");
    },
    [bumpOps, playHeapifyUp]
  );

  const handleExtractTop = useCallback(() => {
    timelineRef.current.cancel();
    const trace = heapRef.current.prepareExtract();
    if (!trace) return;
    bumpOps();
    setSelectedHeapIdx(null);
    setLastPopped(trace.popped);
    setHeapVersion((v) => v + 1);

    const { popped, preNodes, postFillNodes, swaps } = trace;
    const nPre = preNodes.length;
    setStatusText(`Extracted max: ${popped.author} (score=${popped.score}). Heapify-down: ${swaps.length} swap(s)…`);

    const stages: Parameters<StageTimeline["start"]>[0] = [
      {
        durationMs: 580,
        evaluate: (t) => {
          const lastIdx = nPre - 1;
          const lastPost = nPre > 1 ? preNodes[lastIdx] : null;
          const flyT = Math.max(0, (t - 0.18) / 0.82);
          const hidden = lastPost && lastIdx > 0 && flyT > 0 ? new Set([0, lastIdx]) : new Set([0]);
          heapFrameRef.current = {
            nodes: preNodes,
            poppedPost: popped,
            poppedYOffset: easeOutQuart(t) * 34,
            poppedAlpha: Math.max(0, 1 - t),
            hiddenIndices: hidden,
            flyingNode: lastPost && lastIdx > 0 && flyT > 0 ? { post: lastPost, fromIdx: lastIdx, toIdx: 0, t: flyT } : null,
            bannerText:
              lastPost && lastIdx > 0
                ? `★ EXTRACT MAX (${popped.score})  |  Leaf [${lastIdx}] -> Root [0]`
                : `★ POPPED MAX: '${popped.author}' (Score ${popped.score})`,
          };
        },
      },
    ];

    if (nPre > 1) {
      const settledIdx = swaps.length > 0 ? swaps[swaps.length - 1][1] : 0;
      stages.push(
        ...buildHeapifyStages(
          postFillNodes,
          swaps,
          "down",
          settledIdx,
          "✓ HEAP PROPERTY RESTORED: New Max Root Established",
          "Heapify-Down complete. New max root established.",
          (st) => {
            heapFrameRef.current = st;
          }
        )
      );
    }

    timelineRef.current.start(stages, performance.now(), {
      onStatus: setStatusText,
      onComplete: () => {
        pulseStartRef.current = performance.now();
        heapFrameRef.current = { nodes: heapRef.current.treeNodes };
      },
    });
  }, [bumpOps]);

  const handleRemoveHeapNode = useCallback(
    (idx: number) => {
      timelineRef.current.cancel();
      const trace = heapRef.current.prepareRemove(idx);
      if (!trace) return;
      bumpOps();
      setSelectedHeapIdx(null);
      setLastPopped(null);
      setHeapVersion((v) => v + 1);

      const { removed, removedIndex, preNodes, postFillNodes, direction, swaps } = trace;
      const nPre = preNodes.length;
      const wasLast = removedIndex === nPre - 1;
      setStatusText(
        `Deleted [${removedIndex}] ${removed.author} (score=${removed.score}). ${
          swaps.length > 0
            ? `Heapify-${direction}: ${swaps.length} swap(s)…`
            : "Heap invariant preserved."
        }`
      );

      const stages: TimelineStage[] = [
        {
          durationMs: wasLast ? 440 : 560,
          evaluate: (t) => {
            const lastIdx = nPre - 1;
            const lastPost = !wasLast ? preNodes[lastIdx] : null;
            const flyT = !wasLast ? Math.max(0, (t - 0.18) / 0.82) : 0;
            const hidden =
              lastPost && flyT > 0 ? new Set([removedIndex, lastIdx]) : new Set([removedIndex]);
            heapFrameRef.current = {
              nodes: preNodes,
              poppedPost: removed,
              poppedIndex: removedIndex,
              poppedLabel: "✕ DELETED",
              poppedColor: ENGINE_COLORS.red,
              poppedYOffset: easeOutQuart(t) * 34,
              poppedAlpha: Math.max(0, 1 - t),
              hiddenIndices: hidden,
              flyingNode:
                lastPost && flyT > 0
                  ? { post: lastPost, fromIdx: lastIdx, toIdx: removedIndex, t: flyT }
                  : null,
              bannerText: lastPost
                ? `✕ DELETE [${removedIndex}] (${removed.score})  |  Leaf [${lastIdx}] -> [${removedIndex}]`
                : `✕ DELETED NODE [${removedIndex}]: '${removed.author}' (Score ${removed.score})`,
            };
          },
        },
      ];

      if (!wasLast && postFillNodes.length > 0) {
        if (direction === "up" || direction === "down") {
          const settledIdx = swaps.length > 0 ? swaps[swaps.length - 1][1] : removedIndex;
          stages.push(
            ...buildHeapifyStages(
              postFillNodes,
              swaps,
              direction,
              settledIdx,
              `✓ MAX-HEAP INVARIANT RESTORED at index [${settledIdx}]`,
              `Deleted [${removedIndex}] and restored Max-Heap in ${swaps.length} swap(s).`,
              (st) => {
                heapFrameRef.current = st;
              }
            )
          );
        } else {
          stages.push({
            durationMs: 320,
            statusText: `Deleted [${removedIndex}]. Replacement node already satisfies Max-Heap invariant.`,
            evaluate: (t) => {
              heapFrameRef.current = {
                nodes: postFillNodes,
                highlightIdx: removedIndex,
                highlightColor: ENGINE_COLORS.green,
                nodeScales: { [removedIndex]: 1 + 0.18 * (1 - easeOutBounce(t)) },
                shockwaves: [{ target: removedIndex, t, color: ENGINE_COLORS.green }],
                bannerText: `✓ MAX-HEAP INVARIANT PRESERVED at index [${removedIndex}]`,
              };
            },
          });
        }
      }

      timelineRef.current.start(stages, performance.now(), {
        onStatus: setStatusText,
        onComplete: () => {
          pulseStartRef.current = performance.now();
          heapFrameRef.current = { nodes: heapRef.current.treeNodes };
        },
      });
    },
    [bumpOps]
  );

  // =========================================================================
  // 3. MESSAGING FIFO QUEUE ACTIONS & ANIMATIONS
  // =========================================================================
  const handleSendMessage = useCallback(
    (sender: string, text: string) => {
      timelineRef.current.cancel();
      bumpOps();
      const msg = msgRef.current.enqueue(sender, text);
      setMsgVersion((v) => v + 1);
      const items = msgRef.current.toArray();

      const canvasEl = document.querySelector("canvas");
      const w = canvasEl?.clientWidth || 720;
      const h = canvasEl?.clientHeight || 560;
      const { py, bw, bh, sp, sx, maxVis } = computeMessagingLayout(w, h, items.length);

      if (items.length > maxVis) {
        msgFrameRef.current = { items, newTailDocked: true, chevronPhase: 0 };
        setStatusText(`Msg #${msg.msgId} enqueued at tail slot ${items.length - 1} in O(1).`);
        return;
      }

      const tail = Math.min(items.length - 1, maxVis - 1);
      const targetX = sx + tail * (bw + sp);
      const startX = w + bw * 0.65;
      setStatusText(`Enqueued Msg #${msg.msgId} (${sender}) to tail. Sliding in…`);

      timelineRef.current.start(
        [
          {
            durationMs: 540,
            evaluate: (t) => {
              const cx = lerp(startX, targetX, easeOutBack(t));
              const scale = 1 + 0.14 * Math.sin(t * Math.PI);
              const linkP = easeOutQuart(Math.max(0, (t - 0.56) / 0.44));
              msgFrameRef.current = {
                items,
                incoming: msg,
                inX: cx,
                inScale: scale,
                inLinkProg: linkP,
                shockwaves: t > 0.72 ? [{ pos: [targetX, py], t: (t - 0.72) / 0.28, color: ENGINE_COLORS.blue }] : [],
                floatingTag:
                  t > 0.18
                    ? {
                        x: targetX,
                        y: py - bh / 2 - 52 - t * 8,
                        text: `-> ENQUEUED #${msg.msgId} [TAIL O(1)]`,
                        color: ENGINE_COLORS.cyan,
                      }
                    : null,
                newTailDocked: t >= 0.95,
                chevronPhase: 0,
              };
            },
          },
        ],
        performance.now(),
        {
          onComplete: () => {
            setStatusText(`Msg #${msg.msgId} docked at tail slot ${tail}. O(1) append.`);
            msgFrameRef.current = { items: msgRef.current.toArray(), newTailDocked: true, chevronPhase: 0 };
          },
        }
      );
    },
    [bumpOps]
  );

  const handleDequeueMessage = useCallback(() => {
    timelineRef.current.cancel();
    const popped = msgRef.current.dequeue();
    if (!popped) return;
    bumpOps();
    setMsgVersion((v) => v + 1);

    const items = msgRef.current.toArray();
    const canvasEl = document.querySelector("canvas");
    const w = canvasEl?.clientWidth || 720;
    const h = canvasEl?.clientHeight || 560;
    const { py, bw, bh, sp, sx } = computeMessagingLayout(w, h, items.length + 1);
    const totalShift = bw + sp;
    setStatusText(`Dequeued Msg #${popped.msgId} (${popped.sender}) from head. Delivering…`);

    timelineRef.current.start(
      [
        {
          durationMs: 360,
          evaluate: (t) => {
            msgFrameRef.current = {
              items,
              dequeued: popped,
              outOff: 0,
              severProg: t,
              queueShift: totalShift,
              headGlow: true,
              shockwaves: [{ pos: [sx, py], t, color: ENGINE_COLORS.green }],
              floatingTag: {
                x: sx,
                y: py - bh / 2 - 52,
                text: `<- DEQUEUEING #${popped.msgId} [HEAD O(1)]`,
                color: ENGINE_COLORS.green,
              },
              chevronPhase: 0,
            };
          },
        },
        {
          durationMs: 520,
          evaluate: (t) => {
            const e = easeInOutCubic(t);
            const eo = easeOutQuart(t);
            const outOff = (totalShift + 48) * eo;
            msgFrameRef.current = {
              items,
              dequeued: popped,
              outOff,
              outScale: Math.max(0.55, 1 - t * 0.42),
              outAlpha: Math.max(0, 1 - Math.max(0, (t - 0.18) / 0.82)),
              queueShift: totalShift * (1 - e),
              floatingTag: {
                x: Math.max(106, sx - outOff * 0.25),
                y: py - bh / 2 - 52 - t * 8,
                text: `✓ DELIVERED #${popped.msgId} -> CHAT`,
                color: ENGINE_COLORS.green,
              },
              chevronPhase: 0,
            };
          },
        },
      ],
      performance.now(),
      {
        onComplete: () => {
          setStatusText(`Msg #${popped.msgId} delivered to chat. FIFO Head advanced in O(1).`);
          msgFrameRef.current = { items: msgRef.current.toArray(), chevronPhase: 0 };
        },
      }
    );
  }, [bumpOps]);

  const handleBurstEnqueue = useCallback(() => {
    const samples: Array<[string, string]> = [
      ["Elena Rostova", "Distributed graph inference pipeline queued for sync."],
      ["Maya Lin", "Spatial intelligence benchmark dataset uploaded!"],
      ["Chloe Bennett", "Edge deployment telemetry looks super clean."],
    ];
    const pick = samples[Math.floor(Math.random() * samples.length)];
    handleSendMessage(pick[0], pick[1]);
  }, [handleSendMessage]);

  // =========================================================================
  // 4. SEARCH TRIE ACTIONS & ANIMATIONS
  // =========================================================================
  const runTrieSearchAnimation = useCallback(
    (query: string) => {
      const res = trieRef.current.searchPrefix(query);
      const prev = prevTraversedRef.current;
      prevTraversedRef.current = [...res.traversed];

      if (!query.trim()) {
        timelineRef.current.cancel({ clearPaused: true });
        trieFrameRef.current = {
          trie: trieRef.current,
          query: "",
          traversedNodes: [trieRef.current.root],
          isValid: true,
        };
        setStatusText("Trie ready. Type a prefix to watch O(L) edge traversal.");
        return;
      }

      setStatusText(`Trie traversed ${res.traversed.length} node(s) in O(L). ${res.suggestions.length} match(es).`);

      let shared = 0;
      while (shared < prev.length && shared < res.traversed.length && prev[shared] === res.traversed[shared]) {
        shared += 1;
      }
      const startIdx = Math.max(1, shared);
      const tipNode = res.traversed[res.traversed.length - 1];
      const nHops = Math.max(1, res.traversed.length - startIdx);
      const hopDur = Math.min(140, 420 / nHops);

      const stages: Parameters<StageTimeline["start"]>[0] = [];
      for (let stepIdx = startIdx; stepIdx < res.traversed.length; stepIdx++) {
        const pn = res.traversed[stepIdx - 1];
        const cn = res.traversed[stepIdx];
        const prefNodes = res.traversed.slice(0, stepIdx);
        const chLbl = cn.char === " " ? "_" : cn.char.toUpperCase();

        stages.push({
          durationMs: hopDur,
          evaluate: (t) => {
            const curNodes = t >= 0.85 ? [...prefNodes, cn] : prefNodes;
            trieFrameRef.current = {
              trie: trieRef.current,
              query,
              traversedNodes: curNodes,
              isValid: true,
              shockwaves: t >= 0.85 ? [{ node: cn, t: (t - 0.85) / 0.15, color: ENGINE_COLORS.cyan }] : [],
              activeTip: t >= 0.85 ? cn : pn,
              activeEdgeBeam: { parent: pn, child: cn, prog: easeOutQuart(t) },
              bannerTag: { text: `TRAVERSING TRIE: '${chLbl}'  (Depth ${stepIdx}/${query.trim().length})`, color: ENGINE_COLORS.cyan },
            };
          },
        });
      }

      stages.push({
        durationMs: 420,
        evaluate: (t) => {
          if (res.isValid) {
            const sc = 1 + 0.28 * (1 - easeOutBounce(t));
            trieFrameRef.current = {
              trie: trieRef.current,
              query,
              traversedNodes: res.traversed,
              isValid: true,
              shockwaves: [{ node: tipNode, t, color: ENGINE_COLORS.yellow }],
              nodeScales: new Map([[tipNode, sc]]),
              shimmerChildren: true,
              pulsePhase: 1,
              activeTip: tipNode,
              bannerTag: {
                text: `✓ PREFIX MATCH: '${query.trim()}' -> ${res.suggestions.length} match(es) in O(L)`,
                color: ENGINE_COLORS.yellow,
              },
            };
          } else {
            const missIdx = Math.min(query.trim().length - 1, Math.max(0, res.traversed.length - 1));
            const missCh = query.trim()[missIdx] ?? "?";
            trieFrameRef.current = {
              trie: trieRef.current,
              query,
              traversedNodes: res.traversed,
              isValid: false,
              shockwaves: [{ node: tipNode, t, color: ENGINE_COLORS.red }],
              shakeOffset: Math.sin(t * Math.PI * 6) * 7 * (1 - t),
              activeTip: tipNode,
              bannerTag: {
                text: `✗ DEAD BRANCH: No edge for '${missCh}' in '${query.trim()}'`,
                color: ENGINE_COLORS.red,
              },
            };
          }
        },
      });

      timelineRef.current.start(stages, performance.now(), {
        onComplete: () => {
          pulseStartRef.current = performance.now();
          trieFrameRef.current = {
            trie: trieRef.current,
            query,
            traversedNodes: res.traversed,
            isValid: res.isValid,
            shimmerChildren: res.isValid,
            activeTip: tipNode,
          };
        },
      });
    },
    []
  );

  const handleSearchChange = useCallback(
    (q: string) => {
      setSearchQuery(q);
      runTrieSearchAnimation(q);
    },
    [runTrieSearchAnimation]
  );

  const handleInsertTrieTerm = useCallback(
    (term: string) => {
      trieRef.current.insert(term);
      bumpOps();
      setTrieVersion((v) => v + 1);
      setSearchQuery(term);
      runTrieSearchAnimation(term);
      setStatusText(`Inserted '${term}' into Trie. Total nodes=${trieRef.current.totalNodes()}.`);
    },
    [bumpOps, runTrieSearchAnimation]
  );

  const handleResetAll = useCallback(() => {
    timelineRef.current.cancel({ clearPaused: true });
    graphRef.current.initializeDefaultNetwork();
    heapRef.current.initializeDefaultFeed();
    msgRef.current.initializeDefaultMessages();
    trieRef.current.initializeDictionary();
    prevTraversedRef.current = [];
    setOpsCount(0);
    setMutualResult(null);
    setBfsResult(null);
    setSelectedHeapIdx(null);
    setSelectedNetworkNode(null);
    setLastPopped(null);
    setSearchQuery("");
    setConnA("Jordan Lee");
    setConnB("Elena Rostova");
    setInspectA("Jordan Lee");
    setInspectB("Elena Rostova");
    setGraphVersion((v) => v + 1);
    setHeapVersion((v) => v + 1);
    setMsgVersion((v) => v + 1);
    setTrieVersion((v) => v + 1);
    canvasRef.current?.resetView();

    graphFrameRef.current = {
      graph: graphRef.current,
      selectedA: "Jordan Lee",
      selectedB: "Elena Rostova",
      mutuals: new Set(),
      sharedEdgeProgress: 1,
    };
    heapFrameRef.current = { nodes: heapRef.current.treeNodes };
    msgFrameRef.current = { items: msgRef.current.toArray(), chevronPhase: 0 };
    trieFrameRef.current = { trie: trieRef.current, query: "", isValid: true };
    setStatusText("All four DSA engines reset to initial dataset.");
  }, []);

  // Keyboard shortcuts: Alt+1..4 tab switch, Ctrl+N create node, Delete / Ctrl+D delete node
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey) {
        if (e.key === "1") switchTab("network");
        else if (e.key === "2") switchTab("feed");
        else if (e.key === "3") switchTab("messaging");
        else if (e.key === "4") switchTab("search");
        return;
      }

      const action = matchNodeShortcut(e, activeTab);
      if (!action) return;

      e.preventDefault();
      if (action === "create") {
        if (activeTab === "network") {
          const { name, role } = pickNextQuickMember(graphRef.current.adj.keys());
          handleAddUser(name, role);
        } else if (activeTab === "feed") {
          const { author, content, score } = pickQuickPost(graphRef.current.getUsers());
          handlePublishPost(author, content, score);
        }
      } else if (action === "delete") {
        if (activeTab === "network") {
          if (selectedNetworkNode && graphRef.current.adj.has(selectedNetworkNode)) {
            handleRemoveUser(selectedNetworkNode);
          } else {
            setStatusText("Click a member node on the canvas first to select it for deletion.");
          }
        } else if (activeTab === "feed") {
          if (
            selectedHeapIdx !== null &&
            selectedHeapIdx >= 0 &&
            selectedHeapIdx < heapRef.current.treeNodes.length
          ) {
            handleRemoveHeapNode(selectedHeapIdx);
          } else {
            setStatusText("Click a post node on the canvas or table first to select it for deletion.");
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    activeTab,
    handleAddUser,
    handlePublishPost,
    handleRemoveHeapNode,
    handleRemoveUser,
    selectedHeapIdx,
    selectedNetworkNode,
    switchTab,
  ]);

  // =========================================================================
  // 60FPS CANVAS FRAME RENDERER
  // =========================================================================
  const handleRenderFrame = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      vt: ViewTransform,
      nowMs: number
    ): Hitbox[] => {
      const animating = timelineRef.current.step(nowMs, speedRef.current);
      const holdingFrame = timelineRef.current.isHoldingFrame();

      if (activeTab === "network") {
        const st = graphFrameRef.current;
        if (!animating && !holdingFrame && (st.mutuals.size > 0 || (st.bfsPath && st.bfsPath.length > 1))) {
          const elapsed = (nowMs - pulseStartRef.current) / 1000;
          const wave = (Math.sin(elapsed * 3) + 1) / 2;
          const scales: Record<string, number> = {};
          for (const m of st.mutuals) scales[m] = 1 + 0.09 * wave;
          if (st.selectedA) scales[st.selectedA] = 1 + 0.05 * Math.cos(elapsed * 3);
          if (st.selectedB) scales[st.selectedB] = 1 + 0.05 * Math.cos(elapsed * 3);
          st.nodeScales = scales;
          st.pulseOffset = elapsed * 55;
        }
        const res = renderGraphScene(ctx, width, height, vt, st);
        if (!st.overrideCoords) prevGraphCoordsRef.current = res.coords;
        return res.hitboxes;
      }

      if (activeTab === "feed") {
        const st = heapFrameRef.current;
        if (!animating && !holdingFrame && st.nodes.length > 0) {
          const elapsed = (nowMs - pulseStartRef.current) / 1000;
          const wave = (Math.sin(elapsed * 3) + 1) / 2;
          st.nodeScales = { 0: 1 + 0.09 * wave };
        }
        return renderHeapScene(ctx, width, height, vt, st).hitboxes;
      }

      if (activeTab === "messaging") {
        const st = msgFrameRef.current;
        if (!holdingFrame) {
          st.chevronPhase = ((nowMs - chevronT0Ref.current) / 1000) * 0.9 * speedRef.current;
        }
        return renderMessagingScene(ctx, width, height, vt, st).hitboxes;
      }

      // Search Trie
      const st = trieFrameRef.current;
      if (!animating && !holdingFrame && st.traversedNodes && st.traversedNodes.length > 0 && st.query) {
        const elapsed = (nowMs - pulseStartRef.current) / 1000;
        const tip = st.traversedNodes[st.traversedNodes.length - 1];
        const wave = (Math.sin(elapsed * 3.4 + Math.PI / 2) + 1) / 2;
        st.nodeScales = new Map([[tip, 1 + 0.11 * wave]]);
        st.pulsePhase = wave;
      }
      return renderTrieScene(ctx, width, height, vt, st).hitboxes;
    },
    [activeTab]
  );

  const handleCanvasHitClick = useCallback(
    (hb: Hitbox, e: React.MouseEvent<HTMLCanvasElement>) => {
      if (hb.kind === "graph_node" && activeTab === "network") {
        const clicked = hb.payload as string;
        setSelectedNetworkNode(clicked);
        if (e.shiftKey) {
          if (clicked === inspectA && inspectB) {
            setInspectA(inspectB);
            setConnA(inspectB);
          }
          setInspectB(clicked);
          setConnB(clicked);
          handleCheckMutuals(clicked === inspectA ? inspectB : inspectA, clicked);
        } else {
          if (clicked === inspectB && inspectA) {
            setInspectA(clicked);
            setInspectB(inspectA);
            setConnA(clicked);
            setConnB(inspectA);
            handleCheckMutuals(clicked, inspectA);
          } else {
            setInspectA(clicked);
            setConnA(clicked);
            handleCheckMutuals(clicked, inspectB);
          }
        }
      } else if (hb.kind === "heap_node" && activeTab === "feed") {
        const { idx, post } = hb.payload as { idx: number; post: FeedPost };
        setSelectedHeapIdx(idx);
        heapFrameRef.current = {
          nodes: heapRef.current.treeNodes,
          highlightIdx: idx,
          highlightColor: ENGINE_COLORS.cyan,
        };
        setStatusText(`Inspecting Heap index [${idx}]: ${post.author} (Score ${post.score}).`);
      } else if (hb.kind === "msg_card" && activeTab === "messaging") {
        const msg = hb.payload as MessagePacket;
        setStatusText(`Packet #${msg.msgId} (${msg.sender}, ${msg.timestamp}): "${msg.text}"`);
      } else if (hb.kind === "trie_node" && activeTab === "search") {
        const pref = hb.payload as string;
        handleSearchChange(pref);
      }
    },
    [activeTab, handleCheckMutuals, handleSearchChange, inspectA, inspectB]
  );

  // Derived lists & HUD metadata
  const users = graphRef.current.getUsers();
  const heapNodes = heapRef.current.treeNodes;
  const trieSearchRes = useMemo(
    () => trieRef.current.searchPrefix(searchQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searchQuery, opsCount]
  );

  const hudMeta = useMemo(() => {
    if (activeTab === "network") {
      return {
        title: "GRAPH  ·  ADJACENCY LIST",
        color: ENGINE_COLORS.blue,
        complexity: "Mutuals: O(min(deg(u), deg(v)))",
        metrics: `V=${graphRef.current.vertexCount()}  ·  E=${graphRef.current.edgeCount()}  ·  ops=${opsCount}`,
        struct: "Map<string, Set<string>>  |  Space O(V + E)",
      };
    }
    if (activeTab === "feed") {
      return {
        title: "MAX-HEAP  ·  PRIORITY QUEUE",
        color: ENGINE_COLORS.purple,
        complexity: "Push/Pop: O(log N)  ·  Peek: O(1)",
        metrics: `N=${heapRef.current.treeNodes.length}  ·  depth=${heapRef.current.depth()}  ·  ops=${opsCount}`,
        struct: "Complete Binary Tree Array (treeNodes[])",
      };
    }
    if (activeTab === "messaging") {
      return {
        title: "FIFO QUEUE  ·  DOUBLY-LINKED DEQUE",
        color: ENGINE_COLORS.green,
        complexity: "Enqueue / Dequeue: O(1)",
        metrics: `buffered=${msgRef.current.length}  ·  delivered=${msgRef.current.deliveredHistory.length}  ·  ops=${opsCount}`,
        struct: "DoublyLinkedDeque { head, tail, prev, next }",
      };
    }
    return {
      title: "TRIE  ·  PREFIX TREE TYPEAHEAD",
      color: ENGINE_COLORS.yellow,
      complexity: "Lookup: O(L)  ·  L = len(query)",
      metrics: `nodes=${trieRef.current.totalNodes()}  ·  max_depth=${trieRef.current.maxDepth()}  ·  ops=${opsCount}`,
      struct: "TrieNode { children: Map<char, TrieNode> }",
    };
  }, [activeTab, opsCount]);

  const showPlayIcon =
    timelineState.isPaused ||
    (!timelineState.isRunning && timelineState.totalSteps > 0 && timelineState.isCompleted);

  const pauseBtnTitle = timelineState.isRunning
    ? "Pause animation"
    : timelineState.isPaused
      ? timelineState.totalSteps === 0
        ? "Step-by-step mode armed (click to resume auto-play)"
        : "Resume animation"
      : timelineState.totalSteps > 0 && timelineState.isCompleted
        ? "Replay animation steps"
        : "Pause animation (arm step-by-step mode)";

  return (
    <div className="app-shell">
      {/* Top Global Header */}
      <header className="topbar">
        <div className="topbar-brand">
          <img
            src="/logo.png"
            alt="LinkStructure DSA Visualizer Logo"
            className="app-logo"
          />
          <div className="brand-titles">
            <h1>LinkedIn System Architecture</h1>
            <p>Interactive Data Structures &amp; Algorithms Simulator</p>
          </div>
        </div>

        <div className="topbar-actions">
          <div className="speed-group" title="Animation Playback Speed">
            {[0.5, 1, 2].map((s) => (
              <button
                key={s}
                type="button"
                className={`speed-btn ${speed === s ? "active" : ""}`}
                onClick={() => setSpeed(s)}
              >
                {s}x
              </button>
            ))}
          </div>

          <div className="step-group" role="group" aria-label="Animation Step Controls">
            <button
              type="button"
              className="step-btn"
              title="Step Backward (-1 step)"
              aria-label="Step Backward"
              disabled={!timelineState.canStepBackward}
              onClick={() => timelineRef.current.stepBackward()}
            >
              <StepBack size={13} />
            </button>
            <button
              type="button"
              className={`step-btn ${timelineState.isPaused ? "active" : ""}`}
              title={pauseBtnTitle}
              aria-label={pauseBtnTitle}
              onClick={() => timelineRef.current.togglePause()}
            >
              {showPlayIcon ? <Play size={13} /> : <Pause size={13} />}
            </button>
            <button
              type="button"
              className="step-btn"
              title="Step Forward (+1 step)"
              aria-label="Step Forward"
              disabled={!timelineState.canStepForward}
              onClick={() => timelineRef.current.stepForward()}
            >
              <StepForward size={13} />
            </button>
            <span
              className="step-counter"
              title={`Step ${timelineState.currentStep} of ${timelineState.totalSteps} total steps`}
            >
              Steps {timelineState.currentStep}/{timelineState.totalSteps}
            </span>
          </div>

          <button type="button" className="btn btn-ghost" onClick={handleResetAll}>
            <RotateCcw size={13} />
            Reset All
          </button>
        </div>
      </header>

      {/* Split Workspace */}
      <div className="split-workspace">
        {/* LEFT PANEL: LinkedIn Product UI */}
        <aside className="left-panel" style={{ width: leftWidth }}>
          <nav className="tab-bar" aria-label="DSA Modules">
            {TABS.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  title={`${t.label} (${t.shortcut})`}
                  className={`tab-btn ${isActive ? "active" : ""}`}
                  onClick={() => switchTab(t.id)}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeTabPill"
                      className="tab-active-bg"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    />
                  )}
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="tab-scroll">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                {activeTab === "network" && (
                  <NetworkTab
                    graph={graphRef.current}
                    users={users}
                    connA={connA}
                    connB={connB}
                    setConnA={setConnA}
                    setConnB={setConnB}
                    inspectA={inspectA}
                    inspectB={inspectB}
                    setInspectA={setInspectA}
                    setInspectB={setInspectB}
                    mutualResult={mutualResult}
                    bfsResult={bfsResult}
                    onAddUser={handleAddUser}
                    onRemoveUser={handleRemoveUser}
                    onLinkPair={handleLinkPair}
                    onUnlinkPair={handleUnlinkPair}
                    onCheckMutuals={handleCheckMutuals}
                    onFindShortestPath={handleFindShortestPath}
                  />
                )}

                {activeTab === "feed" && (
                  <FeedTab
                    nodes={heapNodes}
                    authors={Array.from(
                      new Set([...users, "Alex Morgan", "Sarah Connor", "Indrajit (Student)"])
                    )}
                    selectedIdx={selectedHeapIdx}
                    lastPopped={lastPopped}
                    onSelectIdx={(idx) => {
                      setSelectedHeapIdx(idx);
                      heapFrameRef.current = {
                        nodes: heapRef.current.treeNodes,
                        highlightIdx: idx,
                        highlightColor: ENGINE_COLORS.cyan,
                      };
                    }}
                    onPublishPost={handlePublishPost}
                    onViralPost={handleViralPost}
                    onExtractTop={handleExtractTop}
                    onBoostPost={handleBoostPost}
                  />
                )}

                {activeTab === "messaging" && (
                  <MessagingTab
                    partners={Array.from(new Set([...users, "Google Recruiter", "Indrajit"]))}
                    pendingCount={msgRef.current.length}
                    deliveredHistory={msgRef.current.deliveredHistory}
                    onSendMessage={handleSendMessage}
                    onDequeueMessage={handleDequeueMessage}
                    onBurstEnqueue={handleBurstEnqueue}
                  />
                )}

                {activeTab === "search" && (
                  <SearchTab
                    query={searchQuery}
                    traversed={trieSearchRes.traversed}
                    suggestions={trieSearchRes.suggestions}
                    isValid={trieSearchRes.isValid}
                    onQueryChange={handleSearchChange}
                    onInsertTerm={handleInsertTrieTerm}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </aside>

        {/* RESIZABLE SPLITTER */}
        <div
          className={`splitter ${isDraggingSplit ? "dragging" : ""}`}
          title="Drag to resize panels · Double-click to reset"
          onMouseDown={() => setIsDraggingSplit(true)}
          onDoubleClick={() => setLeftWidth(468)}
        >
          <div className="splitter-grip" />
        </div>

        {/* RIGHT PANEL: Cybernetic Dark Visualizer Engine */}
        <main className="right-panel">
          <div className="hud-top">
            <div className="hud-title" style={{ color: hudMeta.color }}>
              <span className="hud-dot" style={{ background: hudMeta.color, boxShadow: `0 0 8px ${hudMeta.color}` }} />
              <span>{hudMeta.title}</span>
            </div>
            <div className="hud-complexity">{hudMeta.complexity}</div>
          </div>

          <div className="hud-subbar">
            <div className="hud-metrics">
              <Activity size={13} />
              <span>{hudMeta.metrics}</span>
            </div>
            <div className="hud-struct">{hudMeta.struct}</div>
          </div>

          <EngineCanvas
            ref={canvasRef}
            onRenderFrame={handleRenderFrame}
            onHitClick={handleCanvasHitClick}
          />

          <footer className="hud-footer">
            <div className="hud-footer-msg">
              <span style={{ color: ENGINE_COLORS.cyan, fontWeight: 700 }}>▸</span>
              <span className="hud-footer-text">{statusText}</span>
            </div>
            <span className="hud-footer-hint">
              {activeTab === "network" || activeTab === "feed"
                ? "Ctrl+N: New Node · Click + Del / Ctrl+D: Delete Node · Drag to pan · Scroll to zoom"
                : "Drag to pan · Scroll to zoom · Double-click to fit"}
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
};
