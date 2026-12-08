import React, { useState } from "react";
import { CheckCheck, Inbox, Send, Zap } from "lucide-react";
import { MessagePacket } from "../engine";
import { DsaCard } from "./DsaCard";

interface MessagingTabProps {
  partners: string[];
  pendingCount: number;
  deliveredHistory: MessagePacket[];
  onSendMessage: (sender: string, text: string) => void;
  onDequeueMessage: () => void;
  onBurstEnqueue: () => void;
}

export const MessagingTab: React.FC<MessagingTabProps> = ({
  partners,
  pendingCount,
  deliveredHistory,
  onSendMessage,
  onDequeueMessage,
  onBurstEnqueue,
}) => {
  const [sender, setSender] = useState(partners[0] ?? "Satya Nadella");
  const [text, setText] = useState("Hi team, excited about the latest distributed AI integration!");

  const handleSend = () => {
    const clean = text.trim();
    if (!clean) return;
    onSendMessage(sender, clean);
    setText("");
  };

  return (
    <>
      <div className="section-header">
        <h2>Direct Messaging &amp; FIFO Transmission</h2>
        <p>Packets buffered in a doubly-linked list deque with strict O(1) push/pop.</p>
      </div>

      <div className="card">
        <div className="card-header">
          <div className="card-title" style={{ color: "var(--li-blue)" }}>
            <Send size={14} />
            <span>Enqueue Direct Message</span>
          </div>
          <button
            type="button"
            className="chip-btn"
            title="Enqueue 2 rapid packets"
            onClick={onBurstEnqueue}
          >
            <Zap size={11} style={{ display: "inline", marginRight: 3 }} />
            Burst Pair
          </button>
        </div>
        <div className="card-body">
          <div>
            <label className="field-label">Sender</label>
            <select className="select" value={sender} onChange={(e) => setSender(e.target.value)}>
              {partners.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="field-label">Message (Enter to Send · Shift+Enter for newline)</label>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Write a message packet..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
            />
          </div>

          <div className="grid-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!text.trim()}
              onClick={handleSend}
            >
              <Send size={13} />
              Send (Enqueue Tail)
            </button>
            <button
              type="button"
              className="btn btn-success"
              disabled={pendingCount === 0}
              onClick={onDequeueMessage}
            >
              <CheckCheck size={13} />
              Deliver Next (Dequeue)
            </button>
          </div>
        </div>
      </div>

      {/* Delivered Transcript */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">
            <Inbox size={14} />
            <span>Delivered Conversation (FIFO)</span>
          </div>
          <span className={`status-pill ${pendingCount > 0 ? "status-green" : "status-muted"}`}>
            {pendingCount} pending
          </span>
        </div>
        <div className="card-body">
          <div className="chat-feed">
            <div className="chat-item">
              <div className="chat-item-meta">
                <span className="chat-ts">✓ [10:20:00]</span>
                <span className="chat-sender">System Handshake</span>
              </div>
              <div>Initialized handshake with messaging server.</div>
            </div>
            {deliveredHistory.map((msg) => (
              <div key={msg.msgId} className="chat-item">
                <div className="chat-item-meta">
                  <span className="chat-ts">✓ [{msg.timestamp}]</span>
                  <span className="chat-sender">{msg.sender}</span>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "#94a3b8" }}>
                    #{msg.msgId}
                  </span>
                </div>
                <div>{msg.text}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <DsaCard
        title="FIFO Queue (Doubly-Linked Deque)"
        accentColor="#057642"
        borderColor="#BBF7D0"
        lines={[
          "Enqueue: tail.next = node -> strict O(1) tail push",
          "Dequeue: head = head.next -> strict O(1) head pop",
          "Guarantees in-order FIFO delivery across the pipeline",
        ]}
      />
    </>
  );
};
