export class TrieNode {
  public readonly id: string;
  public readonly char: string;
  public children: Map<string, TrieNode> = new Map();
  public isTerminal = false;
  public fullWords: string[] = [];

  constructor(char = "", id = "root") {
    this.char = char;
    this.id = id;
  }
}

export interface TrieSearchResult {
  traversed: TrieNode[];
  suggestions: string[];
  isValid: boolean;
}

export class SearchTrie {
  public root: TrieNode;
  private nodeSeq = 0;

  constructor(initializeDefault = true) {
    this.root = new TrieNode("[ROOT]", "root");
    if (initializeDefault) {
      this.initializeDictionary();
    }
  }

  public initializeDictionary(): void {
    this.root = new TrieNode("[ROOT]", "root");
    this.nodeSeq = 0;
    const terms = [
      "software engineer",
      "software architect",
      "software intern",
      "solutions architect",
      "soft skills trainer",
      "data scientist",
      "data analyst",
      "data engineer",
      "database admin",
      "product manager",
      "product designer",
      "project manager",
      "devops engineer",
      "developer advocate",
      "system admin",
      "python developer",
      "python backend lead",
      "machine learning engineer",
      "ml researcher",
      "frontend developer",
      "fullstack engineer",
      "satya nadella",
      "sundar pichai",
      "sam altman",
      "demis hassabis",
      "geoffrey hinton",
      "yann lecun",
      "fei-fei li",
    ];
    for (const word of terms) {
      this.insert(word);
    }
  }

  public insert(word: string): void {
    const clean = word.trim();
    if (!clean) return;

    let curr = this.root;
    if (!curr.fullWords.includes(clean)) {
      curr.fullWords.push(clean);
    }

    for (const ch of clean.toLowerCase()) {
      let next = curr.children.get(ch);
      if (!next) {
        this.nodeSeq += 1;
        next = new TrieNode(ch, `n_${this.nodeSeq}`);
        curr.children.set(ch, next);
      }
      curr = next;
      if (!curr.fullWords.includes(clean)) {
        curr.fullWords.push(clean);
      }
    }
    curr.isTerminal = true;
  }

  public searchPrefix(prefix: string): TrieSearchResult {
    const clean = prefix.trim().toLowerCase();
    let curr = this.root;
    const traversed: TrieNode[] = [curr];

    for (const ch of clean) {
      const next = curr.children.get(ch);
      if (next) {
        curr = next;
        traversed.push(curr);
      } else {
        return { traversed, suggestions: [], isValid: false };
      }
    }

    return { traversed, suggestions: [...curr.fullWords], isValid: true };
  }

  public totalNodes(): number {
    let count = 0;
    const stack: TrieNode[] = [this.root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      count += 1;
      for (const child of node.children.values()) {
        stack.push(child);
      }
    }
    return count;
  }

  public maxDepth(): number {
    const depthOf = (node: TrieNode, d: number): number => {
      if (node.children.size === 0) return d;
      let best = d;
      for (const child of node.children.values()) {
        best = Math.max(best, depthOf(child, d + 1));
      }
      return best;
    };
    return depthOf(this.root, 0);
  }
}
