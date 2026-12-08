export interface MessagePacket {
  msgId: number;
  sender: string;
  text: string;
  timestamp: string;
  color: string;
}

class DequeNode<T> {
  public value: T;
  public prev: DequeNode<T> | null = null;
  public next: DequeNode<T> | null = null;

  constructor(value: T) {
    this.value = value;
  }
}

const PACKET_COLORS = [
  "#0284C7",
  "#059669",
  "#7C3AED",
  "#DB2777",
  "#D97706",
  "#2563EB",
  "#0D9488",
  "#0EA5E9",
];

/**
 * FIFO Queue backed by an explicit Doubly-Linked List (strict O(1) tail push and head pop).
 */
export class MessagingQueue {
  private head: DequeNode<MessagePacket> | null = null;
  private tail: DequeNode<MessagePacket> | null = null;
  private _size = 0;
  private counter = 100;
  public deliveredHistory: MessagePacket[] = [];

  constructor(initializeDefault = true) {
    if (initializeDefault) {
      this.initializeDefaultMessages();
    }
  }

  public initializeDefaultMessages(): void {
    this.head = null;
    this.tail = null;
    this._size = 0;
    this.counter = 100;
    this.deliveredHistory = [];

    const presets: Array<[string, string]> = [
      ["Satya Nadella", "Excited to partner with your AI team on this initiative!"],
      ["Sundar Pichai", "Let's schedule a brief sync regarding the research demo."],
      ["Sam Altman", "Can we review the latency benchmarks for the new release?"],
    ];

    for (const [sender, text] of presets) {
      this.enqueue(sender, text);
    }
  }

  public get length(): number {
    return this._size;
  }

  public enqueue(sender: string, text: string, timestamp?: string): MessagePacket {
    this.counter += 1;
    const color = PACKET_COLORS[(this.counter - 101) % PACKET_COLORS.length];
    const msg: MessagePacket = {
      msgId: this.counter,
      sender: sender.trim() || "Member",
      text: text.trim(),
      timestamp: timestamp || new Date().toLocaleTimeString([], { hour12: false }),
      color,
    };

    const node = new DequeNode(msg);
    if (!this.tail) {
      this.head = node;
      this.tail = node;
    } else {
      node.prev = this.tail;
      this.tail.next = node;
      this.tail = node;
    }
    this._size += 1;
    return msg;
  }

  public dequeue(): MessagePacket | null {
    if (!this.head) return null;
    const removed = this.head;
    this.head = removed.next;
    if (this.head) {
      this.head.prev = null;
    } else {
      this.tail = null;
    }
    removed.next = null;
    this._size -= 1;
    this.deliveredHistory.push(removed.value);
    return removed.value;
  }

  public peek(): MessagePacket | null {
    return this.head ? this.head.value : null;
  }

  public toArray(): MessagePacket[] {
    const out: MessagePacket[] = [];
    let curr = this.head;
    while (curr) {
      out.push(curr.value);
      curr = curr.next;
    }
    return out;
  }
}
