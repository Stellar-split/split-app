import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import {
  ToastNotificationsProvider,
  useToastNotifications,
  type ToastNotificationsApi,
} from "../components/ToastNotifications";

function setup(props: Partial<React.ComponentProps<typeof ToastNotificationsProvider>> = {}) {
  let api!: ToastNotificationsApi;
  function Capture() {
    api = useToastNotifications();
    return null;
  }
  render(
    <ToastNotificationsProvider {...props}>
      <Capture />
    </ToastNotificationsProvider>,
  );
  return () => api;
}

const advance = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe("Toast notifications", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("displays a toast with its title and message", () => {
    const api = setup();
    act(() => void api().show({ title: "Payment sent", message: "10 XLM to GBXY…", variant: "success" }));

    const toast = screen.getByRole("status");
    expect(toast).toHaveTextContent("Payment sent");
    expect(toast).toHaveTextContent("10 XLM to GBXY…");
    expect(toast).toHaveAttribute("data-variant", "success");
  });

  it("announces errors assertively and other variants politely", () => {
    const api = setup();
    act(() => {
      api().show({ message: "Transaction failed", variant: "error" });
      api().show({ message: "Low balance", variant: "warning" });
    });

    expect(screen.getByRole("alert")).toHaveTextContent("Transaction failed");
    expect(screen.getByRole("alert")).toHaveAttribute("aria-live", "assertive");
    expect(screen.getByRole("status")).toHaveTextContent("Low balance");
  });

  it("dismisses itself after its duration", () => {
    const api = setup({ defaultDuration: 3000 });
    act(() => void api().show({ message: "Copied" }));

    advance(2999);
    expect(screen.getByText("Copied")).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });

  it("keeps a toast with duration 0 until it is dismissed", () => {
    const api = setup();
    act(() => void api().show({ message: "Wallet disconnected", duration: 0 }));

    advance(60_000);
    expect(screen.getByText("Wallet disconnected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(screen.queryByText("Wallet disconnected")).not.toBeInTheDocument();
  });

  it("pauses auto-dismiss while hovered and resumes with the time left", () => {
    const api = setup();
    act(() => void api().show({ message: "Saved", duration: 4000 }));

    advance(3000);
    fireEvent.mouseEnter(screen.getByRole("status"));
    advance(10_000);
    expect(screen.getByText("Saved")).toBeInTheDocument();

    fireEvent.mouseLeave(screen.getByRole("status"));
    advance(999);
    expect(screen.getByText("Saved")).toBeInTheDocument();
    advance(1);
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("stacks up to maxVisible toasts and shows the rest as space frees up", () => {
    const api = setup({ maxVisible: 2, defaultDuration: 0 });
    let first = "";
    act(() => {
      first = api().show({ message: "One" });
      api().show({ message: "Two" });
      api().show({ message: "Three" });
    });

    expect(screen.getAllByRole("status").map((t) => t.textContent)).toEqual([
      expect.stringContaining("One"),
      expect.stringContaining("Two"),
    ]);
    expect(screen.getByText("+1 more")).toBeInTheDocument();

    act(() => api().dismiss(first));
    expect(screen.getByText("Three")).toBeInTheDocument();
    expect(screen.queryByText(/more$/)).not.toBeInTheDocument();
  });

  it("does not start a waiting toast's timer until it is visible", () => {
    const api = setup({ maxVisible: 1 });
    let first = "";
    act(() => {
      first = api().show({ message: "Sticky", duration: 0 });
      api().show({ message: "Queued", duration: 1000 });
    });

    advance(5000);
    act(() => api().dismiss(first));
    expect(screen.getByText("Queued")).toBeInTheDocument();
    advance(1000);
    expect(screen.queryByText("Queued")).not.toBeInTheDocument();
  });

  it("runs a toast's action and dismisses it, unless told to stay", () => {
    const api = setup({ defaultDuration: 0 });
    const undo = jest.fn();
    const retry = jest.fn();
    act(() => {
      api().show({ message: "Invoice archived", action: { label: "Undo", onClick: undo } });
      api().show({ message: "Upload failed", variant: "error", action: { label: "Retry", onClick: retry, dismiss: false } });
    });

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Invoice archived")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Upload failed")).toBeInTheDocument();
  });
});
