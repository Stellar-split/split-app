/**
 * Version control for any JSON document: commits with author and message,
 * history, field-level comparison between any two versions, and rollback.
 *
 * Rollback never rewrites history: it records a new version whose content is
 * the old one, so the version being rolled back from can itself be restored.
 * Commits and rollbacks can pass the version they were based on; if someone
 * else committed in the meantime the call is refused instead of silently
 * overwriting their change.
 */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export interface Version<T extends Json = Json> {
  /** 1-based, increasing. */
  number: number;
  content: T;
  author: string;
  message: string;
  createdAt: number;
  /** Set when this version was made by rolling back to another. */
  rolledBackFrom?: number;
}

export type ChangeKind = "added" | "removed" | "changed";

export interface Change {
  /** Dotted path, with array indexes: "recipients.1.share". */
  path: string;
  kind: ChangeKind;
  before?: Json;
  after?: Json;
}

export class VersionConflictError extends Error {
  constructor(readonly expected: number, readonly actual: number) {
    super(`Version ${expected} is no longer the latest (now ${actual}). Reload and try again.`);
    this.name = "VersionConflictError";
  }
}

const isObject = (v: Json | undefined): v is { [key: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);

function equal(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Field-level differences from `before` to `after`, in path order. */
export function diff(before: Json | undefined, after: Json | undefined, path = ""): Change[] {
  if (equal(before, after)) return [];
  const bothObjects = isObject(before) && isObject(after);
  const bothArrays = Array.isArray(before) && Array.isArray(after);
  if (!bothObjects && !bothArrays) {
    if (before === undefined) return [{ path, kind: "added", after }];
    if (after === undefined) return [{ path, kind: "removed", before }];
    return [{ path, kind: "changed", before, after }];
  }
  const keys = bothArrays
    ? Array.from({ length: Math.max((before as Json[]).length, (after as Json[]).length) }, (_, i) => String(i))
    : [...new Set([...Object.keys(before as object), ...Object.keys(after as object)])].sort();
  return keys.flatMap((key) =>
    diff(
      (before as Record<string, Json>)[key],
      (after as Record<string, Json>)[key],
      path ? `${path}.${key}` : key,
    ),
  );
}

const clone = <T extends Json>(value: T): T => JSON.parse(JSON.stringify(value));

export interface VersionStoreOptions {
  /** Keep at most this many versions; the oldest are dropped. Defaults to 100. */
  maxVersions?: number;
  now?: () => number;
}

export class VersionStore<T extends Json = Json> {
  private versions: Version<T>[] = [];
  private listeners = new Set<() => void>();
  private readonly maxVersions: number;
  private readonly now: () => number;

  constructor(initial: T, author: string, options: VersionStoreOptions = {}) {
    this.maxVersions = options.maxVersions ?? 100;
    this.now = options.now ?? (() => Date.now());
    this.push({ number: 1, content: clone(initial), author, message: "Created", createdAt: this.now() });
  }

  get head(): Version<T> {
    return this.versions[this.versions.length - 1];
  }

  /** Newest first. */
  history(): Version<T>[] {
    return [...this.versions].reverse();
  }

  get(number: number): Version<T> {
    const version = this.versions.find((v) => v.number === number);
    if (!version) throw new Error(`Version ${number} not found.`);
    return version;
  }

  /**
   * Records `content` as a new version. Returns the head unchanged when
   * nothing changed. Pass `basedOn` to refuse if someone committed since.
   */
  commit(content: T, author: string, message: string, basedOn?: number): Version<T> {
    this.checkBase(basedOn);
    if (equal(content, this.head.content)) return this.head;
    return this.push({ number: this.head.number + 1, content: clone(content), author, message: message.trim() || "Updated", createdAt: this.now() });
  }

  /** Changes from version `from` to version `to`. */
  compare(from: number, to: number): Change[] {
    return diff(this.get(from).content, this.get(to).content);
  }

  /** Restores version `number` as a new head version; earlier versions stay in history. */
  rollback(number: number, author: string, basedOn?: number): Version<T> {
    this.checkBase(basedOn);
    const target = this.get(number);
    if (number === this.head.number) return this.head;
    return this.push({
      number: this.head.number + 1,
      content: clone(target.content),
      author,
      message: `Rolled back to version ${number}`,
      createdAt: this.now(),
      rolledBackFrom: number,
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private checkBase(basedOn?: number) {
    if (basedOn !== undefined && basedOn !== this.head.number) throw new VersionConflictError(basedOn, this.head.number);
  }

  private push(version: Version<T>): Version<T> {
    this.versions.push(version);
    if (this.versions.length > this.maxVersions) this.versions.splice(0, this.versions.length - this.maxVersions);
    this.listeners.forEach((l) => l());
    return version;
  }
}
