import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import TransactionFilterPanel, {
  DEFAULT_TX_FILTER_CRITERIA,
  filterTransactions,
} from "@/components/TransactionFilterPanel";
import type { TxRecord } from "@/lib/transactionHistory";

const MOCK_TRANSACTIONS: TxRecord[] = [
  {
    id: "tx-1",
    pagingToken: "1",
    wallet: "GWALLET",
    hash: "hash_alpha_111",
    type: "payment",
    direction: "incoming",
    amount: "250.0000000",
    asset: "USDC",
    from: "GSENDER1",
    to: "GWALLET",
    counterparty: "GSENDER1",
    createdAt: "2026-05-01T10:00:00Z",
    memo: "Design milestone",
    feeCharged: "100",
    successful: true,
  },
  {
    id: "tx-2",
    pagingToken: "2",
    wallet: "GWALLET",
    hash: "hash_beta_222",
    type: "contract",
    direction: "outgoing",
    amount: "45.0000000",
    asset: "XLM",
    from: "GWALLET",
    to: "GRECIPIENT2",
    counterparty: "GRECIPIENT2",
    createdAt: "2026-05-10T14:30:00Z",
    memo: "Split settlement",
    feeCharged: "200",
    successful: true,
  },
  {
    id: "tx-3",
    pagingToken: "3",
    wallet: "GWALLET",
    hash: "hash_gamma_333",
    type: "path_payment",
    direction: "outgoing",
    amount: "500.0000000",
    asset: "USDC",
    from: "GWALLET",
    to: "GRECIPIENT3",
    counterparty: "GRECIPIENT3",
    createdAt: "2026-05-15T09:15:00Z",
    memo: "Failed transfer",
    feeCharged: "100",
    successful: false,
  },
  {
    id: "tx-4",
    pagingToken: "4",
    wallet: "GWALLET",
    hash: "hash_delta_444",
    type: "payment",
    direction: "self",
    amount: "120.0000000",
    asset: "XLM",
    from: "GWALLET",
    to: "GWALLET",
    counterparty: "GWALLET",
    createdAt: "2026-05-20T18:00:00Z",
    memo: "Rebalance",
    feeCharged: "100",
    successful: true,
  },
];

describe("TransactionFilterPanel (#1246)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  it("filters transactions by search text, direction, asset, and status", () => {
    const bySearch = filterTransactions(MOCK_TRANSACTIONS, {
      ...DEFAULT_TX_FILTER_CRITERIA,
      search: "milestone",
    });
    expect(bySearch.map((t) => t.id)).toEqual(["tx-1"]);

    const byAssetAndStatus = filterTransactions(MOCK_TRANSACTIONS, {
      ...DEFAULT_TX_FILTER_CRITERIA,
      asset: "USDC",
      status: "failed",
    });
    expect(byAssetAndStatus.map((t) => t.id)).toEqual(["tx-3"]);
  });

  it("supports complex AND queries combining type, amount range, and date range", () => {
    const result = filterTransactions(MOCK_TRANSACTIONS, {
      ...DEFAULT_TX_FILTER_CRITERIA,
      types: ["payment", "path_payment"],
      minAmount: "100",
      maxAmount: "300",
      dateFrom: "2026-05-01",
      dateTo: "2026-05-19",
      matchMode: "all",
    });

    expect(result.map((t) => t.id)).toEqual(["tx-1"]);
  });

  it("supports complex OR queries when matchMode is 'any'", () => {
    const result = filterTransactions(MOCK_TRANSACTIONS, {
      ...DEFAULT_TX_FILTER_CRITERIA,
      direction: "incoming",
      status: "failed",
      matchMode: "any",
    });

    expect(result.map((t) => t.id)).toEqual(["tx-1", "tx-3"]);
  });

  it("applies and toggles quick filter chips", () => {
    const onFilterChange = vi.fn();
    render(
      <TransactionFilterPanel
        transactions={MOCK_TRANSACTIONS}
        onFilterChange={onFilterChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Incoming" }));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 1 of 4 transactions",
    );

    // Clicking the active quick filter again resets it
    fireEvent.click(screen.getByRole("button", { name: "Incoming" }));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 4 of 4 transactions",
    );
  });

  it("updates filtered results interactively via form controls", () => {
    render(<TransactionFilterPanel transactions={MOCK_TRANSACTIONS} />);

    fireEvent.change(screen.getByLabelText("Direction"), {
      target: { value: "outgoing" },
    });
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 2 of 4 transactions",
    );

    fireEvent.change(screen.getByLabelText("Min amount"), {
      target: { value: "100" },
    });
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 1 of 4 transactions",
    );
  });

  it("saves named filter presets to localStorage and loads them", () => {
    render(
      <TransactionFilterPanel
        transactions={MOCK_TRANSACTIONS}
        storageKey="test_tx_filters_1"
      />,
    );

    fireEvent.change(screen.getByLabelText("Asset"), { target: { value: "USDC" } });
    fireEvent.change(screen.getByLabelText("Filter preset name"), {
      target: { value: "USDC Only" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Filter" }));

    expect(screen.getByRole("button", { name: "USDC Only" })).toBeInTheDocument();

    // Reset and then reload saved preset
    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 4 of 4 transactions",
    );

    fireEvent.click(screen.getByRole("button", { name: "USDC Only" }));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 2 of 4 transactions",
    );
  });

  it("deletes saved filter presets", () => {
    render(
      <TransactionFilterPanel
        transactions={MOCK_TRANSACTIONS}
        storageKey="test_tx_filters_2"
      />,
    );

    fireEvent.change(screen.getByLabelText("Filter preset name"), {
      target: { value: "My Preset" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Filter" }));
    expect(screen.getByRole("button", { name: "My Preset" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Delete My Preset" }));
    expect(screen.queryByRole("button", { name: "My Preset" })).not.toBeInTheDocument();
  });

  it("resets all active filters including type checkboxes", () => {
    render(<TransactionFilterPanel transactions={MOCK_TRANSACTIONS} />);

    fireEvent.click(screen.getByLabelText("Contract call"));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 1 of 4 transactions",
    );

    fireEvent.click(screen.getByRole("button", { name: "Reset Filters" }));
    expect(screen.getByTestId("filtered-count")).toHaveTextContent(
      "Showing 4 of 4 transactions",
    );
  });
});
