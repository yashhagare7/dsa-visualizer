import { describe, expect, it } from "vitest";
import {
  isEditableEventTarget,
  matchNodeShortcut,
  pickNextQuickMember,
  pickQuickPost,
} from "../nodeShortcuts";

const baseEvent = (overrides: Partial<Parameters<typeof matchNodeShortcut>[0]> = {}) => ({
  key: "",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  target: null,
  ...overrides,
});

describe("Node Keyboard Shortcuts", () => {
  it("matches Ctrl+N / Cmd+N to create only on network and feed tabs", () => {
    expect(matchNodeShortcut(baseEvent({ key: "n", ctrlKey: true }), "network")).toBe("create");
    expect(matchNodeShortcut(baseEvent({ key: "N", metaKey: true }), "feed")).toBe("create");
    expect(matchNodeShortcut(baseEvent({ key: "n", ctrlKey: true }), "messaging")).toBeNull();
    expect(matchNodeShortcut(baseEvent({ key: "n", ctrlKey: true }), "search")).toBeNull();
    expect(
      matchNodeShortcut(baseEvent({ key: "n", ctrlKey: true, shiftKey: true }), "network")
    ).toBeNull();
    expect(
      matchNodeShortcut(baseEvent({ key: "n", ctrlKey: true, repeat: true }), "feed")
    ).toBeNull();
  });

  it("matches Delete and Ctrl+D / Cmd+D to delete only outside editable controls", () => {
    expect(matchNodeShortcut(baseEvent({ key: "Delete" }), "network")).toBe("delete");
    expect(matchNodeShortcut(baseEvent({ key: "Delete" }), "feed")).toBe("delete");
    expect(matchNodeShortcut(baseEvent({ key: "d", ctrlKey: true }), "network")).toBe("delete");
    expect(matchNodeShortcut(baseEvent({ key: "D", metaKey: true }), "feed")).toBe("delete");

    expect(matchNodeShortcut(baseEvent({ key: "Delete" }), "messaging")).toBeNull();
    expect(matchNodeShortcut(baseEvent({ key: "d", ctrlKey: true }), "search")).toBeNull();

    const inputTarget = { tagName: "input" } as unknown as EventTarget;
    const textareaTarget = { tagName: "TEXTAREA" } as unknown as EventTarget;
    const selectTarget = { tagName: "SELECT" } as unknown as EventTarget;
    const editableTarget = { tagName: "DIV", isContentEditable: true } as unknown as EventTarget;
    const canvasTarget = { tagName: "CANVAS" } as unknown as EventTarget;

    expect(isEditableEventTarget(inputTarget)).toBe(true);
    expect(matchNodeShortcut(baseEvent({ key: "Delete", target: inputTarget }), "network")).toBeNull();
    expect(
      matchNodeShortcut(baseEvent({ key: "d", ctrlKey: true, target: textareaTarget }), "feed")
    ).toBeNull();
    expect(matchNodeShortcut(baseEvent({ key: "Delete", target: selectTarget }), "network")).toBeNull();
    expect(
      matchNodeShortcut(baseEvent({ key: "Delete", target: editableTarget }), "feed")
    ).toBeNull();
    expect(matchNodeShortcut(baseEvent({ key: "Delete", target: canvasTarget }), "feed")).toBe(
      "delete"
    );
  });

  it("picks unique quick members and falls back past the built-in pool", () => {
    const existing = new Set<string>();
    const picked: string[] = [];
    for (let i = 0; i < 12; i++) {
      const next = pickNextQuickMember(existing);
      expect(existing.has(next.name)).toBe(false);
      existing.add(next.name);
      picked.push(next.name);
    }
    expect(picked).toHaveLength(12);
    expect(picked[10]).toBe("Member #1");
    expect(picked[11]).toBe("Member #2");
  });

  it("builds valid quick posts with fallback authors", () => {
    const post = pickQuickPost(["Jordan Lee"], () => 0.5);
    expect(post.author).toBe("Jordan Lee");
    expect(post.content.length).toBeGreaterThan(0);
    expect(post.score).toBe(450 + Math.floor(0.5 * 850));

    const fallback = pickQuickPost([], () => 0);
    expect(fallback.author.length).toBeGreaterThan(0);
  });
});
