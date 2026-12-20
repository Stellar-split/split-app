import React from "react";
import { render, screen, act } from "@testing-library/react";
import { LoadingState, SkeletonBlock, SkeletonCard, SkeletonText, Spinner } from "../components/LoadingStates";

const advance = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe("Loading and skeleton states", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("renders skeleton screens as one busy region with decorative placeholders", () => {
    render(
      <>
        <SkeletonText lines={4} label="Loading invoice notes" />
        <SkeletonCard label="Loading payer" />
      </>,
    );

    const text = screen.getByRole("status", { name: "Loading invoice notes" });
    expect(text).toHaveAttribute("aria-busy", "true");
    const lines = text.querySelectorAll("[aria-hidden='true']");
    expect(lines).toHaveLength(4);
    expect(lines[3].className).toMatch(/w-2\/3/); // the last line is shorter
    expect(screen.getByRole("status", { name: "Loading payer" }).querySelector(".rounded-full")).not.toBeNull();
  });

  it("gives the spinner an accessible label and sizes", () => {
    const { container } = render(<Spinner size="lg" label="Fetching balances" />);
    expect(screen.getByRole("status")).toHaveTextContent("Fetching balances");
    expect(container.querySelector("[data-size='lg']")?.className).toMatch(/h-10 w-10/);
  });

  it("supports pulse, shimmer and no animation, and honours reduced motion", () => {
    const { container } = render(
      <>
        <SkeletonBlock animation="pulse" />
        <SkeletonBlock animation="shimmer" />
        <SkeletonBlock animation="none" />
      </>,
    );
    const [pulse, shimmer, none] = Array.from(container.querySelectorAll("[data-animation]"));
    expect(pulse.className).toMatch(/animate-pulse/);
    expect(pulse.className).toMatch(/motion-reduce:animate-none/);
    expect(shimmer.className).toMatch(/skeleton-shimmer/);
    expect(none.className).not.toMatch(/animate-|shimmer/);
  });

  it("shows content directly when nothing is loading", () => {
    render(
      <LoadingState loading={false}>
        <p>Invoice #42</p>
      </LoadingState>,
    );
    expect(screen.getByText("Invoice #42")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("does not flash a loader for a load shorter than the delay", () => {
    const { rerender } = render(
      <LoadingState loading delay={200} fallback={<Spinner label="Loading invoices" />}>
        <p>Invoices</p>
      </LoadingState>,
    );
    advance(150);
    expect(screen.queryByText("Loading invoices")).not.toBeInTheDocument();

    rerender(
      <LoadingState loading={false} delay={200} fallback={<Spinner label="Loading invoices" />}>
        <p>Invoices</p>
      </LoadingState>,
    );
    advance(500);
    expect(screen.queryByText("Loading invoices")).not.toBeInTheDocument();
    expect(screen.getByText("Invoices")).toBeInTheDocument();
  });

  it("shows the loader after the delay and keeps it for at least minDuration", () => {
    const fallback = <SkeletonText label="Loading invoices" />;
    const { rerender } = render(
      <LoadingState loading delay={200} minDuration={500} fallback={fallback}>
        <p>Invoices</p>
      </LoadingState>,
    );
    advance(200);
    expect(screen.getByRole("status", { name: "Loading invoices" })).toBeInTheDocument();

    // Data arrives 100 ms after the skeleton appeared: it stays 400 ms more.
    advance(100);
    rerender(
      <LoadingState loading={false} delay={200} minDuration={500} fallback={fallback}>
        <p>Invoices</p>
      </LoadingState>,
    );
    advance(399);
    expect(screen.getByRole("status", { name: "Loading invoices" })).toBeInTheDocument();
    advance(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Invoices")).toBeInTheDocument();
  });
});
