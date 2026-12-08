export interface BfsPathResult {
  path: string[];
  visitedOrder: string[];
  degree: number;
}

export class GraphNetwork {
  public adj: Map<string, Set<string>> = new Map();
  public roles: Map<string, string> = new Map();

  constructor(initializeDefault = true) {
    if (initializeDefault) {
      this.initializeDefaultNetwork();
    }
  }

  public initializeDefaultNetwork(): void {
    this.adj.clear();
    this.roles.clear();

    const profiles: Array<[string, string]> = [
      ["Satya Nadella", "CEO @ Microsoft"],
      ["Sundar Pichai", "CEO @ Alphabet"],
      ["Sam Altman", "CEO @ OpenAI"],
      ["Demis Hassabis", "CEO @ Google DeepMind"],
      ["Mira Murati", "Tech Executive"],
      ["Geoffrey Hinton", "Turing Laureate & AI Pioneer"],
      ["Yann LeCun", "Chief AI Scientist @ Meta"],
      ["Fei-Fei Li", "Professor @ Stanford AI Lab"],
    ];

    for (const [name, role] of profiles) {
      this.addUser(name, role);
    }

    const connections: Array<[string, string]> = [
      ["Satya Nadella", "Sundar Pichai"],
      ["Satya Nadella", "Sam Altman"],
      ["Satya Nadella", "Demis Hassabis"],
      ["Sundar Pichai", "Demis Hassabis"],
      ["Sundar Pichai", "Geoffrey Hinton"],
      ["Sundar Pichai", "Fei-Fei Li"],
      ["Sam Altman", "Mira Murati"],
      ["Sam Altman", "Demis Hassabis"],
      ["Demis Hassabis", "Yann LeCun"],
      ["Demis Hassabis", "Geoffrey Hinton"],
      ["Mira Murati", "Yann LeCun"],
      ["Geoffrey Hinton", "Yann LeCun"],
      ["Geoffrey Hinton", "Fei-Fei Li"],
      ["Yann LeCun", "Fei-Fei Li"],
    ];

    for (const [u, v] of connections) {
      this.addConnection(u, v);
    }
  }

  public addUser(name: string, role = "LinkedIn Member"): boolean {
    const clean = name.trim();
    if (!clean) return false;
    if (!this.adj.has(clean)) {
      this.adj.set(clean, new Set());
      this.roles.set(clean, role.trim() || "LinkedIn Member");
      return true;
    }
    return false;
  }

  public removeUser(name: string): boolean {
    const neighbors = this.adj.get(name);
    if (!neighbors) return false;
    for (const nbr of neighbors) {
      this.adj.get(nbr)?.delete(name);
    }
    this.adj.delete(name);
    this.roles.delete(name);
    return true;
  }

  public addConnection(u: string, v: string): boolean {
    if (u === v) return false;
    const setU = this.adj.get(u);
    const setV = this.adj.get(v);
    if (!setU || !setV) return false;
    if (!setU.has(v)) {
      setU.add(v);
      setV.add(u);
      return true;
    }
    return false;
  }

  public removeConnection(u: string, v: string): boolean {
    const setU = this.adj.get(u);
    const setV = this.adj.get(v);
    if (!setU || !setV) return false;
    if (setU.has(v)) {
      setU.delete(v);
      setV.delete(u);
      return true;
    }
    return false;
  }

  /**
   * Computes mutual connections via hash-set intersection in O(min(deg(u), deg(v))).
   */
  public getMutualConnections(u: string, v: string): Set<string> {
    const setU = this.adj.get(u);
    const setV = this.adj.get(v);
    if (!setU || !setV) return new Set();
    const [smaller, larger] = setU.size <= setV.size ? [setU, setV] : [setV, setU];
    const mutuals = new Set<string>();
    for (const member of smaller) {
      if (larger.has(member)) {
        mutuals.add(member);
      }
    }
    return mutuals;
  }

  /**
   * Shortest-path degree of separation via Breadth-First Search in O(V + E).
   */
  public findShortestPathBFS(start: string, target: string): BfsPathResult | null {
    if (!this.adj.has(start) || !this.adj.has(target)) return null;
    if (start === target) {
      return { path: [start], visitedOrder: [start], degree: 0 };
    }

    const visited = new Set<string>([start]);
    const parent = new Map<string, string | null>([[start, null]]);
    const visitedOrder: string[] = [start];
    const queue: string[] = [start];
    let head = 0;

    while (head < queue.length) {
      const curr = queue[head++];
      const neighbors = Array.from(this.adj.get(curr) ?? []).sort();
      for (const next of neighbors) {
        if (visited.has(next)) continue;
        visited.add(next);
        parent.set(next, curr);
        visitedOrder.push(next);
        if (next === target) {
          const path: string[] = [];
          let step: string | null = target;
          while (step !== null) {
            path.push(step);
            step = parent.get(step) ?? null;
          }
          path.reverse();
          return { path, visitedOrder, degree: path.length - 1 };
        }
        queue.push(next);
      }
    }

    return null;
  }

  public getUsers(): string[] {
    return Array.from(this.adj.keys()).sort((a, b) => a.localeCompare(b));
  }

  public vertexCount(): number {
    return this.adj.size;
  }

  public edgeCount(): number {
    let total = 0;
    for (const nbrs of this.adj.values()) {
      total += nbrs.size;
    }
    return total / 2;
  }

  public degree(u: string): number {
    return this.adj.get(u)?.size ?? 0;
  }

  public hasConnection(u: string, v: string): boolean {
    return this.adj.get(u)?.has(v) ?? false;
  }
}
