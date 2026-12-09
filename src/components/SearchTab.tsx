import React, { useState } from "react";
import { BookPlus, CornerDownLeft, Search, X } from "lucide-react";
import { TrieNode } from "../engine";
import { DsaCard } from "./DsaCard";

interface SearchTabProps {
  query: string;
  traversed: TrieNode[];
  suggestions: string[];
  isValid: boolean;
  onQueryChange: (q: string) => void;
  onInsertTerm: (term: string) => void;
}

const PRESETS = ["soft", "data", "prod", "py", "mach", "jordan", "dev", "xyz"];

export const SearchTab: React.FC<SearchTabProps> = ({
  query,
  traversed,
  suggestions,
  isValid,
  onQueryChange,
  onInsertTerm,
}) => {
  const [customTerm, setCustomTerm] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  const handleInsert = () => {
    const clean = customTerm.trim();
    if (!clean) return;
    onInsertTerm(clean);
    setCustomTerm("");
  };

  const pathStr =
    traversed.length > 7
      ? "'[ROOT]' → … → " + traversed.slice(-4).map((n) => `'${n.char}'`).join(" → ")
      : traversed.map((n) => `'${n.char}'`).join(" → ");

  const cleanLen = query.trim().length;

  return (
    <>
      <div className="section-header">
        <h2>Search Typeahead &amp; Prefix Tree</h2>
        <p>Instant auto-complete powered by a Trie with O(L) traversal independent of N.</p>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title" style={{ color: "var(--li-blue)" }}>
            <Search size={14} />
            <span>Type to Search LinkedIn</span>
          </div>
          <span className="status-pill status-blue">L = {cleanLen}</span>
        </div>
        <div className="card-body">
          <div className="row-flex">
            <div style={{ position: "relative", flex: 1 }}>
              <input
                className="input"
                style={{ paddingRight: 30 }}
                placeholder="Search roles, skills, or people…"
                value={query}
                onChange={(e) => {
                  setActiveIdx(0);
                  onQueryChange(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.min(suggestions.length - 1, i + 1));
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === "Enter" && suggestions.length > 0) {
                    e.preventDefault();
                    onQueryChange(suggestions[activeIdx] ?? suggestions[0]);
                  }
                }}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => onQueryChange("")}
                  title="Clear search"
                  style={{
                    position: "absolute",
                    right: 6,
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "#64748b",
                    cursor: "pointer",
                    display: "grid",
                    placeItems: "center",
                    padding: 2,
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => onQueryChange("")}>
              Clear
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <span className="field-label" style={{ margin: 0 }}>
              Quick Tests
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`chip-btn ${p === "xyz" ? "danger-chip" : ""}`}
                  onClick={() => onQueryChange(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="row-flex">
            <input
              className="input"
              placeholder="Add custom term to Trie…"
              value={customTerm}
              onChange={(e) => setCustomTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleInsert()}
            />
            <button
              type="button"
              className="btn btn-success"
              disabled={!customTerm.trim()}
              onClick={handleInsert}
            >
              <BookPlus size={13} />
              Insert Term
            </button>
          </div>
        </div>
      </div>

      {/* Live Suggestions */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <CornerDownLeft size={14} />
            <span>Live Suggestions (Trie Matches)</span>
          </div>
          <span
            className={`status-pill ${
              isValid && suggestions.length > 0 ? "status-green" : "status-red"
            }`}
          >
            {suggestions.length} match{suggestions.length !== 1 ? "es" : ""}
          </span>
        </div>
        <div className="card-body">
          <div className="sugg-list">
            {suggestions.length > 0 ? (
              suggestions.map((s, idx) => {
                const matchLen = query.trim().length;
                const prefixPart = s.slice(0, matchLen);
                const restPart = s.slice(matchLen);
                return (
                  <button
                    key={s}
                    type="button"
                    className={`sugg-item ${idx === activeIdx ? "active" : ""}`}
                    onClick={() => onQueryChange(s)}
                  >
                    <span style={{ color: "var(--li-blue)", fontWeight: 700 }}>▸</span>
                    <span>
                      {matchLen > 0 && isValid ? (
                        <>
                          <span className="sugg-match">{prefixPart}</span>
                          {restPart}
                        </>
                      ) : (
                        s
                      )}
                    </span>
                  </button>
                );
              })
            ) : (
              <div style={{ padding: 10, fontSize: 12, color: "#b91c1c", fontWeight: 600 }}>
                ✕ No dictionary match for '{query.trim()}'
              </div>
            )}
          </div>

          <div
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 11,
              fontWeight: 700,
              color: isValid ? "var(--li-blue)" : "#dc2626",
              wordBreak: "break-word",
            }}
          >
            L={cleanLen} | Path: {pathStr} | {isValid ? "✓ Valid" : "✗ Miss"}
          </div>
        </div>
      </div>

      <DsaCard
        title="Trie / Prefix Tree Traversal"
        accentColor="#0A66C2"
        lines={[
          "O(L) node lookups — independent of dictionary size N",
          "Bottom-up tidy layout prevents sibling overlap at depth",
          "Green outer rings mark complete indexed dictionary words",
        ]}
      />
    </>
  );
};
