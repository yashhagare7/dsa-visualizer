export interface FeedPost {
  postId: number;
  author: string;
  content: string;
  score: number;
  createdAt: string;
}

export interface HeapInsertTrace {
  post: FeedPost;
  initialNodes: FeedPost[];
  swaps: Array<[number, number]>;
}

export interface HeapExtractTrace {
  popped: FeedPost;
  preNodes: FeedPost[];
  postFillNodes: FeedPost[];
  swaps: Array<[number, number]>;
}

export interface HeapBoostTrace {
  post: FeedPost;
  initialNodes: FeedPost[];
  swaps: Array<[number, number]>;
}

export interface HeapRemoveTrace {
  removed: FeedPost;
  removedIndex: number;
  preNodes: FeedPost[];
  postFillNodes: FeedPost[];
  direction: "none" | "up" | "down";
  swaps: Array<[number, number]>;
}

export class MaxHeapFeed {
  public treeNodes: FeedPost[] = [];
  private counter = 0;

  constructor(initializeDefault = true) {
    if (initializeDefault) {
      this.initializeDefaultFeed();
    }
  }

  public initializeDefaultFeed(): void {
    this.treeNodes = [];
    this.counter = 0;
    const samplePosts: Array<[string, string, number]> = [
      ["Elena Rostova", "Excited to share our breakthrough in protein folding & AI!", 950],
      ["Jordan Lee", "Empowering every person and organization on the planet to achieve more.", 820],
      ["Maya Lin", "Human-centered AI must remain our guiding compass.", 760],
      ["Marcus Vance", "Compute will be the fundamental currency of the future economy.", 640],
      ["Lucas Meyer", "Auto-regressive LLMs are not the complete path to genuine AGI.", 580],
      ["Priya Nair", "Quantum computing reaches an exciting new milestone today.", 490],
      ["Chloe Bennett", "Safety and alignment must be integrated from the foundation up.", 320],
    ];

    for (const [author, content, score] of samplePosts) {
      this.prepareInsert(author, content, score);
    }
  }

  private siftUp(startIndex: number): Array<[number, number]> {
    const swaps: Array<[number, number]> = [];
    let curr = startIndex;
    while (curr > 0) {
      const parent = Math.floor((curr - 1) / 2);
      if (this.treeNodes[curr].score > this.treeNodes[parent].score) {
        swaps.push([curr, parent]);
        const tmp = this.treeNodes[curr];
        this.treeNodes[curr] = this.treeNodes[parent];
        this.treeNodes[parent] = tmp;
        curr = parent;
      } else {
        break;
      }
    }
    return swaps;
  }

  private siftDown(startIndex: number): Array<[number, number]> {
    const swaps: Array<[number, number]> = [];
    let curr = startIndex;
    const n = this.treeNodes.length;
    while (true) {
      const left = 2 * curr + 1;
      const right = 2 * curr + 2;
      let largest = curr;

      if (left < n && this.treeNodes[left].score > this.treeNodes[largest].score) {
        largest = left;
      }
      if (right < n && this.treeNodes[right].score > this.treeNodes[largest].score) {
        largest = right;
      }

      if (largest !== curr) {
        swaps.push([curr, largest]);
        const tmp = this.treeNodes[curr];
        this.treeNodes[curr] = this.treeNodes[largest];
        this.treeNodes[largest] = tmp;
        curr = largest;
      } else {
        break;
      }
    }
    return swaps;
  }

  public prepareInsert(author: string, content: string, score: number): HeapInsertTrace {
    this.counter += 1;
    const post: FeedPost = {
      postId: this.counter,
      author: author.trim() || "Anonymous",
      content: content.trim() || "Update.",
      score: Math.round(score),
      createdAt: new Date().toLocaleTimeString([], { hour12: false }),
    };

    this.treeNodes.push(post);
    const initialNodes = this.treeNodes.map((p) => ({ ...p }));
    const swaps = this.siftUp(this.treeNodes.length - 1);

    return { post, initialNodes, swaps };
  }

  public boostPost(index: number, delta = 120): HeapBoostTrace | null {
    if (index < 0 || index >= this.treeNodes.length) return null;
    const updated: FeedPost = {
      ...this.treeNodes[index],
      score: this.treeNodes[index].score + Math.round(delta),
    };
    this.treeNodes[index] = updated;
    const initialNodes = this.treeNodes.map((p) => ({ ...p }));
    const swaps = this.siftUp(index);

    return { post: updated, initialNodes, swaps };
  }

  public prepareExtract(): HeapExtractTrace | null {
    if (this.treeNodes.length === 0) return null;

    const preNodes = this.treeNodes.map((p) => ({ ...p }));
    const popped = this.treeNodes[0];

    if (this.treeNodes.length === 1) {
      this.treeNodes.pop();
      return {
        popped,
        preNodes,
        postFillNodes: [],
        swaps: [],
      };
    }

    const last = this.treeNodes.pop()!;
    this.treeNodes[0] = last;
    const postFillNodes = this.treeNodes.map((p) => ({ ...p }));
    const swaps = this.siftDown(0);

    return { popped, preNodes, postFillNodes, swaps };
  }

  /**
   * Removes the node at `index` in O(log N) by swapping with the last leaf and
   * restoring the max-heap invariant via heapify-up or heapify-down.
   */
  public prepareRemove(index: number): HeapRemoveTrace | null {
    if (index < 0 || index >= this.treeNodes.length) return null;

    const preNodes = this.treeNodes.map((p) => ({ ...p }));
    const removed = this.treeNodes[index];

    if (index === this.treeNodes.length - 1) {
      this.treeNodes.pop();
      return {
        removed,
        removedIndex: index,
        preNodes,
        postFillNodes: this.treeNodes.map((p) => ({ ...p })),
        direction: "none",
        swaps: [],
      };
    }

    const last = this.treeNodes.pop()!;
    this.treeNodes[index] = last;
    const postFillNodes = this.treeNodes.map((p) => ({ ...p }));

    const parentIdx = Math.floor((index - 1) / 2);
    if (index > 0 && this.treeNodes[index].score > this.treeNodes[parentIdx].score) {
      const swaps = this.siftUp(index);
      return {
        removed,
        removedIndex: index,
        preNodes,
        postFillNodes,
        direction: "up",
        swaps,
      };
    }

    const swaps = this.siftDown(index);
    return {
      removed,
      removedIndex: index,
      preNodes,
      postFillNodes,
      direction: swaps.length > 0 ? "down" : "none",
      swaps,
    };
  }

  public peek(): FeedPost | null {
    return this.treeNodes[0] ?? null;
  }

  public depth(): number {
    if (this.treeNodes.length === 0) return 0;
    return Math.floor(Math.log2(this.treeNodes.length)) + 1;
  }
}
