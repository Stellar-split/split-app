/**
 * Advanced filtering: queries are trees of conditions combined with AND / OR
 * (and optionally negated), checked against typed field definitions, compiled
 * once into a predicate, and can be saved by name or shared as a URL value.
 */

export type FieldType = "string" | "number" | "date" | "enum";

export interface FieldDef<T> {
  key: string;
  label: string;
  type: FieldType;
  get: (item: T) => unknown;
  /** Allowed values for enum fields. */
  options?: string[];
}

export type Operator =
  | "eq"
  | "neq"
  | "contains"
  | "startsWith"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "in"
  | "isEmpty";

export const OPERATORS: Record<FieldType, Operator[]> = {
  string: ["contains", "eq", "neq", "startsWith", "isEmpty"],
  number: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "isEmpty"],
  date: ["eq", "gt", "gte", "lt", "lte", "between", "isEmpty"],
  enum: ["eq", "neq", "in", "isEmpty"],
};

export const OPERATOR_LABELS: Record<Operator, string> = {
  eq: "is",
  neq: "is not",
  contains: "contains",
  startsWith: "starts with",
  gt: "greater than",
  gte: "at least",
  lt: "less than",
  lte: "at most",
  between: "between",
  in: "is any of",
  isEmpty: "is empty",
};

export interface Condition {
  kind: "condition";
  id: string;
  field: string;
  op: Operator;
  value?: unknown;
}

export interface Group {
  kind: "group";
  id: string;
  combinator: "and" | "or";
  negate?: boolean;
  children: (Condition | Group)[];
}

export type Query = Group;

let ids = 0;
export const newId = () => `f${++ids}`;
export const emptyQuery = (): Query => ({ kind: "group", id: newId(), combinator: "and", children: [] });

/** Problems that would make the query fail; empty when it is valid. */
export function validateQuery<T>(query: Query, fields: FieldDef<T>[]): string[] {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const problems: string[] = [];
  const visit = (node: Condition | Group) => {
    if (node.kind === "group") return node.children.forEach(visit);
    const field = byKey.get(node.field);
    if (!field) return problems.push(`Unknown field "${node.field}".`);
    if (!OPERATORS[field.type].includes(node.op)) return problems.push(`"${OPERATOR_LABELS[node.op]}" does not apply to ${field.label}.`);
    if (node.op === "isEmpty") return;
    if (node.op === "between") {
      if (!Array.isArray(node.value) || node.value.length !== 2) problems.push(`${field.label} "between" needs two values.`);
      return;
    }
    if (node.op === "in" && (!Array.isArray(node.value) || node.value.length === 0)) return problems.push(`${field.label} "is any of" needs at least one value.`);
    if (node.value === undefined || node.value === "") return problems.push(`${field.label} needs a value.`);
    if (field.type === "number" && !Number.isFinite(Number(node.value))) problems.push(`${field.label} needs a number.`);
    if (field.type === "date" && Number.isNaN(Date.parse(String(node.value)))) problems.push(`${field.label} needs a date.`);
  };
  visit(query);
  return problems;
}

type Predicate<T> = (item: T) => boolean;

const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

function toComparable(type: FieldType, v: unknown): number | string {
  if (type === "number") return Number(v);
  if (type === "date") return new Date(v as string | number | Date).getTime();
  return String(v ?? "").toLowerCase();
}

function compileCondition<T>(c: Condition, field: FieldDef<T>): Predicate<T> {
  const { type, get } = field;
  if (c.op === "isEmpty") return (item) => empty(get(item));
  // Normalise the operand once, not per item.
  const cmp = (v: unknown) => toComparable(type, v);
  if (c.op === "between") {
    const [a, b] = (c.value as unknown[]).map(cmp);
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    return (item) => {
      const v = get(item);
      if (empty(v)) return false;
      const x = cmp(v);
      return x >= lo && x <= hi;
    };
  }
  if (c.op === "in") {
    const set = new Set((c.value as unknown[]).map(cmp));
    return (item) => set.has(cmp(get(item)));
  }
  const operand = cmp(c.value);
  const test: Record<Exclude<Operator, "isEmpty" | "between" | "in">, (x: number | string) => boolean> = {
    eq: (x) => x === operand,
    neq: (x) => x !== operand,
    contains: (x) => String(x).includes(String(operand)),
    startsWith: (x) => String(x).startsWith(String(operand)),
    gt: (x) => x > operand,
    gte: (x) => x >= operand,
    lt: (x) => x < operand,
    lte: (x) => x <= operand,
  };
  const t = test[c.op as keyof typeof test];
  return (item) => {
    const v = get(item);
    if (empty(v)) return c.op === "neq";
    return t(cmp(v));
  };
}

/**
 * Compiles a query into a predicate. Throws if the query is invalid. An
 * empty group matches everything. AND/OR short-circuit.
 */
export function compileQuery<T>(query: Query, fields: FieldDef<T>[]): Predicate<T> {
  const problems = validateQuery(query, fields);
  if (problems.length) throw new Error(problems.join(" "));
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const build = (node: Condition | Group): Predicate<T> => {
    if (node.kind === "condition") return compileCondition(node, byKey.get(node.field)!);
    const parts = node.children.map(build);
    let p: Predicate<T>;
    if (parts.length === 0) p = () => true;
    else if (node.combinator === "and") p = (item) => parts.every((fn) => fn(item));
    else p = (item) => parts.some((fn) => fn(item));
    return node.negate ? (item) => !p(item) : p;
  };
  return build(query);
}

/**
 * Filters with a cache: the same query on the same array returns the same
 * result without re-running, and each distinct query is compiled once.
 */
export function createFilterEngine<T>(fields: FieldDef<T>[]) {
  const compiled = new Map<string, Predicate<T>>();
  const results = new WeakMap<readonly T[], Map<string, T[]>>();
  let compiles = 0;
  const keyOf = (query: Query) => JSON.stringify(query, (k, v) => (k === "id" ? undefined : v));

  return {
    apply(items: readonly T[], query: Query): T[] {
      const key = keyOf(query);
      let perItems = results.get(items);
      const cached = perItems?.get(key);
      if (cached) return cached;
      let predicate = compiled.get(key);
      if (!predicate) {
        predicate = compileQuery(query, fields);
        compiled.set(key, predicate);
        compiles++;
      }
      const out = items.filter(predicate);
      if (!perItems) results.set(items, (perItems = new Map()));
      perItems.set(key, out);
      return out;
    },
    compileCount: () => compiles,
  };
}

// ---------------------------------------------------------------------------
// Saved filters
// ---------------------------------------------------------------------------

export interface SavedFilter {
  name: string;
  query: Query;
  savedAt: number;
}

/** Saved filters under one storage key, newest first. Names are unique (case-insensitive). */
export function savedFilterStore(storageKey: string, storage: Pick<Storage, "getItem" | "setItem"> = localStorage, now = () => Date.now()) {
  const read = (): SavedFilter[] => {
    try {
      const parsed = JSON.parse(storage.getItem(storageKey) ?? "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const write = (list: SavedFilter[]) => storage.setItem(storageKey, JSON.stringify(list));
  return {
    list: read,
    save(name: string, query: Query, overwrite = false): SavedFilter {
      const trimmed = name.trim();
      if (!trimmed) throw new Error("Name the filter to save it.");
      const list = read();
      const existing = list.findIndex((f) => f.name.toLowerCase() === trimmed.toLowerCase());
      if (existing !== -1 && !overwrite) throw new Error(`A filter named "${trimmed}" already exists.`);
      const entry = { name: trimmed, query, savedAt: now() };
      write([entry, ...list.filter((_, i) => i !== existing)]);
      return entry;
    },
    remove(name: string) {
      write(read().filter((f) => f.name !== name));
    },
  };
}

/** Encodes a query for a URL search param. */
export function encodeQuery(query: Query): string {
  const bytes = new TextEncoder().encode(JSON.stringify(query));
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decodes and validates a shared query; returns null for anything malformed or invalid. */
export function decodeQuery<T>(encoded: string, fields: FieldDef<T>[]): Query | null {
  try {
    const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
    const query = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))));
    if (query?.kind !== "group" || !Array.isArray(query.children)) return null;
    return validateQuery(query, fields).length ? null : query;
  } catch {
    return null;
  }
}
