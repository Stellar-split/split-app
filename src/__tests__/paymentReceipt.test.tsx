import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import PaymentReceiptGenerator, {
  createPaymentReceipt,
  buildReceiptCsv,
  buildReceiptHtml,
} from "@/components/PaymentReceiptGenerator";

vi.mock("@/lib/paymentReceiptEmailer", () => ({
  sendPaymentReceiptEmail: vi.fn(async (data: { recipientEmail: string }) => ({
    success: true,
    messageId: "msg-123",
    recipient: data.recipientEmail,
  })),
}));

const sampleInput = {
  invoiceId: "INV-204",
  invoiceTitle: "Q4 Design Sprint",
  txHash: "abcdef1234567890",
  payerAddress: "GPAYER123456789",
  amountPaid: 150,
  tipAmount: 15,
  asset: "USDC",
  paidAt: "2026-06-01T12:00:00.000Z",
};

describe("PaymentReceiptGenerator (#1245)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.URL.createObjectURL = vi.fn(() => "blob:mock-url");
    globalThis.URL.revokeObjectURL = vi.fn();
    window.open = vi.fn(() => ({ print: vi.fn() } as unknown as Window));
  });

  it("creates a structured payment receipt with accurate totals and receipt number", () => {
    const receipt = createPaymentReceipt(sampleInput);

    expect(receipt.receiptNumber).toBe("RCP-INV-204-ABCDEF12");
    expect(receipt.totalAmount).toBe(165);
    expect(receipt.asset).toBe("USDC");
    expect(receipt.explorerUrl).toContain("abcdef1234567890");
  });

  it("generates a receipt from the interactive creation form", () => {
    render(<PaymentReceiptGenerator />);

    fireEvent.change(screen.getByPlaceholderText("INV-101"), { target: { value: "INV-99" } });
    fireEvent.change(screen.getByPlaceholderText("GABC..."), { target: { value: "GUSER999" } });
    fireEvent.change(screen.getByPlaceholderText("txhash..."), { target: { value: "hash99887766" } });
    fireEvent.change(screen.getByPlaceholderText("100.00"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Receipt" }));

    expect(screen.getByTestId("receipt-preview")).toHaveTextContent("RCP-INV-99-HASH9988");
    expect(screen.getByTestId("receipt-preview")).toHaveTextContent("250.00 USDC");
  });

  it("exports receipt as PDF via printable window and callback", () => {
    const onExportPdf = vi.fn();
    render(<PaymentReceiptGenerator initialInput={sampleInput} onExportPdf={onExportPdf} />);

    fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    expect(onExportPdf).toHaveBeenCalledTimes(1);
    expect(onExportPdf.mock.calls[0][0].receiptNumber).toBe("RCP-INV-204-ABCDEF12");
    expect(onExportPdf.mock.calls[0][1]).toContain("StellarSplit Payment Receipt");
    expect(window.open).toHaveBeenCalledWith("blob:mock-url", "_blank");
  });

  it("supports downloading receipts in JSON, HTML, and CSV formats", () => {
    const onDownload = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<PaymentReceiptGenerator initialInput={sampleInput} onDownload={onDownload} />);

    fireEvent.change(screen.getByLabelText("Download format"), { target: { value: "json" } });
    fireEvent.click(screen.getByRole("button", { name: "Download Receipt" }));
    expect(onDownload).toHaveBeenCalledWith("json", expect.objectContaining({ invoiceId: "INV-204" }));

    fireEvent.change(screen.getByLabelText("Download format"), { target: { value: "csv" } });
    fireEvent.click(screen.getByRole("button", { name: "Download Receipt" }));
    expect(onDownload).toHaveBeenCalledWith("csv", expect.objectContaining({ invoiceId: "INV-204" }));

    const receipt = createPaymentReceipt(sampleInput);
    expect(buildReceiptCsv(receipt)).toContain("RCP-INV-204-ABCDEF12");
    expect(buildReceiptHtml(receipt)).toContain("165.00 USDC");

    clickSpy.mockRestore();
  });

  it("sends payment receipt via email and displays confirmation", async () => {
    render(<PaymentReceiptGenerator initialInput={sampleInput} />);

    fireEvent.change(screen.getByLabelText("Recipient email"), {
      target: { value: "alice@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Receipt sent to alice@example.com");
    });
  });

  it("validates invalid email addresses before sending", async () => {
    const onSendEmail = vi.fn();
    render(<PaymentReceiptGenerator initialInput={sampleInput} onSendEmail={onSendEmail} />);

    fireEvent.change(screen.getByLabelText("Recipient email"), {
      target: { value: "not-an-email" },
    });
    fireEvent.submit(screen.getByLabelText("Recipient email").closest("form")!);

    expect(screen.getByRole("alert")).toHaveTextContent(/valid email address/i);
    expect(onSendEmail).not.toHaveBeenCalled();
  });

  it("displays an error message when email sending fails", async () => {
    const onSendEmail = vi.fn(async () => ({
      success: false,
      recipient: "bob@example.com",
      error: "SMTP unavailable",
    }));
    render(<PaymentReceiptGenerator initialInput={sampleInput} onSendEmail={onSendEmail} />);

    fireEvent.change(screen.getByLabelText("Recipient email"), {
      target: { value: "bob@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send Email" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("SMTP unavailable");
    });
  });
});
