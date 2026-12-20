/**
 * Real-time collaboration on a shared document of fields.
 *
 * - Sync: every edit is broadcast as an operation; a client that joins late
 *   asks peers for their state and merges it.
 * - Multi-user editing: fields are independent, so people editing different
 *   fields never overwrite each other.
 * - Conflict resolution: each field is a last-writer-wins register ordered by
 *   a Lamport clock, ties broken by client id. Every replica converges to the
 *   same value whatever order operations arrive in, and duplicates are
 *   harmless. When two people edit the same field concurrently, the losing
 *   side gets a `conflict` event so the UI can tell them.
 * - Presence: who is here and which field they are editing, kept alive by
 *   heartbeats and dropped after a TTL.
 */

export interface Version {
  clock: number;
  clientId: string;
}

export interface FieldState {
  value: unknown;
  version: Version;
}

export interface Peer {
  clientId: string;
  name: string;
  color: string;
  editing: string | null;
  lastSeen: number;
}

export type CollabMessage =
  | { type: "op"; from: string; field: string; value: unknown; version: Version; base: Version | null }
  | { type: "hello"; from: string }
  | { type: "state"; from: string; to: string; fields: Record<string, FieldState> }
  | { type: "presence"; from: string; name: string; color: string; editing: string | null }
  | { type: "leave"; from: string };

export interface Transport {
  send(message: CollabMessage): void;
  subscribe(handler: (message: CollabMessage) => void): () => void;
}

export interface Conflict {
  field: string;
  local: unknown;
  remote: unknown;
  /** The value every replica ends up with. */
  resolved: unknown;
  winner: string;
}

/** True when `a` is ordered after `b`. */
export function isNewer(a: Version, b: Version): boolean {
  return a.clock !== b.clock ? a.clock > b.clock : a.clientId > b.clientId;
}

const sameVersion = (a: Version | null, b: Version | null) => a?.clock === b?.clock && a?.clientId === b?.clientId;

const COLORS = ["#4f46e5", "#db2777", "#059669", "#d97706", "#0891b2", "#7c3aed", "#dc2626", "#65a30d"];
export function colorFor(clientId: string): string {
  let h = 0;
  for (const ch of clientId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export interface CollabDocOptions {
  clientId: string;
  name: string;
  transport: Transport;
  initial?: Record<string, unknown>;
  /** Peers not heard from for this long are dropped. Defaults to 15 s. */
  presenceTtlMs?: number;
  now?: () => number;
}

type Listener = () => void;

export class CollabDoc {
  readonly clientId: string;
  readonly name: string;
  readonly color: string;
  private fields = new Map<string, FieldState>();
  private clock = 0;
  private peerMap = new Map<string, Peer>();
  private editing: string | null = null;
  private listeners = new Set<Listener>();
  private conflictListeners = new Set<(c: Conflict) => void>();
  private unsubscribe: () => void;
  private readonly ttl: number;
  private readonly now: () => number;
  private readonly transport: Transport;
  private snapshotCache: Record<string, unknown> | null = null;

  constructor(options: CollabDocOptions) {
    this.clientId = options.clientId;
    this.name = options.name;
    this.color = colorFor(options.clientId);
    this.transport = options.transport;
    this.ttl = options.presenceTtlMs ?? 15_000;
    this.now = options.now ?? (() => Date.now());
    // Initial values are version 0 so any real edit, local or remote, wins over them.
    for (const [field, value] of Object.entries(options.initial ?? {})) {
      this.fields.set(field, { value, version: { clock: 0, clientId: "" } });
    }
    this.unsubscribe = this.transport.subscribe((m) => this.receive(m));
    this.transport.send({ type: "hello", from: this.clientId });
    this.announce();
  }

  get(field: string): unknown {
    return this.fields.get(field)?.value;
  }

  /** All field values. The same object is returned until something changes. */
  snapshot(): Record<string, unknown> {
    if (!this.snapshotCache) {
      this.snapshotCache = Object.fromEntries([...this.fields].map(([k, s]) => [k, s.value]));
    }
    return this.snapshotCache;
  }

  /** Edits a field locally and broadcasts it. */
  set(field: string, value: unknown): void {
    const base = this.fields.get(field)?.version ?? null;
    const version = { clock: ++this.clock, clientId: this.clientId };
    this.fields.set(field, { value, version });
    this.changed();
    this.transport.send({ type: "op", from: this.clientId, field, value, version, base });
  }

  /** Marks which field this user is editing (null when none), for presence. */
  setEditing(field: string | null): void {
    if (this.editing === field) return;
    this.editing = field;
    this.announce();
  }

  /** Re-sends presence; call on an interval shorter than the TTL. */
  heartbeat(): void {
    this.announce();
    this.prunePeers();
  }

  peers(): Peer[] {
    this.prunePeers();
    return [...this.peerMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Peers currently editing `field`. */
  editorsOf(field: string): Peer[] {
    return this.peers().filter((p) => p.editing === field);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onConflict(listener: (c: Conflict) => void): () => void {
    this.conflictListeners.add(listener);
    return () => this.conflictListeners.delete(listener);
  }

  close(): void {
    this.transport.send({ type: "leave", from: this.clientId });
    this.unsubscribe();
    this.listeners.clear();
  }

  private announce() {
    this.transport.send({ type: "presence", from: this.clientId, name: this.name, color: this.color, editing: this.editing });
  }

  private changed() {
    this.snapshotCache = null;
    this.listeners.forEach((l) => l());
  }

  private prunePeers() {
    const cutoff = this.now() - this.ttl;
    let removed = false;
    for (const [id, peer] of this.peerMap) {
      if (peer.lastSeen < cutoff) {
        this.peerMap.delete(id);
        removed = true;
      }
    }
    if (removed) this.changed();
  }

  /** Applies a remote field state; returns whether it won. */
  private merge(field: string, incoming: FieldState): boolean {
    this.clock = Math.max(this.clock, incoming.version.clock);
    const current = this.fields.get(field);
    if (current && !isNewer(incoming.version, current.version)) return false;
    this.fields.set(field, incoming);
    return true;
  }

  private receive(message: CollabMessage) {
    if (message.from === this.clientId) return;
    this.touchPeer(message);

    switch (message.type) {
      case "op": {
        const current = this.fields.get(message.field) ?? null;
        // Concurrent: the sender had not seen our latest edit to this field.
        const concurrent =
          current !== null && current.version.clientId === this.clientId && !sameVersion(message.base, current.version);
        const won = this.merge(message.field, { value: message.value, version: message.version });
        if (concurrent && current && !sameVersion(current.version, message.version)) {
          const resolved = this.get(message.field);
          const conflict: Conflict = {
            field: message.field,
            local: current.value,
            remote: message.value,
            resolved,
            winner: won ? message.from : this.clientId,
          };
          this.conflictListeners.forEach((l) => l(conflict));
        }
        if (won) this.changed();
        break;
      }
      case "hello":
        this.transport.send({ type: "state", from: this.clientId, to: message.from, fields: Object.fromEntries(this.fields) });
        this.announce();
        break;
      case "state": {
        if (message.to !== this.clientId) break;
        let any = false;
        for (const [field, state] of Object.entries(message.fields)) any = this.merge(field, state) || any;
        if (any) this.changed();
        break;
      }
      case "leave":
        if (this.peerMap.delete(message.from)) this.changed();
        break;
    }
  }

  private touchPeer(message: CollabMessage) {
    if (message.type === "leave") return;
    const existing = this.peerMap.get(message.from);
    if (message.type === "presence") {
      this.peerMap.set(message.from, {
        clientId: message.from,
        name: message.name,
        color: message.color,
        editing: message.editing,
        lastSeen: this.now(),
      });
      this.changed();
    } else if (existing) {
      existing.lastSeen = this.now();
    }
  }
}

/**
 * An in-process hub: every transport it creates receives the others'
 * messages. Delivery is immediate unless paused, in which case `deliver()`
 * releases the queue, optionally in reverse to simulate reordering.
 */
export function createMemoryHub() {
  const handlers = new Set<(m: CollabMessage) => void>();
  let paused = false;
  let queue: CollabMessage[] = [];
  const dispatch = (m: CollabMessage) => handlers.forEach((h) => h(m));
  return {
    transport(): Transport {
      let mine: ((m: CollabMessage) => void) | null = null;
      return {
        send: (m) => (paused ? queue.push(m) : dispatch(m)),
        subscribe(handler) {
          mine = handler;
          handlers.add(handler);
          return () => {
            if (mine) handlers.delete(mine);
          };
        },
      };
    },
    pause: () => {
      paused = true;
    },
    deliver(order: "fifo" | "lifo" = "fifo") {
      paused = false;
      const pending = order === "fifo" ? queue : [...queue].reverse();
      queue = [];
      pending.forEach(dispatch);
    },
  };
}

/** Connects tabs of the same browser through a BroadcastChannel. */
export function broadcastTransport(channelName: string): Transport {
  const channel = new BroadcastChannel(channelName);
  return {
    send: (m) => channel.postMessage(m),
    subscribe(handler) {
      const listener = (e: MessageEvent<CollabMessage>) => handler(e.data);
      channel.addEventListener("message", listener);
      return () => {
        channel.removeEventListener("message", listener);
        channel.close();
      };
    },
  };
}
