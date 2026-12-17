import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import PaymentScheduleDisplay, {
  summarizePaymentSchedule,
  type PaymentScheduleItem,
} from "@/components/PaymentScheduleDisplay";

const SAMPLE_SCHEDULE: PaymentScheduleItem[] = [
  {
    id: "p1",
    label: "Deposit (25%)",
    dueDate: "2026-05-01",
    amount: 250,
    asset: "USDC",
    status: "paid",
    paidAt: "2026-05-01",
  },
  {
    id: "p2",
    label: "Milestone 1",
    dueDate: "2026-06-01",
    amount: 350,
    asset: "USDC",
    status: "upcoming",
  },
  {
    id: "p3",
    label: "Milestone 2",
    dueDate: "2026-07-01",
    amount: 400,
    asset: "USDC",
    status: "pending",
  },
];

describe("PaymentScheduleDisplay (#1247)", () => {
  it("summarizes paid, upcoming, and next due payment accurately", () => {
    const summary = summarizePaymentSchedule(SAMPLE_SCHEDULE);

    expect(summary.totalScheduled).toBe(1000);
    expect(summary.totalPaid).toBe(250);
    expect(summary.totalUpcoming).toBe(750);
    expect(summary.upcomingCount).toBe(2);
    expect(summary.nextPayment?.id).toBe("p2");
  });

  it("displays the payment schedule in timeline view by default", () => {
    render(<PaymentScheduleDisplay items={SAMPLE_SCHEDULE} />);

    expect(screen.getByLabelText("Payment timeline")).toBeInTheDocument();
    expect(screen.getByTestId("timeline-item-p1")).toHaveTextContent("Deposit (25%)");
    expect(screen.getByTestId("timeline-item-p2")).toHaveTextContent("Milestone 1");
    expect(screen.getByTestId("timeline-item-p3")).toHaveTextContent("Milestone 2");
  });

  it("shows the upcoming payments summary with next due date and remaining total", () => {
    render(<PaymentScheduleDisplay items={SAMPLE_SCHEDULE} />);

    const upcoming = screen.getByLabelText("Upcoming payments");
    expect(upcoming).toHaveTextContent("Upcoming Payments (2)");
    expect(upcoming).toHaveTextContent("Next due: Milestone 1 on 2026-06-01");
    expect(screen.getByTestId("upcoming-total")).toHaveTextContent("750.00 USDC");
  });

  it("allows switching between timeline and list views", () => {
    render(<PaymentScheduleDisplay items={SAMPLE_SCHEDULE} />);

    fireEvent.click(screen.getByRole("button", { name: "list" }));
    expect(screen.getByLabelText("Payment list")).toBeInTheDocument();
    expect(screen.queryByLabelText("Payment timeline")).not.toBeInTheDocument();
    expect(screen.getByTestId("list-item-p2")).toHaveTextContent("350.00 USDC");
  });

  it("supports customization via status filter, show-paid toggle, and sort order", () => {
    render(<PaymentScheduleDisplay items={SAMPLE_SCHEDULE} />);

    // Hide paid items
    fireEvent.click(screen.getByLabelText("Show paid"));
    expect(screen.queryByTestId("timeline-item-p1")).not.toBeInTheDocument();
    expect(screen.getByTestId("timeline-item-p2")).toBeInTheDocument();

    // Reverse sort order
    fireEvent.click(screen.getByLabelText("Toggle sort order"));
    const items = screen.getAllByTestId(/^timeline-item-/);
    expect(items[0]).toHaveAttribute("data-testid", "timeline-item-p3");

    // Filter to upcoming only
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "upcoming" },
    });
    expect(screen.getAllByTestId(/^timeline-item-/)).toHaveLength(1);
    expect(screen.getByTestId("timeline-item-p2")).toBeInTheDocument();
  });

  it("invokes onSelectPayment when a scheduled payment is clicked", () => {
    const onSelectPayment = vi.fn();
    render(
      <PaymentScheduleDisplay
        items={SAMPLE_SCHEDULE}
        onSelectPayment={onSelectPayment}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Milestone 1" }));
    expect(onSelectPayment).toHaveBeenCalledWith(
      expect.objectContaining({ id: "p2", amount: 350 }),
    );
  });
});
