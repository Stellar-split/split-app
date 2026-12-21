import React from "react";
import { render, screen, fireEvent, within, act } from "@testing-library/react";
import VersionControlPanel from "../components/VersionControlPanel";
import { VersionConflictError, VersionStore, diff } from "../lib/versionControl";

type Invoice = { title: string; amount: number; recipients: { name: string; share: number }[]; notes?: string };

const v1: Invoice = { title: "Dinner", amount: 90, recipients: [{ name: "Ana", share: 50 }, { name: "Bo", share: 50 }] };

function makeStore() {
  let t = 1_700_000_000_000;
  return new VersionStore<Invoice>(v1, "ana", { now: () => (t += 60_000) });
}

describe("Version control and history", () => {
  it("tracks each change as a numbered version with author and message, skipping no-op commits", () => {
    const store = makeStore();
    store.commit({ ...v1, amount: 120 }, "bo", "Added drinks");
    const same = store.commit({ ...v1, amount: 120 }, "bo", "Again");

    expect(same.number).toBe(2);
    expect(store.history().map((v) => [v.number, v.author, v.message])).toEqual([
      [2, "bo", "Added drinks"],
      [1, "ana", "Created"],
    ]);
    expect(store.head.content.amount).toBe(120);
  });

  it("keeps stored versions independent of later edits to the caller's object", () => {
    const store = makeStore();
    const draft = { ...v1, recipients: [...v1.recipients.map((r) => ({ ...r }))] };
    store.commit(draft, "ana", "Edit");
    draft.recipients[0].share = 99;
    expect(store.head.content.recipients[0].share).toBe(50);
  });

  it("compares any two versions field by field, including nested and array changes", () => {
    const store = makeStore();
    store.commit(
      { ...v1, amount: 100, recipients: [{ name: "Ana", share: 40 }, { name: "Bo", share: 40 }, { name: "Cy", share: 20 }], notes: "split 3 ways" },
      "ana",
      "Add Cy",
    );
    expect(store.compare(1, 2)).toEqual([
      { path: "amount", kind: "changed", before: 90, after: 100 },
      { path: "notes", kind: "added", after: "split 3 ways" },
      { path: "recipients.0.share", kind: "changed", before: 50, after: 40 },
      { path: "recipients.1.share", kind: "changed", before: 50, after: 40 },
      { path: "recipients.2", kind: "added", after: { name: "Cy", share: 20 } },
    ]);
    expect(store.compare(2, 1).find((c) => c.path === "notes")).toEqual({ path: "notes", kind: "removed", before: "split 3 ways" });
    expect(diff({ a: [1, 2] }, { a: [1, 2] })).toEqual([]);
  });

  it("rolls back by adding a new version, so the rollback can itself be undone", () => {
    const store = makeStore();
    store.commit({ ...v1, amount: 120 }, "bo", "Raise");
    store.commit({ ...v1, amount: 150, title: "Dinner + taxi" }, "bo", "Taxi");

    const restored = store.rollback(1, "ana");
    expect(restored).toMatchObject({ number: 4, rolledBackFrom: 1, message: "Rolled back to version 1", author: "ana" });
    expect(store.head.content).toEqual(v1);
    expect(store.history()).toHaveLength(4); // nothing was deleted

    store.rollback(3, "ana");
    expect(store.head.content.title).toBe("Dinner + taxi");
    expect(() => store.rollback(42, "ana")).toThrow("Version 42 not found.");
  });

  it("refuses commits and rollbacks based on a stale version instead of overwriting", () => {
    const store = makeStore();
    const seenByBo = store.head.number;
    store.commit({ ...v1, amount: 100 }, "ana", "Ana's edit");

    expect(() => store.commit({ ...v1, amount: 200 }, "bo", "Bo's edit", seenByBo)).toThrow(VersionConflictError);
    expect(() => store.rollback(1, "bo", seenByBo)).toThrow("Version 1 is no longer the latest (now 2)");
    expect(store.head.content.amount).toBe(100);

    const small = new VersionStore({ n: 0 }, "a", { maxVersions: 3 });
    for (let n = 1; n <= 5; n++) small.commit({ n }, "a", `n=${n}`);
    expect(small.history().map((v) => v.number)).toEqual([6, 5, 4]);
  });

  it("displays the history with the current version marked and compares a version with it", () => {
    const store = makeStore();
    store.commit({ ...v1, amount: 120 }, "bo", "Added drinks");
    render(<VersionControlPanel store={store} user="ana" />);

    const items = within(screen.getByRole("list")).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Version 2Current");
    expect(items[0]).toHaveTextContent("bo · ");
    expect(items[0]).toHaveAttribute("aria-current", "true");
    expect(items[1]).toHaveTextContent("Created");

    fireEvent.click(screen.getByRole("button", { name: "Compare version 1 with current" }));
    expect(screen.getByRole("region", { name: "Changes from version 1 to 2" })).toHaveTextContent("changed amount: 90 → 120");
  });

  it("restores a version only after confirmation, and shows a conflict if the history moved", () => {
    const store = makeStore();
    store.commit({ ...v1, amount: 120 }, "bo", "Added drinks");
    render(<VersionControlPanel store={store} user="ana" />);

    fireEvent.click(screen.getByRole("button", { name: "Restore version 1" }));
    const dialog = screen.getByRole("alertdialog", { name: "Restore version 1?" });
    expect(dialog).toHaveTextContent("amount: 120 → 90");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(store.head.number).toBe(2);

    fireEvent.click(screen.getByRole("button", { name: "Restore version 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(store.head).toMatchObject({ number: 3, rolledBackFrom: 1, author: "ana" });
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Rolled back to version 1");

    // Someone commits while the confirmation is open: the restore is refused.
    fireEvent.click(screen.getByRole("button", { name: "Restore version 2" }));
    act(() => {
      store.commit({ ...v1, amount: 500 }, "bo", "Concurrent");
    });
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Version 3 is no longer the latest (now 4)");
    expect(store.head).toMatchObject({ number: 4, message: "Concurrent" });
  });
});
