import React, { useState } from "react";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import { DropZone, SortableList } from "../components/DragDrop";
import { fileAccepted, moveBetween, reorder, targetIndex } from "../lib/dragDrop";

const ROW = 50;

/** Gives each list item a 50px-tall box stacked vertically, in DOM order. */
function layoutRows() {
  const items = screen.getAllByRole("listitem");
  items.forEach((el, i) => {
    el.getBoundingClientRect = () => ({ top: i * ROW, left: 0, width: 300, height: ROW, bottom: (i + 1) * ROW, right: 300, x: 0, y: i * ROW, toJSON: () => ({}) });
  });
}

function Harness({ onReorder = jest.fn() }: { onReorder?: jest.Mock }) {
  const [items, setItems] = useState(["Ana", "Bo", "Cy", "Dee"]);
  return (
    <SortableList
      label="Recipients"
      items={items}
      getKey={(s) => s}
      onReorder={(next) => {
        onReorder(next);
        setItems(next);
      }}
      renderItem={(s) => <span>{s}</span>}
    />
  );
}

const order = () => within(screen.getByRole("list", { name: "Recipients" })).getAllByRole("listitem").map((li) => li.textContent?.replace("⠿", ""));
const handle = (name: string) => screen.getByRole("button", { name: `Reorder ${name}` });

describe("Drag and drop", () => {
  afterEach(() => jest.useRealTimers());

  it("reorders, moves between lists and hit-tests without mutating inputs", () => {
    const list = ["a", "b", "c", "d"];
    expect(reorder(list, 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(reorder(list, 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(reorder(list, 1, 99)).toEqual(["a", "c", "d", "b"]);
    expect(reorder(list, 9, 0)).toEqual(list);
    expect(list).toEqual(["a", "b", "c", "d"]);
    expect(moveBetween(["x", "y"], ["p"], 1, 0)).toEqual({ source: ["x"], target: ["y", "p"] });

    const boxes = [0, 1, 2, 3].map((i) => ({ top: i * 50, left: 0, width: 100, height: 50 }));
    expect(targetIndex(boxes, 0, 10)).toBe(0);
    expect(targetIndex(boxes, 0, 130)).toBe(2); // past the midpoints of rows 1 and 2
    expect(targetIndex(boxes, 3, 0)).toBe(0);
  });

  it("drags an item with the mouse to a new position, previewing the drop", () => {
    const onReorder = jest.fn();
    render(<Harness onReorder={onReorder} />);
    layoutRows();

    fireEvent.mouseDown(handle("Ana"), { button: 0, clientX: 10, clientY: 25 });
    fireEvent.mouseMove(window, { clientX: 10, clientY: 140 });
    expect(order()).toEqual(["Bo", "Cy", "Ana", "Dee"]); // live preview
    expect(screen.getByText("Ana").closest("li")).toHaveAttribute("data-dragging", "true");
    expect(handle("Ana")).toHaveAttribute("aria-pressed", "true");

    fireEvent.mouseUp(window);
    expect(onReorder).toHaveBeenCalledWith(["Bo", "Cy", "Ana", "Dee"]);
    expect(order()).toEqual(["Bo", "Cy", "Ana", "Dee"]);
    expect(screen.getByRole("status")).toHaveTextContent("Ana dropped at position 3 of 4.");
  });

  it("treats a press without movement as a click, not a drag", () => {
    const onReorder = jest.fn();
    render(<Harness onReorder={onReorder} />);
    layoutRows();
    fireEvent.mouseDown(handle("Bo"), { button: 0, clientX: 10, clientY: 75 });
    fireEvent.mouseMove(window, { clientX: 12, clientY: 77 }); // under the 5px threshold
    fireEvent.mouseUp(window);
    expect(onReorder).not.toHaveBeenCalled();
    expect(handle("Bo")).toHaveAttribute("aria-pressed", "false");
  });

  it("supports touch: long-press then move drags, a quick swipe scrolls instead", () => {
    jest.useFakeTimers();
    const onReorder = jest.fn();
    render(<Harness onReorder={onReorder} />);
    layoutRows();

    // Quick swipe: moves before the long press completes.
    fireEvent.touchStart(handle("Dee"), { touches: [{ clientX: 10, clientY: 175 }] });
    fireEvent.touchMove(window, { touches: [{ clientX: 10, clientY: 60 }] });
    act(() => jest.advanceTimersByTime(300));
    fireEvent.touchEnd(window);
    expect(onReorder).not.toHaveBeenCalled();

    // Long press, then move to the top.
    fireEvent.touchStart(handle("Dee"), { touches: [{ clientX: 10, clientY: 175 }] });
    act(() => jest.advanceTimersByTime(200));
    expect(handle("Dee")).toHaveAttribute("aria-pressed", "true");
    const move = fireEvent.touchMove(window, { touches: [{ clientX: 10, clientY: 5 }] });
    expect(move).toBe(false); // default prevented: the page does not scroll under the drag
    fireEvent.touchEnd(window);
    expect(onReorder).toHaveBeenCalledWith(["Dee", "Ana", "Bo", "Cy"]);
  });

  it("reorders with the keyboard and announces each step, with Escape to cancel", () => {
    const onReorder = jest.fn();
    render(<Harness onReorder={onReorder} />);
    const status = screen.getByRole("status");

    fireEvent.keyDown(handle("Bo"), { key: " " });
    expect(status).toHaveTextContent("Picked up Bo, position 2 of 4.");
    fireEvent.keyDown(handle("Bo"), { key: "ArrowDown" });
    fireEvent.keyDown(handle("Bo"), { key: "ArrowDown" });
    fireEvent.keyDown(handle("Bo"), { key: "ArrowDown" }); // clamps at the end
    expect(status).toHaveTextContent("Bo, position 4 of 4.");
    fireEvent.keyDown(handle("Bo"), { key: "Escape" });
    expect(status).toHaveTextContent("Reordering cancelled. Bo returned to position 2.");
    expect(onReorder).not.toHaveBeenCalled();
    expect(order()).toEqual(["Ana", "Bo", "Cy", "Dee"]);

    fireEvent.keyDown(handle("Cy"), { key: "Enter" });
    fireEvent.keyDown(handle("Cy"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Cy"), { key: "ArrowUp" });
    fireEvent.keyDown(handle("Cy"), { key: "Enter" });
    expect(onReorder).toHaveBeenCalledWith(["Cy", "Ana", "Bo", "Dee"]);
    expect(status).toHaveTextContent("Cy dropped at position 1 of 4.");
  });

  it("accepts dropped files that match, highlights while dragging over, and explains rejections", () => {
    const onFiles = jest.fn();
    render(<DropZone onFiles={onFiles} accept={[".csv", "image/*"]} label="Drop a recipient list" />);
    const zone = screen.getByText("Drop a recipient list").parentElement!;
    const csv = new File(["a,b"], "recipients.csv", { type: "text/csv" });
    const png = new File(["x"], "logo.png", { type: "image/png" });
    const exe = new File(["x"], "setup.exe", { type: "application/octet-stream" });
    const dataTransfer = { types: ["Files"], files: [csv, png, exe], dropEffect: "none" };

    fireEvent.dragEnter(zone, { dataTransfer });
    fireEvent.dragEnter(zone.querySelector("p")!, { dataTransfer }); // entering a child
    fireEvent.dragLeave(zone.querySelector("p")!, { dataTransfer });
    expect(zone).toHaveAttribute("data-over", "true"); // no flicker when crossing children
    fireEvent.dragOver(zone, { dataTransfer });
    expect(dataTransfer.dropEffect).toBe("copy");

    fireEvent.drop(zone, { dataTransfer });
    expect(zone).not.toHaveAttribute("data-over");
    expect(onFiles).toHaveBeenCalledWith([csv, png]);
    expect(screen.getByRole("alert")).toHaveTextContent("1 file not accepted (allowed: .csv, image/*).");

    // Dragging text (not files) over the zone does not highlight it.
    fireEvent.dragEnter(zone, { dataTransfer: { types: ["text/plain"], files: [] } });
    expect(zone).not.toHaveAttribute("data-over");
    expect(fileAccepted({ name: "A.CSV", type: "" }, [".csv"])).toBe(true);
  });

  it("offers a browse button for keyboard and touch users and enforces the file limit", () => {
    const onFiles = jest.fn();
    render(<DropZone onFiles={onFiles} maxFiles={2} />);
    const input = screen.getByLabelText("Browse files") as HTMLInputElement;
    expect(input).toHaveAttribute("type", "file");
    expect(input.multiple).toBe(true);

    const files = ["a.txt", "b.txt", "c.txt"].map((n) => new File(["x"], n, { type: "text/plain" }));
    fireEvent.change(input, { target: { files } });
    expect(onFiles).toHaveBeenCalledWith(files.slice(0, 2));
    expect(screen.getByRole("alert")).toHaveTextContent("Only 2 files can be added at once.");
  });
});
