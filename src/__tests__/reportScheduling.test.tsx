import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import ReportScheduler from "../components/ReportScheduler";
import {
  REPORT_FREQUENCIES,
  computeNextRun,
  createSchedule,
  isDue,
  parseRecipients,
  runDueSchedules,
  validateEmailConfig,
} from "../lib/reportScheduling";

const utc = (iso: string) => new Date(iso);
const email = { recipients: ["finance@example.com"], subject: "Monthly report", format: "pdf" as const };

describe("Report scheduling and delivery", () => {
  it("computes the next daily and weekly run in UTC", () => {
    const from = utc("2026-03-10T12:00:00Z"); // a Tuesday
    expect(computeNextRun({ frequency: "daily", hour: 9 }, from).toISOString()).toBe("2026-03-11T09:00:00.000Z");
    expect(computeNextRun({ frequency: "daily", hour: 15 }, from).toISOString()).toBe("2026-03-10T15:00:00.000Z");
    expect(computeNextRun({ frequency: "weekly", hour: 9, dayOfWeek: 1 }, from).toISOString()).toBe("2026-03-16T09:00:00.000Z");
    // Same weekday, later hour: this week.
    expect(computeNextRun({ frequency: "weekly", hour: 18, dayOfWeek: 2 }, from).toISOString()).toBe("2026-03-10T18:00:00.000Z");
  });

  it("computes monthly and quarterly runs, clamping to short months", () => {
    expect(computeNextRun({ frequency: "monthly", hour: 8, dayOfMonth: 31 }, utc("2026-01-31T09:00:00Z")).toISOString())
      .toBe("2026-02-28T08:00:00.000Z");
    expect(computeNextRun({ frequency: "monthly", hour: 8, dayOfMonth: 15 }, utc("2026-12-20T00:00:00Z")).toISOString())
      .toBe("2027-01-15T08:00:00.000Z");
    // Quarterly runs in Jan/Apr/Jul/Oct.
    expect(computeNextRun({ frequency: "quarterly", hour: 8, dayOfMonth: 1 }, utc("2026-05-10T00:00:00Z")).toISOString())
      .toBe("2026-07-01T08:00:00.000Z");
  });

  it("validates the email configuration and parses recipient lists", () => {
    expect(validateEmailConfig(email)).toEqual([]);
    expect(validateEmailConfig({ recipients: [], subject: " ", format: "pdf" })).toEqual([
      "Add at least one recipient.",
      "Subject is required.",
    ]);
    expect(validateEmailConfig({ ...email, recipients: ["ok@example.com", "nope"] })).toEqual([
      "Invalid email address: nope",
    ]);
    expect(parseRecipients(" A@Example.com, b@example.com;a@example.com  c@example.com ")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
    ]);
    expect(() => createSchedule({ name: "x", frequency: "daily", hour: 24, email })).toThrow("Hour must be 0-23.");
  });

  it("offers every frequency and the matching day field in the scheduling form", () => {
    render(<ReportScheduler schedules={[]} onSave={jest.fn()} />);
    const frequency = screen.getByLabelText("Frequency");
    expect(within(frequency).getAllByRole("option").map((o) => o.textContent)).toEqual(REPORT_FREQUENCIES.map((f) => f.label));

    expect(screen.getByLabelText("Day of week")).toBeInTheDocument();
    fireEvent.change(frequency, { target: { value: "monthly" } });
    expect(screen.queryByLabelText("Day of week")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Day of month")).toBeInTheDocument();
    fireEvent.change(frequency, { target: { value: "daily" } });
    expect(screen.queryByLabelText("Day of month")).not.toBeInTheDocument();
  });

  it("schedules a report from the form with its email configuration", () => {
    const onSave = jest.fn();
    render(<ReportScheduler schedules={[]} onSave={onSave} now={() => utc("2026-03-10T12:00:00Z")} />);

    fireEvent.change(screen.getByLabelText("Report name"), { target: { value: "Payouts" } });
    fireEvent.change(screen.getByLabelText("Frequency"), { target: { value: "monthly" } });
    fireEvent.change(screen.getByLabelText("Day of month"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Hour (UTC)"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "cfo@example.com, ops@example.com" } });
    fireEvent.change(screen.getByLabelText("Email subject"), { target: { value: "Payout report" } });
    fireEvent.change(screen.getByLabelText("Format"), { target: { value: "csv" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule report" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved = onSave.mock.calls[0][0];
    expect(saved).toMatchObject({
      name: "Payouts",
      frequency: "monthly",
      dayOfMonth: 5,
      hour: 7,
      active: true,
      nextRunAt: "2026-04-05T07:00:00.000Z",
      email: { recipients: ["cfo@example.com", "ops@example.com"], subject: "Payout report", format: "csv" },
      deliveries: [],
    });
  });

  it("refuses to schedule with an invalid email configuration", () => {
    const onSave = jest.fn();
    render(<ReportScheduler schedules={[]} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText("Report name"), { target: { value: "Payouts" } });
    fireEvent.change(screen.getByLabelText("Recipients"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule report" }));

    expect(onSave).not.toHaveBeenCalled();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Invalid email address: not-an-email");
    expect(alert).toHaveTextContent("Subject is required.");
  });

  it("delivers due schedules, tracks success and failure, and advances them", async () => {
    const created = utc("2026-03-01T00:00:00Z");
    const ok = createSchedule({ name: "Daily", frequency: "daily", hour: 9, email }, created);
    const broken = createSchedule(
      { name: "Weekly", frequency: "weekly", hour: 9, dayOfWeek: 0, email: { ...email, recipients: ["bounce@example.com"] } },
      created,
    );
    const paused = { ...createSchedule({ name: "Paused", frequency: "daily", hour: 9, email }, created), active: false };
    const later = createSchedule({ name: "Later", frequency: "monthly", hour: 9, dayOfMonth: 20, email }, created);

    const now = utc("2026-03-01T10:00:00Z"); // a Sunday, after 09:00
    expect([ok, broken, paused, later].map((s) => isDue(s, now))).toEqual([true, true, false, false]);

    const send = jest.fn(async (s) => {
      if (s.email.recipients.includes("bounce@example.com")) throw new Error("SMTP 550 mailbox unavailable");
    });
    const [okAfter, brokenAfter, pausedAfter, laterAfter] = await runDueSchedules([ok, broken, paused, later], now, send);

    expect(send).toHaveBeenCalledTimes(2);
    expect(okAfter.deliveries[0]).toEqual({ at: now.toISOString(), status: "sent", recipients: ["finance@example.com"] });
    expect(okAfter.nextRunAt).toBe("2026-03-02T09:00:00.000Z");
    expect(brokenAfter.deliveries[0]).toMatchObject({ status: "failed", error: "SMTP 550 mailbox unavailable" });
    expect(brokenAfter.nextRunAt).toBe("2026-03-08T09:00:00.000Z");
    expect(pausedAfter).toBe(paused);
    expect(laterAfter).toBe(later);

    render(<ReportScheduler schedules={[okAfter, brokenAfter]} onSave={jest.fn()} />);
    expect(screen.getByTestId(`delivery-${okAfter.id}`)).toHaveTextContent("Last delivery: sent 2026-03-01T10:00:00.000Z");
    expect(screen.getByTestId(`delivery-${brokenAfter.id}`)).toHaveTextContent("failed 2026-03-01T10:00:00.000Z (SMTP 550 mailbox unavailable)");
  });
});
