import React, { useState } from "react";
import {
  ArrowLeftRight,
  GitBranch,
  Link2,
  Route,
  Sparkles,
  Trash2,
  Unlink,
  UserPlus,
  Users,
} from "lucide-react";
import { BfsPathResult, GraphNetwork } from "../engine";
import { DsaCard } from "./DsaCard";

interface NetworkTabProps {
  graph: GraphNetwork;
  users: string[];
  connA: string;
  connB: string;
  setConnA: (u: string) => void;
  setConnB: (u: string) => void;
  inspectA: string;
  inspectB: string;
  setInspectA: (u: string) => void;
  setInspectB: (u: string) => void;
  mutualResult: { u1: string; u2: string; mutuals: string[] } | null;
  bfsResult: BfsPathResult | null;
  onAddUser: (name: string, role: string) => string | null;
  onRemoveUser: (name: string) => void;
  onLinkPair: (u: string, v: string) => string | null;
  onUnlinkPair: (u: string, v: string) => string | null;
  onCheckMutuals: (u1: string, u2: string) => void;
  onFindShortestPath: (u1: string, u2: string) => void;
}

const QUICK_PAIRS: Array<[string, string]> = [
  ["Satya Nadella", "Demis Hassabis"],
  ["Sundar Pichai", "Sam Altman"],
  ["Geoffrey Hinton", "Yann LeCun"],
];

export const NetworkTab: React.FC<NetworkTabProps> = ({
  graph,
  users,
  connA,
  connB,
  setConnA,
  setConnB,
  inspectA,
  inspectB,
  setInspectA,
  setInspectB,
  mutualResult,
  bfsResult,
  onAddUser,
  onRemoveUser,
  onLinkPair,
  onUnlinkPair,
  onCheckMutuals,
  onFindShortestPath,
}) => {
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const [feedback, setFeedback] = useState<{ msg: string; kind: "error" | "ok" } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const isConnected = connA && connB && connA !== connB && graph.hasConnection(connA, connB);

  const handleAdd = () => {
    const err = onAddUser(newName, newRole || "LinkedIn Member");
    if (err) {
      setFeedback({ msg: err, kind: "error" });
    } else {
      setFeedback({ msg: `Added ${newName.trim()} to graph`, kind: "ok" });
      setNewName("");
      setNewRole("");
    }
  };

  return (
    <>
      <div className="section-header">
        <h2>Manage Network &amp; Mutual Connections</h2>
        <p>Add or remove members, link profiles, and inspect O(min(deg)) intersections &amp; BFS paths.</p>
      </div>

      {/* Add Member Card */}
      <div className="card">
        <div className="card-header">
          <div className="card-title" style={{ color: "var(--li-blue)" }}>
            <UserPlus size={14} />
            <span>Add Network Member</span>
          </div>
          <span className="status-pill status-blue">V = {users.length}</span>
        </div>
        <div className="card-body">
          <div className="grid-2">
            <div>
              <label className="field-label">Member Name</label>
              <input
                className="input"
                placeholder="e.g. Ada Lovelace"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setFeedback(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              />
            </div>
            <div>
              <label className="field-label">Headline / Role</label>
              <input
                className="input"
                placeholder="e.g. AI Researcher"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAdd()}
              />
            </div>
          </div>
          <div className="row-flex" style={{ justifyContent: "space-between" }}>
            <span
              style={{
                fontSize: 11.5,
                color: feedback?.kind === "error" ? "#dc2626" : "#059669",
                fontWeight: 500,
              }}
            >
              {feedback?.msg ?? ""}
            </span>
            <button type="button" className="btn btn-success" onClick={handleAdd}>
              <UserPlus size={13} />
              Add Member
            </button>
          </div>
        </div>
      </div>

      {/* Manage Connections */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <GitBranch size={14} />
            <span>Manage Connections</span>
          </div>
          {!connA || !connB || connA === connB ? (
            <span className="status-pill status-muted">Pick Pair</span>
          ) : isConnected ? (
            <span className="status-pill status-green">Connected ✓</span>
          ) : (
            <span className="status-pill status-amber">Not Linked</span>
          )}
        </div>
        <div className="card-body">
          <div className="row-flex">
            <select
              className="select"
              value={connA}
              onChange={(e) => {
                setConnA(e.target.value);
                setConfirmRemove(false);
              }}
            >
              {users.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <ArrowLeftRight size={16} style={{ color: "var(--li-blue)", flexShrink: 0 }} />
            <select
              className="select"
              value={connB}
              onChange={(e) => setConnB(e.target.value)}
            >
              {users.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="grid-3">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const err = onLinkPair(connA, connB);
                if (err) setFeedback({ msg: err, kind: "error" });
              }}
            >
              <Link2 size={13} />
              Link Pair
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                const err = onUnlinkPair(connA, connB);
                if (err) setFeedback({ msg: err, kind: "error" });
              }}
            >
              <Unlink size={13} />
              Unlink
            </button>
            {!confirmRemove ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmRemove(true)}
                disabled={!connA}
              >
                <Trash2 size={13} />
                Remove Left
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onRemoveUser(connA);
                  setConfirmRemove(false);
                }}
              >
                Confirm?
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Inspect Mutuals & BFS */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Users size={14} />
            <span>Inspect Mutuals &amp; Degree Path</span>
          </div>
          {mutualResult ? (
            <span
              className={`status-pill ${
                mutualResult.mutuals.length > 0 ? "status-green" : "status-red"
              }`}
            >
              {mutualResult.mutuals.length} Mutual
            </span>
          ) : bfsResult ? (
            <span className="status-pill status-purple">{bfsResult.degree}° Degree</span>
          ) : (
            <span className="status-pill status-blue">Ready</span>
          )}
        </div>
        <div className="card-body">
          <div className="grid-2">
            <div>
              <label className="field-label">Member A</label>
              <select
                className="select"
                value={inspectA}
                onChange={(e) => setInspectA(e.target.value)}
              >
                {users.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Member B</label>
              <select
                className="select"
                value={inspectB}
                onChange={(e) => setInspectB(e.target.value)}
              >
                {users.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="row-flex">
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              onClick={() => onCheckMutuals(inspectA, inspectB)}
            >
              <Sparkles size={13} />
              Check Mutuals
            </button>
            <button
              type="button"
              className="btn btn-accent"
              style={{ flex: 1 }}
              onClick={() => onFindShortestPath(inspectA, inspectB)}
            >
              <Route size={13} />
              BFS Path
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              title="Swap A & B"
              onClick={() => {
                setInspectA(inspectB);
                setInspectB(inspectA);
                onCheckMutuals(inspectB, inspectA);
              }}
            >
              <ArrowLeftRight size={13} />
            </button>
          </div>

          <div className="row-flex" style={{ flexWrap: "wrap", gap: 6 }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: "var(--li-text-muted)" }}>
              Quick Pairs:
            </span>
            {QUICK_PAIRS.map(([a, b]) => {
              if (!users.includes(a) || !users.includes(b)) return null;
              return (
                <button
                  key={`${a}-${b}`}
                  type="button"
                  className="chip-btn"
                  onClick={() => {
                    setInspectA(a);
                    setInspectB(b);
                    setConnA(a);
                    setConnB(b);
                    onCheckMutuals(a, b);
                  }}
                >
                  {a.split(" ")[0]} &amp; {b.split(" ")[0]}
                </button>
              );
            })}
          </div>

          {/* Inspector Details */}
          <div
            style={{
              background: "#f8fafc",
              border: "1px solid var(--li-border-subtle)",
              borderRadius: 8,
              padding: "8px 10px",
              fontSize: 12,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <div>
              <strong>A:</strong> {inspectA || "—"}{" "}
              <span style={{ color: "var(--li-text-muted)" }}>
                · {graph.roles.get(inspectA) ?? "—"} ({graph.degree(inspectA)} links)
              </span>
            </div>
            <div>
              <strong>B:</strong> {inspectB || "—"}{" "}
              <span style={{ color: "var(--li-text-muted)" }}>
                · {graph.roles.get(inspectB) ?? "—"} ({graph.degree(inspectB)} links)
              </span>
            </div>

            {mutualResult && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5, paddingTop: 2 }}>
                {mutualResult.mutuals.length > 0 ? (
                  mutualResult.mutuals.map((m) => (
                    <span key={m} className="mutual-pill">
                      ✓ {m}
                    </span>
                  ))
                ) : (
                  <span style={{ color: "#b91c1c", fontWeight: 600 }}>
                    Disjoint neighbor sets (0 mutual connections)
                  </span>
                )}
              </div>
            )}

            {bfsResult && (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 5, paddingTop: 2 }}>
                <span style={{ fontWeight: 700, color: "#6b21a8" }}>
                  {bfsResult.degree === 1
                    ? "1st-Degree Direct:"
                    : `${bfsResult.degree}nd/rd-Degree Path:`}
                </span>
                {bfsResult.path.map((node, idx) => (
                  <React.Fragment key={node}>
                    <span className="path-pill">{node}</span>
                    {idx < bfsResult.path.length - 1 && (
                      <span style={{ color: "#9333ea", fontWeight: 700 }}>→</span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <DsaCard
        title="Adjacency List with Hash Sets"
        accentColor="#0A66C2"
        lines={[
          "Map<string, Set<string>> -> O(1) neighbor lookup",
          "Mutuals: set intersection adj[A] ∩ adj[B]",
          "Time: O(min(deg(A), deg(B))) | BFS Path: O(V + E)",
        ]}
      />
    </>
  );
};
