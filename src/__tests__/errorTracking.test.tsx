import React from "react";
import { render, screen, fireEvent, act, within } from "@testing-library/react";
import ErrorDashboard from "../components/ErrorDashboard";
import { createErrorTracker, fingerprint, scrub } from "../lib/errorTracker";

const SECRET = "SBX3QMDLSRFPB2KZMJ5CIBJ4OLZNBIVMQTZ5ZHU5FBT5BHFDR6JTGF5Z";

describe("Error tracking and logging", () => {
  it("captures an exception with tags, extra data, release and breadcrumbs", () => {
    const tracker = createErrorTracker({ release: "1.4.0", now: () => 1000 });
    tracker.logger.info("Opened invoice", { invoiceId: "inv_1" });
    tracker.logger.warn("Horizon slow");

    const event = tracker.captureException(new TypeError("Cannot read amount"), {
      tags: { route: "/invoice/[id]" },
      extra: { invoiceId: "inv_1" },
    });

    expect(event).toMatchObject({
      name: "TypeError",
      message: "Cannot read amount",
      level: "error",
      release: "1.4.0",
      tags: { route: "/invoice/[id]" },
      extra: { invoiceId: "inv_1" },
    });
    expect(event.breadcrumbs.map((b) => b.message)).toEqual(["Opened invoice", "Horizon slow"]);
    // Non-Error values are captured too.
    expect(tracker.captureException("plain string").message).toBe("plain string");
    expect(tracker.captureException({ code: 42 }).message).toBe('{"code":42}');
  });

  it("captures uncaught errors and unhandled rejections once installed, and stops after uninstall", () => {
    const tracker = createErrorTracker();
    const uninstall = tracker.install(window);

    const errorEvent = new Event("error") as Event & { error?: unknown };
    errorEvent.error = new RangeError("boom");
    window.dispatchEvent(errorEvent);
    const rejection = new Event("unhandledrejection") as Event & { reason?: unknown };
    rejection.reason = new Error("network down");
    window.dispatchEvent(rejection);

    expect(tracker.groups().map((g) => [g.name, g.message, g.level])).toEqual(
      expect.arrayContaining([
        ["RangeError", "boom", "fatal"],
        ["Error", "network down", "error"],
      ]),
    );

    uninstall();
    window.dispatchEvent(rejection);
    expect(tracker.groups().reduce((n, g) => n + g.count, 0)).toBe(2);
  });

  it("removes secret keys, tokens and emails before anything is stored or sent", () => {
    expect(scrub(`seed ${SECRET} for a@b.io with Bearer abc.def`)).toBe("seed [secret-key] for [email] with Bearer [token]");

    const tracker = createErrorTracker();
    tracker.logger.info("signing", { secretKey: SECRET, user: "x@y.com", nested: { password: "hunter2" } });
    const event = tracker.captureException(new Error(`bad seed ${SECRET}`), { extra: { token: "t", memo: SECRET } });

    expect(event.message).toBe("bad seed [secret-key]");
    expect(event.extra).toEqual({ token: "[redacted]", memo: "[secret-key]" });
    expect(tracker.logs()[0].context).toEqual({ secretKey: "[redacted]", user: "[email]", nested: { password: "[redacted]" } });
    expect(JSON.stringify(event)).not.toContain(SECRET);
  });

  it("groups errors that differ only by ids and numbers", () => {
    const tracker = createErrorTracker();
    tracker.captureException(new Error("Invoice 123 not found"));
    tracker.captureException(new Error("Invoice 456 not found"));
    tracker.captureException(new Error("Invoice 3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b not found"));
    tracker.captureException(new Error("Wallet locked"));

    const groups = tracker.groups();
    expect(groups.map((g) => g.count)).toEqual([3, 1]);
    expect(groups[0].message).toBe("Invoice 123 not found");
    expect(fingerprint("Error", "Invoice 1 not found")).toBe(fingerprint("Error", "Invoice 99 not found"));
    expect(fingerprint("Error", "a")).not.toBe(fingerprint("TypeError", "a"));
  });

  it("aggregates logs by level, drops those below the minimum, and keeps a bounded buffer", () => {
    const tracker = createErrorTracker({ minLevel: "info", maxLogs: 3 });
    tracker.logger.debug("noise");
    tracker.logger.info("one");
    tracker.logger.info("two");
    tracker.logger.warn("three");
    tracker.logger.error("four");

    expect(tracker.logs().map((l) => l.message)).toEqual(["two", "three", "four"]);
    expect(tracker.logSummary()).toEqual({ debug: 0, info: 1, warn: 1, error: 1 });
    expect(tracker.logs("warn").map((l) => l.message)).toEqual(["three"]);
  });

  it("reports events to the transport in a batch and keeps them when sending fails", async () => {
    const transport = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined);
    const tracker = createErrorTracker({ transport });
    tracker.captureException(new Error("a"));
    tracker.captureException(new Error("b"));

    expect(await tracker.flush()).toBe(0); // failed: still queued
    expect(tracker.pending()).toBe(2);

    tracker.captureException(new Error("c"));
    expect(await tracker.flush()).toBe(3);
    expect(transport).toHaveBeenLastCalledWith([
      expect.objectContaining({ message: "a" }),
      expect.objectContaining({ message: "b" }),
      expect.objectContaining({ message: "c" }),
    ]);
    expect(tracker.pending()).toBe(0);
    expect(await tracker.flush()).toBe(0);
  });

  it("shows counts, error groups and filtered logs on the dashboard, updating live", () => {
    const tracker = createErrorTracker({ now: () => Date.UTC(2026, 0, 1) });
    render(<ErrorDashboard tracker={tracker} />);
    expect(screen.getByText("No errors captured.")).toBeInTheDocument();

    act(() => {
      tracker.logger.info("Loaded dashboard");
      tracker.logger.warn("Rate limited");
      tracker.captureException(new Error("Invoice 1 not found"));
      tracker.captureException(new Error("Invoice 2 not found"));
    });

    expect(screen.getByTestId("count-error")).toHaveTextContent("2");
    expect(screen.getByTestId("count-warn")).toHaveTextContent("1");
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Error: Invoice 1 not found");
    expect(rows[1]).toHaveTextContent("2");

    fireEvent.change(screen.getByLabelText("Log level"), { target: { value: "warn" } });
    const logs = within(screen.getByRole("list", { name: "Recent logs" })).getAllByRole("listitem");
    expect(logs.map((l) => l.textContent)).toEqual(["[warn] Rate limited"]);
  });
});
