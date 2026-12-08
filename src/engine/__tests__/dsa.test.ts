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
    expect(graph.addConnection("Ada Lovelace", "Satya Nadella")).toBe(true);
    expect(graph.hasConnection("Satya Nadella", "Ada Lovelace")).toBe(true);

    expect(graph.removeUser("Ada Lovelace")).toBe(true);
    expect(graph.adj.has("Ada Lovelace")).toBe(false);
    expect(graph.hasConnection("Satya Nadella", "Ada Lovelace")).toBe(false);
  });

  it("adds and removes undirected connections symmetrically", () => {
    const graph = new GraphNetwork();
    expect(graph.addConnection("Satya Nadella", "Fei-Fei Li")).toBe(true);
    expect(graph.hasConnection("Satya Nadella", "Fei-Fei Li")).toBe(true);
    expect(graph.hasConnection("Fei-Fei Li", "Satya Nadella")).toBe(true);

    expect(graph.removeConnection("Satya Nadella", "Fei-Fei Li")).toBe(true);
    expect(graph.hasConnection("Satya Nadella", "Fei-Fei Li")).toBe(false);
    expect(graph.hasConnection("Fei-Fei Li", "Satya Nadella")).toBe(false);
  });

  it("computes mutual connections via set intersection", () => {
    const graph = new GraphNetwork();
    const mutuals = graph.getMutualConnections("Satya Nadella", "Demis Hassabis");
    expect(Array.from(mutuals).sort()).toEqual(["Sam Altman", "Sundar Pichai"]);
  });

  it("finds shortest path via BFS", () => {
    const graph = new GraphNetwork();
    const res = graph.findShortestPathBFS("Sam Altman", "Fei-Fei Li");
    expect(res).not.toBeNull();
    expect(res!.path[0]).toBe("Sam Altman");
    expect(res!.path[res!.path.length - 1]).toBe("Fei-Fei Li");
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
    expect(head?.sender).toBe("Satya Nadella");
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
    const lower = trie.searchPrefix("satya");
    const upper = trie.searchPrefix("SATYA");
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
