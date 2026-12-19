import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PaymentHandling from "@/components/pay/PaymentHandling";

describe("PaymentHandling", () => {
  it("displays payment success summary and transaction details", () => {
    render(
      <PaymentHandling
        result={{
          status: "success",
          amount: "125.50",
          asset: "USDC",
          invoiceId: "INV-2026-001",
          txHash: "abc123def456",
          timestamp: "2026-12-17 16:45 UTC",
        }}
      />,
    );

    expect(screen.getByText(/payment successful/i)).toBeInTheDocument();
    expect(screen.getAllByText(/125\.50 USDC/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("INV-2026-001")).toBeInTheDocument();
    expect(screen.getByText("abc123def456")).toBeInTheDocument();
    expect(screen.getByText("2026-12-17 16:45 UTC")).toBeInTheDocument();
  });

  it("triggers receipt and done callbacks on success", async () => {
    const user = userEvent.setup();
    const onViewReceipt = vi.fn();
    const onDone = vi.fn();

    render(
      <PaymentHandling
        result={{ status: "success", amount: "50", asset: "XLM" }}
        onViewReceipt={onViewReceipt}
        onDone={onDone}
      />,
    );

    await user.click(screen.getByRole("button", { name: /view receipt/i }));
    await user.click(screen.getByRole("button", { name: /done/i }));

    expect(onViewReceipt).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("renders clear categorized error message on insufficient funds failure", () => {
    render(
      <PaymentHandling
        result={{
          status: "failure",
          amount: "200.00",
          asset: "USDC",
          errorCode: "insufficient_funds",
          supportReference: "REF-8841",
        }}
      />,
    );

    expect(screen.getByText(/payment failed/i)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/insufficient balance/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/does not have enough balance/i);
  });

  it("renders custom error message when provided", () => {
    render(
      <PaymentHandling
        result={{
          status: "failure",
          amount: "75.00",
          asset: "USDC",
          errorCode: "network_error",
          errorMessage: "Horizon RPC node timed out after 30 seconds.",
        }}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/network connection error/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/horizon rpc node timed out/i);
  });

  it("allows retrying payment and disables retry after maxRetries", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn().mockRejectedValue(new Error("Still failing"));

    render(
      <PaymentHandling
        result={{ status: "failure", amount: "40", asset: "XLM", errorCode: "network_error" }}
        maxRetries={2}
        onRetry={onRetry}
      />,
    );

    const retryBtn = screen.getByRole("button", { name: /retry payment/i });
    await user.click(retryBtn);
    await waitFor(() => {
      expect(onRetry).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/still failing/i);

    await user.click(screen.getByRole("button", { name: /retry payment/i }));
    await waitFor(() => {
      expect(onRetry).toHaveBeenCalledTimes(2);
    });

    const exhaustedBtn = screen.getByRole("button", { name: /retry limit reached/i });
    expect(exhaustedBtn).toBeDisabled();
  });

  it("triggers switch payment method callback", async () => {
    const user = userEvent.setup();
    const onSwitchMethod = vi.fn();

    render(
      <PaymentHandling
        result={{ status: "failure", amount: "90", asset: "USDC", errorCode: "rejected" }}
        onSwitchMethod={onSwitchMethod}
      />,
    );

    await user.click(screen.getByRole("button", { name: /switch payment method/i }));
    expect(onSwitchMethod).toHaveBeenCalledTimes(1);
  });

  it("displays support contact info and copies support reference", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <PaymentHandling
        result={{
          status: "failure",
          amount: "100",
          asset: "USDC",
          supportReference: "SUP-9902",
        }}
        supportEmail="help@stellarsplit.app"
        supportUrl="/support"
      />,
    );

    expect(screen.getByText("SUP-9902")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "help@stellarsplit.app" })).toHaveAttribute(
      "href",
      expect.stringContaining("mailto:help@stellarsplit.app"),
    );
    expect(screen.getByRole("link", { name: /help center/i })).toHaveAttribute("href", "/support");

    await user.click(screen.getByRole("button", { name: /copy reference/i }));
    expect(writeText).toHaveBeenCalledWith("SUP-9902");
    expect(screen.getByRole("button", { name: /copied/i })).toBeInTheDocument();
  });
});
