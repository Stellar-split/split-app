import React, { useRef, useState } from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  IconButton,
  LiveAnnouncerProvider,
  ensureContrast,
  findUnlabelledControls,
  readableTextColor,
  useAnnouncer,
  useFocusReturn,
  useRovingTabIndex,
} from "../lib/a11yFeatures";
import { contrastRatio } from "../lib/contrast";

function Toolbar({ disabled = [] as number[], onActivate = jest.fn(), loop = true }) {
  const items = ["Bold", "Italic", "Underline", "Strike"];
  const { getItemProps } = useRovingTabIndex({
    count: items.length,
    orientation: "horizontal",
    loop,
    isDisabled: (i) => disabled.includes(i),
    onActivate,
  });
  return (
    <div role="toolbar" aria-label="Formatting">
      {items.map((label, i) => (
        <button key={label} {...getItemProps(i)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function AnnounceButton({ message, politeness }: { message: string; politeness?: "polite" | "assertive" }) {
  const announce = useAnnouncer();
  return <button onClick={() => announce(message, politeness)}>announce</button>;
}

function Overlay() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  function Panel() {
    useFocusReturn(ref, true);
    return (
      <div ref={ref} role="dialog" aria-label="Panel">
        <button onClick={() => setOpen(false)}>Close panel</button>
      </div>
    );
  }
  return (
    <>
      <button onClick={() => setOpen(true)}>Open panel</button>
      {open && <Panel />}
    </>
  );
}

describe("Accessibility features", () => {
  afterEach(() => jest.useRealTimers());

  it("announces messages politely or assertively through live regions", () => {
    jest.useFakeTimers();
    render(
      <LiveAnnouncerProvider clearAfterMs={1000}>
        <AnnounceButton message="Payment sent" />
        <AnnounceButton message="Payment failed" politeness="assertive" />
      </LiveAnnouncerProvider>,
    );
    const polite = screen.getByTestId("announcer-polite");
    const assertive = screen.getByTestId("announcer-assertive");
    expect(polite).toHaveAttribute("aria-live", "polite");
    expect(assertive).toHaveAttribute("aria-live", "assertive");

    const [first, second] = screen.getAllByRole("button", { name: "announce" });
    fireEvent.click(first);
    fireEvent.click(second);
    act(() => jest.advanceTimersByTime(60));
    expect(polite).toHaveTextContent("Payment sent");
    expect(assertive).toHaveTextContent("Payment failed");

    act(() => jest.advanceTimersByTime(1000));
    expect(polite).toBeEmptyDOMElement();
  });

  it("re-announces a repeated message by clearing the region first", () => {
    jest.useFakeTimers();
    render(
      <LiveAnnouncerProvider>
        <AnnounceButton message="Saved" />
      </LiveAnnouncerProvider>,
    );
    const polite = screen.getByTestId("announcer-polite");
    fireEvent.click(screen.getByRole("button"));
    act(() => jest.advanceTimersByTime(60));
    expect(polite).toHaveTextContent("Saved");

    fireEvent.click(screen.getByRole("button"));
    expect(polite).toBeEmptyDOMElement();
    act(() => jest.advanceTimersByTime(60));
    expect(polite).toHaveTextContent("Saved");
  });

  it("gives a composite widget a single tab stop and moves with arrow keys, Home and End", () => {
    render(<Toolbar />);
    const [bold, italic, underline, strike] = screen.getAllByRole("button");
    expect([bold, italic, underline, strike].map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);

    bold.focus();
    fireEvent.keyDown(bold, { key: "ArrowRight" });
    expect(italic).toHaveFocus();
    expect(italic.tabIndex).toBe(0);
    expect(bold.tabIndex).toBe(-1);

    fireEvent.keyDown(italic, { key: "End" });
    expect(strike).toHaveFocus();
    fireEvent.keyDown(strike, { key: "ArrowRight" }); // wraps
    expect(bold).toHaveFocus();
    fireEvent.keyDown(bold, { key: "ArrowLeft" });
    expect(strike).toHaveFocus();
    fireEvent.keyDown(strike, { key: "Home" });
    expect(bold).toHaveFocus();
  });

  it("skips disabled items, stops at the ends without looping, and activates with Enter or Space", () => {
    const onActivate = jest.fn();
    render(<Toolbar disabled={[1]} loop={false} onActivate={onActivate} />);
    const [bold, italic, underline] = screen.getAllByRole("button");
    expect(italic).toHaveAttribute("aria-disabled", "true");

    bold.focus();
    fireEvent.keyDown(bold, { key: "ArrowLeft" }); // no loop: stays
    expect(bold).toHaveFocus();
    fireEvent.keyDown(bold, { key: "ArrowRight" });
    expect(underline).toHaveFocus();

    fireEvent.keyDown(underline, { key: "Enter" });
    fireEvent.keyDown(underline, { key: " " });
    expect(onActivate.mock.calls).toEqual([[2], [2]]);
  });

  it("moves focus into an overlay and returns it to the trigger when it closes", () => {
    render(<Overlay />);
    const trigger = screen.getByRole("button", { name: "Open panel" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Close panel" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(trigger).toHaveFocus();
  });

  it("labels icon-only buttons for screen readers and hides the icon", () => {
    const onClick = jest.fn();
    render(<IconButton label="Delete invoice" icon={<svg data-testid="icon" />} onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Delete invoice" });
    expect(button).toHaveAttribute("type", "button");
    expect(screen.getByTestId("icon").parentElement).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalled();
  });

  it("finds interactive controls that have no accessible name", () => {
    const { container } = render(
      <div>
        <button aria-label="Close">×</button>
        <button>Save</button>
        <button data-testid="bad-button">
          <svg />
        </button>
        <label htmlFor="amount">Amount</label>
        <input id="amount" />
        <input data-testid="bad-input" />
        <span id="memo-label">Memo</span>
        <textarea aria-labelledby="memo-label" />
        <a href="/x">
          <img alt="Home" src="/h.png" />
        </a>
      </div>,
    );
    expect(findUnlabelledControls(container).map((el) => el.dataset.testid)).toEqual(["bad-button", "bad-input"]);
  });

  it("corrects colours that fail WCAG AA contrast, keeping ones that pass", () => {
    expect(readableTextColor("#ffffff")).toBe("#000000");
    expect(readableTextColor("#1e1b4b")).toBe("#ffffff");

    // Already passing: unchanged.
    expect(ensureContrast("#4338CA", "#ffffff")).toBe("#4338ca");

    // Light grey on white fails; the fix is darker and now passes AA.
    const fixed = ensureContrast("#aaaaaa", "#ffffff");
    expect(contrastRatio("#aaaaaa", "#ffffff")).toBeLessThan(4.5);
    expect(contrastRatio(fixed, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(fixed).not.toBe("#000000"); // closest passing shade, not just black

    // On a dark background it lightens instead.
    const onDark = ensureContrast("#4b5563", "#111827");
    expect(contrastRatio(onDark, "#111827")).toBeGreaterThanOrEqual(4.5);
  });
});
