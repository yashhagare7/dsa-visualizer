export type NodeShortcutTab = "network" | "feed" | "messaging" | "search";

export type NodeShortcutAction = "create" | "delete";

export interface ShortcutKeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  repeat?: boolean;
  target: EventTarget | null;
}

const QUICK_MEMBER_PROFILES: ReadonlyArray<readonly [string, string]> = [
  ["Noah Patel", "Distributed Systems Engineer"],
  ["Hannah Brooks", "Staff Product Designer"],
  ["Liam O'Connor", "Backend Infrastructure Lead"],
  ["Sofia Alvarez", "Principal Data Architect"],
  ["Ethan Park", "ML Platform Engineer"],
  ["Zoe Chen", "Security Researcher"],
  ["Caleb Wright", "Applied AI Engineer"],
  ["Amara Okafor", "Cloud Systems Architect"],
  ["Owen Rivera", "Developer Experience Lead"],
  ["Nadia Kowalski", "Graph Database Specialist"],
];

const QUICK_POST_TOPICS: ReadonlyArray<string> = [
  "Scaling distributed graph queries with sub-millisecond tail latency.",
  "Benchmarking max-heap priority queues for real-time feed ranking.",
  "Lessons learned migrating core inference pipelines to Rust & TypeScript.",
  "Exploring low-overhead concurrency patterns for live data visualizers.",
];

const FALLBACK_POST_AUTHORS: ReadonlyArray<string> = [
  "Jordan Lee",
  "Priya Nair",
  "Marcus Vance",
  "Elena Rostova",
  "Chloe Bennett",
  "Maya Lin",
];

/**
 * Returns true when keyboard events originate inside an editable form control
 * so text editing keys like Delete are not hijacked as canvas shortcuts.
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  const el = target as { tagName?: unknown; isContentEditable?: unknown };
  if (el.isContentEditable === true) return true;
  if (typeof el.tagName !== "string") return false;
  const tag = el.tagName.toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/**
 * Resolves global keyboard shortcuts for node creation (Ctrl/Cmd+N) and
 * deletion (Delete or Ctrl/Cmd+D) on Feature 1 (network) and Feature 2 (feed).
 */
export function matchNodeShortcut(
  e: ShortcutKeyEvent,
  activeTab: NodeShortcutTab
): NodeShortcutAction | null {
  if (activeTab !== "network" && activeTab !== "feed") return null;
  if (e.altKey || e.shiftKey || e.repeat) return null;

  const key = e.key.toLowerCase();
  const hasMod = e.ctrlKey || e.metaKey;

  if (hasMod && key === "n") {
    return "create";
  }

  if (isEditableEventTarget(e.target)) return null;

  if (e.key === "Delete" || (hasMod && key === "d")) {
    return "delete";
  }

  return null;
}

/**
 * Picks the next unique member profile not already present in the graph.
 */
export function pickNextQuickMember(existingUsers: Iterable<string>): {
  name: string;
  role: string;
} {
  const existing = new Set(existingUsers);
  for (const [name, role] of QUICK_MEMBER_PROFILES) {
    if (!existing.has(name)) {
      return { name, role };
    }
  }
  let idx = 1;
  while (existing.has(`Member #${idx}`)) {
    idx += 1;
  }
  return { name: `Member #${idx}`, role: "LinkedIn Member" };
}

/**
 * Builds a realistic post payload for quick node creation in the Max-Heap feed.
 */
export function pickQuickPost(
  existingUsers: ReadonlyArray<string>,
  rng: () => number = Math.random
): { author: string; content: string; score: number } {
  const authorPool = existingUsers.length > 0 ? existingUsers : FALLBACK_POST_AUTHORS;
  const author = authorPool[Math.floor(rng() * authorPool.length)] ?? "Jordan Lee";
  const content =
    QUICK_POST_TOPICS[Math.floor(rng() * QUICK_POST_TOPICS.length)] ?? QUICK_POST_TOPICS[0];
  const score = 450 + Math.floor(rng() * 850);
  return { author, content, score };
}
