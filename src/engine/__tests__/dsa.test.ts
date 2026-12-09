import { describe, expect, it } from "vitest";
import { GraphNetwork } from "../GraphNetwork";
import { MaxHeapFeed } from "../MaxHeapFeed";
import { MessagingQueue } from "../MessagingQueue";
import { SearchTrie } from "../SearchTrie";

describe("GraphNetwork (Undirected Adjacency List)", () => {
  it("initializes default network with >= 8 vertices and >= 14 edges", () => {
    const graph = new GraphNetwork();
    expect(graph.vertexCount()).toBeGreaterThanOrEqual(8);
    expect(graph.edgeCount()).toBeGreaterThanOrEqual(14);
  });

  it("adds, deduplicates, and removes users with edge purge", () => {
    const graph = new GraphNetwork();
    expect(graph.addUser("Ada Lovelace", "Mathematician")).toBe(true);
    expect(graph.addUser("Ada Lovelace", "Duplicate")).toBe(false);
    expect(graph.addConnection("Ada Lovelace", "Jordan Lee")).toBe(true);
    expect(graph.hasConnection("Jordan Lee", "Ada Lovelace")).toBe(true);

    expect(graph.removeUser("Ada Lovelace")).toBe(true);
    expect(graph.adj.has("Ada Lovelace")).toBe(false);
    expect(graph.hasConnection("Jordan Lee", "Ada Lovelace")).toBe(false);
  });

  it("adds and removes undirected connections symmetrically", () => {
    const graph = new GraphNetwork();
    expect(graph.addConnection("Jordan Lee", "Maya Lin")).toBe(true);
    expect(graph.hasConnection("Jordan Lee", "Maya Lin")).toBe(true);
    expect(graph.hasConnection("Maya Lin", "Jordan Lee")).toBe(true);

    expect(graph.removeConnection("Jordan Lee", "Maya Lin")).toBe(true);
    expect(graph.hasConnection("Jordan Lee", "Maya Lin")).toBe(false);
    expect(graph.hasConnection("Maya Lin", "Jordan Lee")).toBe(false);
  });

  it("computes mutual connections via set intersection", () => {
    const graph = new GraphNetwork();
    const mutuals = graph.getMutualConnections("Jordan Lee", "Elena Rostova");
    expect(Array.from(mutuals).sort()).toEqual(["Marcus Vance", "Priya Nair"]);
  });

  it("finds shortest path via BFS", () => {
    const graph = new GraphNetwork();
    const res = graph.findShortestPathBFS("Marcus Vance", "Maya Lin");
    expect(res).not.toBeNull();
    expect(res!.path[0]).toBe("Marcus Vance");
    expect(res!.path[res!.path.length - 1]).toBe("Maya Lin");
    expect(res!.degree).toBe(res!.path.length - 1);
  });
});

describe("MaxHeapFeed (Priority Queue)", () => {
  const assertHeapInvariant = (heap: MaxHeapFeed) => {
    const nodes = heap.treeNodes;
    for (let i = 1; i < nodes.length; i++) {
      const parent = Math.floor((i - 1) / 2);
      expect(nodes[parent].score).toBeGreaterThanOrEqual(nodes[i].score);
    }
  };

  it("maintains max-heap invariant on initialization", () => {
    const heap = new MaxHeapFeed();
    assertHeapInvariant(heap);
    expect(heap.peek()?.score).toBe(950);
  });

  it("bubbles high-score posts to the root via heapify-up", () => {
    const heap = new MaxHeapFeed();
    const trace = heap.prepareInsert("Test Author", "Viral breakthrough", 1500);
    expect(trace.swaps.length).toBeGreaterThan(0);
    assertHeapInvariant(heap);
    expect(heap.peek()?.score).toBe(1500);
  });

  it("extracts max and restores heap invariant via heapify-down", () => {
    const heap = new MaxHeapFeed();
    const beforeLen = heap.treeNodes.length;
    const trace = heap.prepareExtract();
    expect(trace).not.toBeNull();
    expect(trace!.popped.score).toBe(950);
    expect(heap.treeNodes.length).toBe(beforeLen - 1);
    assertHeapInvariant(heap);
    expect(heap.peek()?.score).toBe(820);
  });

  it("removes arbitrary nodes by index and restores heap invariant via heapify-down, heapify-up, or leaf pop", () => {
    const heap = new MaxHeapFeed(false);
    expect(heap.prepareRemove(0)).toBeNull();

    // Build heap: [1000, 800, 900, 200, 300, 850]
    heap.prepareInsert("A", "Root", 1000);
    heap.prepareInsert("B", "Left", 800);
    heap.prepareInsert("C", "Right", 900);
    heap.prepareInsert("D", "LL", 200);
    heap.prepareInsert("E", "LR", 300);
    heap.prepareInsert("F", "RL", 850);
    assertHeapInvariant(heap);

    expect(heap.prepareRemove(-1)).toBeNull();
    expect(heap.prepareRemove(6)).toBeNull();

    // Remove idx 3 (score 200): replaced with last leaf 850 > parent 800 -> heapify-up
    const upTrace = heap.prepareRemove(3);
    expect(upTrace).not.toBeNull();
    expect(upTrace!.removed.score).toBe(200);
    expect(upTrace!.direction).toBe("up");
    expect(upTrace!.swaps).toEqual([[3, 1]]);
    assertHeapInvariant(heap);

    // Remove last leaf (idx 4, score 300) -> no swaps
    const leafTrace = heap.prepareRemove(heap.treeNodes.length - 1);
    expect(leafTrace).not.toBeNull();
    expect(leafTrace!.direction).toBe("none");
    expect(leafTrace!.swaps).toEqual([]);
    assertHeapInvariant(heap);

    // Remove root (idx 0, score 1000) -> heapify-down
    const downTrace = heap.prepareRemove(0);
    expect(downTrace).not.toBeNull();
    expect(downTrace!.removed.score).toBe(1000);
    expect(downTrace!.direction).toBe("down");
    expect(downTrace!.swaps.length).toBeGreaterThan(0);
    assertHeapInvariant(heap);
  });

  it("calculates binary tree depth accurately", () => {
    const heap = new MaxHeapFeed(false);
    expect(heap.depth()).toBe(0);
    heap.prepareInsert("A", "1", 100);
    expect(heap.depth()).toBe(1);
    heap.prepareInsert("B", "2", 200);
    expect(heap.depth()).toBe(2);
    heap.prepareInsert("C", "3", 300);
    expect(heap.depth()).toBe(2);
    heap.prepareInsert("D", "4", 400);
    expect(heap.depth()).toBe(3);
  });
});

describe("MessagingQueue (FIFO Doubly-Linked Deque)", () => {
  it("enforces strict FIFO ordering on enqueue and dequeue", () => {
    const q = new MessagingQueue(false);
    const m1 = q.enqueue("Alice", "First");
    const m2 = q.enqueue("Bob", "Second");
    const m3 = q.enqueue("Carol", "Third");
    expect(q.length).toBe(3);

    expect(q.dequeue()?.msgId).toBe(m1.msgId);
    expect(q.dequeue()?.msgId).toBe(m2.msgId);
    expect(q.dequeue()?.msgId).toBe(m3.msgId);
    expect(q.dequeue()).toBeNull();
    expect(q.deliveredHistory).toHaveLength(3);
  });

  it("peeks head element without mutating queue", () => {
    const q = new MessagingQueue();
    const initialLen = q.length;
    const head = q.peek();
    expect(head).not.toBeNull();
    expect(head?.sender).toBe("Jordan Lee");
    expect(q.length).toBe(initialLen);
  });
});

describe("SearchTrie (Prefix Tree)", () => {
  it("traces valid prefix in O(L) and returns matching suggestions", () => {
    const trie = new SearchTrie();
    const res = trie.searchPrefix("soft");
    expect(res.isValid).toBe(true);
    expect(res.traversed).toHaveLength(5); // ROOT + s + o + f + t
    expect(res.suggestions).toContain("software engineer");
    expect(res.suggestions).toContain("software architect");
  });

  it("detects prefix misses and returns empty suggestions", () => {
    const trie = new SearchTrie();
    const res = trie.searchPrefix("xyz");
    expect(res.isValid).toBe(false);
    expect(res.suggestions).toEqual([]);
  });

  it("handles case-insensitive queries", () => {
    const trie = new SearchTrie();
    const lower = trie.searchPrefix("jordan");
    const upper = trie.searchPrefix("JORDAN");
    expect(upper.isValid).toBe(true);
    expect(upper.suggestions).toEqual(lower.suggestions);
  });

  it("inserts custom vocabulary terms and retrieves them", () => {
    const trie = new SearchTrie();
    trie.insert("Tauri Rust Developer");
    const res = trie.searchPrefix("tauri");
    expect(res.isValid).toBe(true);
    expect(res.suggestions).toContain("Tauri Rust Developer");
  });
});
