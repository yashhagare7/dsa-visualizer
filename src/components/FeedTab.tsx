import React, { useState } from "react";
import { Flame, Layers, PlusCircle, Sparkles, TrendingUp, Trophy } from "lucide-react";
import { FeedPost } from "../engine";
import { DsaCard } from "./DsaCard";

interface FeedTabProps {
  nodes: FeedPost[];
  authors: string[];
  selectedIdx: number | null;
  lastPopped: FeedPost | null;
  onSelectIdx: (idx: number) => void;
  onPublishPost: (author: string, content: string, score: number) => void;
  onViralPost: () => void;
  onExtractTop: () => void;
  onBoostPost: (idx: number) => void;
}

export const FeedTab: React.FC<FeedTabProps> = ({
  nodes,
  authors,
  selectedIdx,
  lastPopped,
  onSelectIdx,
  onPublishPost,
  onViralPost,
  onExtractTop,
  onBoostPost,
}) => {
  const [author, setAuthor] = useState("Alex Morgan");
  const [content, setContent] = useState("Excited to share our breakthrough in distributed graphs!");
  const [score, setScore] = useState(880);

  const root = nodes[0] ?? null;
  const inspected = selectedIdx !== null && nodes[selectedIdx] ? nodes[selectedIdx] : root;

  return (
    <>
      <div className="section-header">
        <h2>Feed Ranking &amp; Max-Heap Priority Queue</h2>
        <p>Posts ranked dynamically by engagement score in O(log N) swaps.</p>
      </div>

      {/* Submit Post */}
      <div className="card">
        <div className="card-header">
          <div className="card-title" style={{ color: "var(--li-blue)" }}>
            <PlusCircle size={14} />
            <span>Submit New Post</span>
          </div>
          <span className="status-pill status-purple">{nodes.length} posts</span>
        </div>
        <div className="card-body">
          <div>
            <label className="field-label">Author</label>
            <input
              list="feed-authors-list"
              className="input"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
            />
            <datalist id="feed-authors-list">
              {authors.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="field-label">Post Content</label>
            <textarea
              className="textarea"
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <div>
            <div className="row-flex" style={{ justifyContent: "space-between", marginBottom: 4 }}>
              <label className="field-label" style={{ margin: 0 }}>
                Engagement Score (Likes + Reposts)
              </label>
              <span
                style={{
                  fontFamily: "var(--font-mono)",
                  fontWeight: 700,
                  fontSize: 12,
                  color: "var(--li-blue)",
                }}
              >
                {score}
              </span>
            </div>
            <div className="row-flex">
              <input
                type="range"
                min={50}
                max={2000}
                step={25}
                value={score}
                onChange={(e) => setScore(Number(e.target.value))}
                style={{ flex: 1, accentColor: "#0a66c2" }}
              />
              <input
                type="number"
                className="input"
                style={{ width: 82 }}
                min={1}
                max={9999}
                value={score}
                onChange={(e) => setScore(Math.max(1, Number(e.target.value) || 0))}
              />
            </div>
          </div>

          <div className="row-flex">
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={() => onPublishPost(author, content, score)}
            >
              <TrendingUp size={13} />
              Publish &amp; Heapify-Up
            </button>
            <button
              type="button"
              className="btn btn-accent"
              style={{ flex: 1 }}
              onClick={onViralPost}
            >
              <Flame size={13} />
              Viral Post
            </button>
          </div>
        </div>
      </div>

      {/* Root Banner & Priority Queue Table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Layers size={14} />
            <span>Served Top Post &amp; Priority Queue</span>
          </div>
          <span className="status-pill status-green">Peek O(1)</span>
        </div>
        <div className="card-body">
          <div
            style={{
              background: "#F0FDF4",
              border: "1px solid #BBF7D0",
              borderLeft: "4px solid #16A34A",
              borderRadius: 8,
              padding: "8px 10px",
              fontSize: 12,
            }}
          >
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: "#166534",
                letterSpacing: "0.03em",
                marginBottom: 3,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              <Trophy size={12} />
              <span>
                {selectedIdx !== null && nodes[selectedIdx]
                  ? `INSPECTING NODE [${selectedIdx}]`
                  : "CURRENT ROOT (PEEK MAX · O(1))"}
              </span>
            </div>
            {lastPopped && (
              <div style={{ fontSize: 11, color: "#15803d", fontWeight: 600, marginBottom: 2 }}>
                Popped: {lastPopped.author} (Score {lastPopped.score})
              </div>
            )}
            {inspected ? (
              <div>
                <strong>{inspected.author}</strong> · Score{" "}
                <span style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>
                  {inspected.score}
                </span>
                <div style={{ color: "#334155", marginTop: 2 }}>"{inspected.content}"</div>
              </div>
            ) : (
              <div style={{ color: "var(--li-text-muted)" }}>Feed priority queue is empty.</div>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={nodes.length === 0}
            onClick={onExtractTop}
          >
            <Sparkles size={13} />
            Extract Top Post (Pop Max)
          </button>

          <div className="heap-table-wrap">
            <table className="heap-table">
              <thead>
                <tr>
                  <th>[i]</th>
                  <th>Score</th>
                  <th>Author</th>
                  <th>Preview</th>
                  <th>Boost</th>
                </tr>
              </thead>
              <tbody>
                {nodes.map((p, idx) => (
                  <tr
                    key={p.postId}
                    className={selectedIdx === idx ? "selected" : undefined}
                    onClick={() => onSelectIdx(idx)}
                  >
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700, color: "#0a66c2" }}>
                      [{idx}]
                    </td>
                    <td style={{ fontFamily: "var(--font-mono)", fontWeight: 700 }}>{p.score}</td>
                    <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{p.author.split(" ")[0]}</td>
                    <td style={{ color: "#475569", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {p.content}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="boost-mini-btn"
                        title="Add +150 engagement & animate Heapify-Up"
                        onClick={(e) => {
                          e.stopPropagation();
                          onBoostPost(idx);
                        }}
                      >
                        +150
                      </button>
                    </td>
                  </tr>
                ))}
                {nodes.length === 0 && (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", color: "var(--li-text-muted)", padding: 14 }}>
                      Queue empty — publish a post above
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <DsaCard
        title="Max-Heap Priority Queue (Complete Binary Tree)"
        accentColor="#7C3AED"
        borderColor="#E9D5FF"
        lines={[
          "Parent(i) = floor((i - 1) / 2) | Left = 2i+1 | Right = 2i+2",
          "Heapify-Up: leaf bubbles up via O(log N) swaps",
          "Heapify-Down: root sifts down to restore invariant",
        ]}
      />
    </>
  );
};
