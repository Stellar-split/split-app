import React, { useMemo, useState } from "react";
import { TextDecoder, TextEncoder } from "util";
import { render, screen, fireEvent, within } from "@testing-library/react";
import FilterBuilder from "../components/FilterBuilder";
import {
  compileQuery,
  createFilterEngine,
  decodeQuery,
  emptyQuery,
  encodeQuery,
  savedFilterStore,
  validateQuery,
  type Condition,
  type FieldDef,
  type Group,
  type Query,
} from "../lib/filterBuilder";

Object.assign(globalThis, { TextEncoder, TextDecoder });

interface Invoice {
  id: string;
  title: string;
  amount: number;
  status: "pending" | "released" | "refunded";
  due: string;
  memo?: string;
}

const FIELDS: FieldDef<Invoice>[] = [
  { key: "title", label: "Title", type: "string", get: (i) => i.title },
  { key: "amount", label: "Amount", type: "number", get: (i) => i.amount },
  { key: "status", label: "Status", type: "enum", get: (i) => i.status, options: ["pending", "released", "refunded"] },
  { key: "due", label: "Due date", type: "date", get: (i) => i.due },
  { key: "memo", label: "Memo", type: "string", get: (i) => i.memo },
];

const INVOICES: Invoice[] = [
  { id: "1", title: "Team Dinner", amount: 120, status: "pending", due: "2026-01-10", memo: "Friday" },
  { id: "2", title: "Rent January", amount: 1500, status: "released", due: "2026-01-01" },
  { id: "3", title: "Dinner with clients", amount: 300, status: "refunded", due: "2026-02-15", memo: "" },
  { id: "4", title: "Gym", amount: 40, status: "pending", due: "2026-03-01", memo: "monthly" },
];

const c = (field: string, op: Condition["op"], value?: unknown): Condition => ({ kind: "condition", id: `${field}-${op}`, field, op, value });
const g = (combinator: "and" | "or", children: (Condition | Group)[], negate = false): Group => ({ kind: "group", id: `g-${combinator}`, combinator, negate, children });
const run = (q: Query) => INVOICES.filter(compileQuery(q, FIELDS)).map((i) => i.id);

describe("Advanced filtering", () => {
  it("applies typed operators to text, number, enum and date fields", () => {
    expect(run(g("and", [c("title", "contains", "DINNER")]))).toEqual(["1", "3"]); // case-insensitive
    expect(run(g("and", [c("title", "startsWith", "rent")]))).toEqual(["2"]);
    expect(run(g("and", [c("amount", "between", [500, 100])]))).toEqual(["1", "3"]); // reversed bounds
    expect(run(g("and", [c("amount", "gte", "300")]))).toEqual(["2", "3"]);
    expect(run(g("and", [c("status", "in", ["pending", "refunded"])]))).toEqual(["1", "3", "4"]);
    expect(run(g("and", [c("due", "lt", "2026-02-01")]))).toEqual(["1", "2"]);
    expect(run(g("and", [c("memo", "isEmpty")]))).toEqual(["2", "3"]);
    expect(run(g("and", []))).toEqual(["1", "2", "3", "4"]);
  });

  it("evaluates complex nested AND / OR / NOT queries", () => {
    // (status is pending AND amount > 100) OR (title contains dinner AND NOT (status is refunded))
    const query = g("or", [
      { ...g("and", [c("status", "eq", "pending"), c("amount", "gt", 100)]), id: "a" },
      { ...g("and", [c("title", "contains", "dinner"), { ...g("or", [c("status", "eq", "refunded")], true), id: "n" }]), id: "b" },
    ]);
    expect(run(query)).toEqual(["1"]);
    expect(run({ ...query, negate: true })).toEqual(["2", "3", "4"]);
  });

  it("validates queries against the field definitions", () => {
    const bad = g("and", [c("nope", "eq", 1), c("title", "gt", 5), c("amount", "eq", "abc"), c("due", "between", ["2026-01-01"]), c("status", "in", [])]);
    expect(validateQuery(bad, FIELDS)).toEqual([
      'Unknown field "nope".',
      '"greater than" does not apply to Title.',
      "Amount needs a number.",
      'Due date "between" needs two values.',
      'Status "is any of" needs at least one value.',
    ]);
    expect(() => compileQuery(bad, FIELDS)).toThrow('Unknown field "nope".');
  });

  it("compiles each query once and caches results for large lists", () => {
    const big: Invoice[] = Array.from({ length: 100_000 }, (_, i) => ({
      id: String(i),
      title: i % 10 === 0 ? `Dinner ${i}` : `Item ${i}`,
      amount: i % 1000,
      status: (["pending", "released", "refunded"] as const)[i % 3],
      due: "2026-01-01",
    }));
    const engine = createFilterEngine(FIELDS);
    const query = g("and", [c("title", "contains", "dinner"), c("amount", "lt", 500)]);

    const started = performance.now();
    const first = engine.apply(big, query);
    const elapsed = performance.now() - started;
    expect(first).toHaveLength(5_000);
    expect(elapsed).toBeLessThan(1_000);

    // Same query (new ids, same meaning) on the same list: cached result, no recompile.
    const again = engine.apply(big, JSON.parse(JSON.stringify({ ...query, id: "other" })));
    expect(again).toBe(first);
    expect(engine.compileCount()).toBe(1);
    engine.apply(big.slice(0, 10), query);
    expect(engine.compileCount()).toBe(1);
  });

  it("saves, lists and deletes named filters, and shares them as a URL value", () => {
    const store = savedFilterStore("test_filters", localStorage, () => 1000);
    const q = g("and", [c("status", "eq", "pending")]);

    store.save("Pending", q);
    store.save("Big", g("and", [c("amount", "gt", 1000)]));
    expect(store.list().map((f) => f.name)).toEqual(["Big", "Pending"]);
    expect(() => store.save(" pending ", q)).toThrow('A filter named "pending" already exists.');
    store.save("Pending", g("and", [c("status", "eq", "released")]), true);
    expect(store.list()).toHaveLength(2);
    store.remove("Big");
    expect(store.list().map((f) => f.name)).toEqual(["Pending"]);

    const shared = encodeQuery(q);
    expect(shared).toMatch(/^[A-Za-z0-9_-]+$/); // URL-safe
    expect(decodeQuery(shared, FIELDS)).toEqual(q);
    expect(decodeQuery("not-base64!!", FIELDS)).toBeNull();
    expect(decodeQuery(encodeQuery(g("and", [c("secret", "eq", 1)])), FIELDS)).toBeNull();
  });

  it("builds a nested query in the UI, filters live, and saves it", () => {
    function Harness() {
      const [query, setQuery] = useState<Query>(emptyQuery());
      const [saved, setSaved] = useState(savedFilterStore("ui_filters").list());
      const problems = validateQuery(query, FIELDS);
      const results = useMemo(() => (problems.length ? [] : INVOICES.filter(compileQuery(query, FIELDS))), [query, problems.length]);
      const store = savedFilterStore("ui_filters");
      return (
        <>
          <FilterBuilder
            fields={FIELDS}
            query={query}
            onChange={setQuery}
            problems={problems}
            saved={saved}
            onSave={(name) => {
              store.save(name, query);
              setSaved(store.list());
            }}
            onApplySaved={(f) => setQuery(f.query)}
          />
          <output data-testid="results">{results.map((i) => i.id).join(",")}</output>
        </>
      );
    }
    render(<Harness />);
    expect(screen.getByTestId("results")).toHaveTextContent("1,2,3,4");

    fireEvent.click(screen.getAllByRole("button", { name: "Add condition" })[0]);
    const cond = screen.getByRole("group", { name: "Condition on Title" });
    fireEvent.change(within(cond).getByLabelText("Value for Title"), { target: { value: "dinner" } });
    expect(screen.getByTestId("results")).toHaveTextContent(/^1,3$/);

    // Nested OR group: amount > 200 OR status is pending.
    fireEvent.click(screen.getAllByRole("button", { name: "Add group" })[0]);
    const nested = screen.getAllByRole("group").find((el) => el.tagName === "FIELDSET" && el.getAttribute("aria-label")?.startsWith("Group"))!;
    expect(within(nested).getByLabelText("Match")).toHaveValue("or");
    fireEvent.click(within(nested).getByRole("button", { name: "Add condition" }));
    const inner = within(nested).getByRole("group", { name: "Condition on Title" });
    fireEvent.change(within(inner).getByLabelText("Field"), { target: { value: "amount" } });
    const amount = within(nested).getByRole("group", { name: "Condition on Amount" });
    fireEvent.change(within(amount).getByLabelText("Operator"), { target: { value: "gt" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Amount needs a value.");
    fireEvent.change(within(amount).getByLabelText("Value for Amount"), { target: { value: "200" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("results")).toHaveTextContent(/^3$/);

    fireEvent.change(screen.getByLabelText("Filter name"), { target: { value: "Big dinners" } });
    fireEvent.click(screen.getByRole("button", { name: "Save filter" }));
    expect(within(screen.getByRole("list", { name: "Saved filters" })).getByRole("button", { name: "Big dinners" })).toBeInTheDocument();
    expect(savedFilterStore("ui_filters").list()[0].name).toBe("Big dinners");
  });
});
