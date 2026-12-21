import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { CollabDoc, createMemoryHub, type Conflict } from "../lib/collaboration/collabDoc";
import { CollaborativeField, PresenceAvatars } from "../components/CollaborativeField";

function setup(names: string[], options: { now?: () => number; initial?: Record<string, unknown> } = {}) {
  const hub = createMemoryHub();
  const docs = names.map(
    (name) => new CollabDoc({ clientId: name.toLowerCase(), name, transport: hub.transport(), ...options }),
  );
  return { hub, docs };
}

describe("Collaboration features", () => {
  it("syncs edits to every connected client in real time", () => {
    const { docs: [alice, bob, carol] } = setup(["Alice", "Bob", "Carol"]);
    alice.set("title", "Team dinner");
    bob.set("amount", 120);

    for (const doc of [alice, bob, carol]) expect(doc.snapshot()).toEqual({ title: "Team dinner", amount: 120 });
  });

  it("brings a client that joins late up to date", () => {
    const hub = createMemoryHub();
    const alice = new CollabDoc({ clientId: "alice", name: "Alice", transport: hub.transport() });
    alice.set("title", "Rent");
    alice.set("amount", 900);

    const bob = new CollabDoc({ clientId: "bob", name: "Bob", transport: hub.transport(), initial: { title: "" } });
    expect(bob.snapshot()).toEqual({ title: "Rent", amount: 900 });
    // Bob's later edit still wins over Alice's, because the clock moved forward on merge.
    bob.set("amount", 950);
    expect(alice.get("amount")).toBe(950);
  });

  it("lets several users edit different fields at once without losing either change", () => {
    const { hub, docs: [alice, bob] } = setup(["Alice", "Bob"]);
    hub.pause();
    alice.set("title", "Trip");
    bob.set("memo", "Fuel and tolls");
    hub.deliver();

    expect(alice.snapshot()).toEqual({ title: "Trip", memo: "Fuel and tolls" });
    expect(bob.snapshot()).toEqual(alice.snapshot());
  });

  it("converges on the same value for concurrent edits whatever order they arrive in", () => {
    for (const order of ["fifo", "lifo"] as const) {
      const { hub, docs: [alice, bob, carol] } = setup(["Alice", "Bob", "Carol"]);
      hub.pause();
      alice.set("amount", 100);
      bob.set("amount", 200);
      carol.set("amount", 300);
      hub.deliver(order);

      // Equal clocks: the highest client id wins, on every replica.
      expect([alice, bob, carol].map((d) => d.get("amount"))).toEqual([300, 300, 300]);
    }
  });

  it("ignores duplicated and stale operations", () => {
    const hub = createMemoryHub();
    const sent: unknown[] = [];
    const tap = hub.transport();
    tap.subscribe((m) => sent.push(m));
    const alice = new CollabDoc({ clientId: "alice", name: "Alice", transport: hub.transport() });
    const bob = new CollabDoc({ clientId: "bob", name: "Bob", transport: hub.transport() });

    alice.set("title", "v1");
    const firstOp = sent.find((m) => (m as { type: string }).type === "op");
    alice.set("title", "v2");
    // Replay the old op: Bob must keep v2.
    tap.send(firstOp as never);
    tap.send(firstOp as never);
    expect(bob.get("title")).toBe("v2");
  });

  it("reports a conflict to the user whose concurrent edit lost, but not for sequential edits", () => {
    const { hub, docs: [alice, bob] } = setup(["Alice", "Bob"]);
    const aliceConflicts: Conflict[] = [];
    const bobConflicts: Conflict[] = [];
    alice.onConflict((c) => aliceConflicts.push(c));
    bob.onConflict((c) => bobConflicts.push(c));

    // Sequential: Bob saw Alice's edit before making his own.
    alice.set("memo", "a");
    bob.set("memo", "b");
    expect(aliceConflicts).toEqual([]);

    hub.pause();
    alice.set("memo", "Alice's memo");
    bob.set("memo", "Bob's memo");
    hub.deliver();

    expect(alice.get("memo")).toBe("Bob's memo");
    expect(aliceConflicts).toEqual([
      { field: "memo", local: "Alice's memo", remote: "Bob's memo", resolved: "Bob's memo", winner: "bob" },
    ]);
    expect(bobConflicts).toEqual([
      { field: "memo", local: "Bob's memo", remote: "Alice's memo", resolved: "Bob's memo", winner: "bob" },
    ]);
  });

  it("shows who is present and what they are editing, dropping peers who leave or go silent", () => {
    let t = 0;
    const { docs: [alice, bob, carol] } = setup(["Alice", "Bob", "Carol"], { now: () => t });

    render(<PresenceAvatars doc={alice} />);
    expect(screen.getByRole("listitem", { name: "Bob" })).toBeInTheDocument();
    expect(screen.getByRole("listitem", { name: "Carol" })).toBeInTheDocument();

    act(() => bob.setEditing("amount"));
    expect(screen.getByRole("listitem", { name: "Bob, editing amount" })).toBeInTheDocument();
    expect(alice.editorsOf("amount").map((p) => p.name)).toEqual(["Bob"]);

    act(() => carol.close());
    expect(screen.queryByRole("listitem", { name: "Carol" })).not.toBeInTheDocument();

    // Bob stops sending heartbeats; after the TTL he is dropped.
    t = 20_000;
    act(() => alice.heartbeat());
    expect(screen.queryByRole("list", { name: "People editing" })).not.toBeInTheDocument();
  });

  it("binds an input to a shared field with live updates, editing indicators and conflict notice", () => {
    const { hub, docs: [alice, bob] } = setup(["Alice", "Bob"], { initial: { title: "" } });
    render(<CollaborativeField doc={alice} field="title" label="Title" />);
    const input = screen.getByLabelText("Title");

    fireEvent.change(input, { target: { value: "Groceries" } });
    expect(bob.get("title")).toBe("Groceries");

    act(() => bob.set("title", "Groceries + drinks"));
    expect(input).toHaveValue("Groceries + drinks");

    act(() => bob.setEditing("title"));
    expect(screen.getByText("Bob is editing")).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-describedby", "collab-title-editors");

    act(() => hub.pause());
    fireEvent.change(input, { target: { value: "Alice version" } });
    act(() => {
      bob.set("title", "Bob version");
      hub.deliver();
    });
    expect(input).toHaveValue("Bob version");
    expect(screen.getByRole("alert")).toHaveTextContent("Your change “Alice version” was replaced by a concurrent edit.");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
