import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import FeeEstimationDisplay, {
  calculateFeeEstimate,
  stroopsToXlm,
} from "@/components/FeeEstimationDisplay";

vi.mock("@/hooks/useFeeEstimate", () => ({
  FALLBACK_BASE_FEE: 100,
  useFeeEstimate: vi.fn(() => ({
    baseFee: 100,
    medianFee: 150,
    p90Fee: 300,
    loading: false,
    error: null,
  })),
}));

describe("FeeEstimationDisplay (#1244)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const { useFeeEstimate } = await import("@/hooks/useFeeEstimate");
    vi.mocked(useFeeEstimate).mockReturnValue({
      baseFee: 100,
      medianFee: 150,
      p90Fee: 300,
      loading: false,
      error: null,
    });
  });

  it("calculates fees accurately for multiple operations and converts stroops to XLM", () => {
    const result = calculateFeeEstimate({
      operationCount: 3,
      baseFeeStroops: 100,
      medianFeeStroops: 150,
      p90FeeStroops: 300,
      xlmPriceUsd: 0.25,
    });

    expect(result.tiers.economy.totalStroops).toBe(300);
    expect(result.tiers.standard.totalStroops).toBe(450);
    expect(result.tiers.priority.totalStroops).toBe(900);
    expect(result.tiers.priority.totalXlm).toBe(stroopsToXlm(900));
    expect(result.tiers.priority.deltaFromEconomyStroops).toBe(600);
    expect(result.tiers.economy.totalUsd).toBe("$0.000008");
  });

  it("supports display options for compact vs detailed mode and unit selection", () => {
    render(<FeeEstimationDisplay operationCount={2} />);

    // Detailed mode shows breakdown and comparison initially
    expect(screen.getByLabelText("Fee breakdown")).toBeInTheDocument();
    expect(screen.getByText("Tier Comparison")).toBeInTheDocument();

    // Switch unit to stroops only
    fireEvent.change(screen.getByLabelText("Fee unit"), { target: { value: "stroops" } });
    expect(screen.getByTestId("selected-fee-total")).toHaveTextContent("300 stroops");
    expect(screen.getByTestId("selected-fee-total")).not.toHaveTextContent("XLM");

    // Switch to compact mode hides breakdown and tier comparison
    fireEvent.click(screen.getByRole("button", { name: "compact" }));
    expect(screen.queryByLabelText("Fee breakdown")).not.toBeInTheDocument();
    expect(screen.queryByText("Tier Comparison")).not.toBeInTheDocument();
  });

  it("renders a detailed fee breakdown with base, operation, and surge premium fees", () => {
    render(<FeeEstimationDisplay operationCount={3} initialTier="priority" />);

    const breakdown = screen.getByLabelText("Fee breakdown");
    expect(breakdown).toHaveTextContent("100 stroops"); // base ledger fee
    expect(breakdown).toHaveTextContent("200 stroops"); // 2 additional operations * 100
    expect(breakdown).toHaveTextContent("600 stroops"); // priority surge premium (900 - 300)
    expect(breakdown).toHaveTextContent("0.0000900 XLM (900 stroops)");
  });

  it("compares economy, standard, and priority tiers and notifies on selection", () => {
    const onSelectTier = vi.fn();
    render(<FeeEstimationDisplay operationCount={2} onSelectTier={onSelectTier} />);

    expect(screen.getByText("Lowest fee")).toBeInTheDocument();
    expect(screen.getByText("+100 stroops vs Economy")).toBeInTheDocument();
    expect(screen.getByText("+400 stroops vs Economy")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Priority/i }));
    expect(onSelectTier).toHaveBeenCalledWith(
      expect.objectContaining({ id: "priority", totalStroops: 600 }),
    );
    expect(screen.getByTestId("selected-fee-total")).toHaveTextContent("600 stroops");
  });

  it("displays loading state while fee stats are being fetched", async () => {
    const { useFeeEstimate } = await import("@/hooks/useFeeEstimate");
    vi.mocked(useFeeEstimate).mockReturnValue({
      baseFee: undefined,
      medianFee: undefined,
      p90Fee: undefined,
      loading: true,
      error: null,
    });

    render(<FeeEstimationDisplay operationCount={1} />);
    expect(screen.getByRole("status")).toHaveTextContent(/calculating network fee estimates/i);
  });

  it("shows fallback warning when fee stats fail to load", async () => {
    const { useFeeEstimate } = await import("@/hooks/useFeeEstimate");
    vi.mocked(useFeeEstimate).mockReturnValue({
      baseFee: undefined,
      medianFee: undefined,
      p90Fee: undefined,
      loading: false,
      error: "Horizon timeout",
    });

    render(<FeeEstimationDisplay operationCount={1} />);
    expect(screen.getByRole("alert")).toHaveTextContent(/fallback base fee estimates/i);
    expect(screen.getByTestId("selected-fee-total")).toHaveTextContent("150 stroops");
  });
});
