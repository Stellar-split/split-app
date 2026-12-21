import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { DialogProvider, useDialog, type DialogApi } from "../components/DialogSystem";

const ANIMATION_MS = 150;

/** Renders the provider and hands back its API. */
function setup() {
  let api!: DialogApi;
  function Capture() {
    api = useDialog();
    return null;
  }
  render(
    <DialogProvider animationMs={ANIMATION_MS}>
      <Capture />
    </DialogProvider>,
  );
  return () => api;
}

/** Lets the enter frame and any exit animation finish. */
async function flush(ms = ANIMATION_MS + 20) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe("Dialog system", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("displays an alert dialog and resolves when it is acknowledged", async () => {
    const api = setup();
    let done = false;
    act(() => void api().alert({ title: "Saved", description: "Your invoice was saved." }).then(() => (done = true)));
    await flush();

    expect(screen.getByRole("dialog", { name: "Saved" })).toBeInTheDocument();
    expect(screen.getByText("Your invoice was saved.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    await flush();
    expect(done).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("resolves a confirm dialog with true on confirm", async () => {
    const api = setup();
    let result: boolean | undefined;
    act(() => void api().confirm({ title: "Delete invoice?", confirmLabel: "Delete" }).then((r) => (result = r)));
    await flush();

    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await flush();
    expect(result).toBe(true);
  });

  it("resolves a confirm dialog with false on cancel, Escape, or the close button", async () => {
    const api = setup();
    const results: boolean[] = [];
    for (const dismiss of [
      () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })),
      () => fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" }),
      () => fireEvent.click(screen.getByRole("button", { name: "Close dialog" })),
    ]) {
      act(() => void api().confirm({ title: "Leave page?" }).then((r) => results.push(r)));
      await flush();
      dismiss();
      await flush();
    }
    expect(results).toEqual([false, false, false]);
  });

  it("supports dialog variants, styling the danger action as destructive", async () => {
    const api = setup();
    act(() => void api().confirm({ title: "Remove member?", variant: "danger", confirmLabel: "Remove" }));
    await flush();

    expect(screen.getByTestId("dialog-body")).toHaveAttribute("data-variant", "danger");
    expect(screen.getByRole("button", { name: "Remove" }).className).toMatch(/bg-red-600/);
  });

  it("returns the values entered in a form dialog", async () => {
    const api = setup();
    let values: Record<string, string> | null | undefined;
    act(() =>
      void api()
        .form({
          title: "Add payer",
          fields: [
            { name: "name", label: "Name", required: true },
            { name: "email", label: "Email", type: "email", defaultValue: "a@example.com" },
          ],
          submitLabel: "Add",
        })
        .then((v) => (values = v)),
    );
    await flush();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await flush();
    expect(values).toEqual({ name: "Ada", email: "a@example.com" });
  });

  it("blocks a form dialog submit until required fields are filled, and resolves null on cancel", async () => {
    const api = setup();
    let values: Record<string, string> | null | undefined;
    act(() =>
      void api()
        .form({ title: "Rename", fields: [{ name: "label", label: "Label", required: true }] })
        .then((v) => (values = v)),
    );
    await flush();

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await flush();
    expect(screen.getByRole("alert")).toHaveTextContent("Label is required");
    expect(screen.getByLabelText("Label")).toHaveAttribute("aria-invalid", "true");
    expect(values).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await flush();
    expect(values).toBeNull();
  });

  it("animates in and out, keeping the dialog mounted until the exit animation ends", async () => {
    const api = setup();
    act(() => void api().alert({ title: "Heads up" }));
    expect(screen.getByTestId("dialog-body")).toHaveAttribute("data-state", "entering");
    await flush(20);
    expect(screen.getByTestId("dialog-body")).toHaveAttribute("data-state", "open");

    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.getByTestId("dialog-body")).toHaveAttribute("data-state", "closing");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await flush(ANIMATION_MS - 10);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await flush(20);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
