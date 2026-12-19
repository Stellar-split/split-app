import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import InvoicePreview from '../components/InvoicePreview';
import { Invoice } from '../types/invoice';

const mockInvoice: Invoice = {
  id: 'inv-123',
  number: 'INV-001',
  date: '2024-01-15',
  dueDate: '2024-02-15',
  from: {
    name: 'Acme Corp',
    email: 'billing@acme.com',
    address: '123 Main St',
  },
  to: {
    name: 'Client LLC',
    email: 'client@example.com',
    address: '456 Oak Ave',
  },
  items: [
    { id: '1', description: 'Consulting', quantity: 2, rate: 100, amount: 200 },
  ],
  subtotal: 200,
  tax: 20,
  total: 220,
  currency: 'USD',
  notes: 'Thank you for your business.',
};

describe('InvoicePreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders the invoice preview with invoice details', () => {
    render(<InvoicePreview invoice={mockInvoice} />);

    expect(screen.getByText('INV-001')).toBeInTheDocument();
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    expect(screen.getByText('Client LLC')).toBeInTheDocument();
    expect(screen.getByText('Consulting')).toBeInTheDocument();
    expect(screen.getByText('220')).toBeInTheDocument();
  });

  it('displays line items with quantities and amounts', () => {
    render(<InvoicePreview invoice={mockInvoice} />);

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('100')).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
  });

  it('generates a PDF when the generate button is clicked', async () => {
    const onGeneratePdf = jest.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
    render(<InvoicePreview invoice={mockInvoice} onGeneratePdf={onGeneratePdf} />);

    fireEvent.click(screen.getByRole('button', { name: /generate pdf/i }));

    await waitFor(() => {
      expect(onGeneratePdf).toHaveBeenCalledWith(mockInvoice);
    });
  });

  it('supports downloading the generated PDF', async () => {
    const onDownloadPdf = jest.fn().mockResolvedValue(undefined);
    render(<InvoicePreview invoice={mockInvoice} onDownloadPdf={onDownloadPdf} />);

    fireEvent.click(screen.getByRole('button', { name: /download/i }));

    await waitFor(() => {
      expect(onDownloadPdf).toHaveBeenCalledWith(mockInvoice);
    });
  });

  it('provides print options for the invoice preview', () => {
    const onPrint = jest.fn();
    render(<InvoicePreview invoice={mockInvoice} onPrint={onPrint} />);

    fireEvent.click(screen.getByRole('button', { name: /print/i }));

    expect(onPrint).toHaveBeenCalledWith(mockInvoice);
  });

  it('shows a loading state while generating the PDF', async () => {
    let resolvePdf: (value: Blob) => void;
    const onGeneratePdf = jest.fn(
      () => new Promise<Blob>((resolve) => { resolvePdf = resolve; })
    );
    render(<InvoicePreview invoice={mockInvoice} onGeneratePdf={onGeneratePdf} />);

    fireEvent.click(screen.getByRole('button', { name: /generate pdf/i }));

    expect(screen.getByText(/generating/i)).toBeInTheDocument();

    resolvePdf!(new Blob(['pdf'], { type: 'application/pdf' }));

    await waitFor(() => {
      expect(screen.queryByText(/generating/i)).not.toBeInTheDocument();
    });
  });

  it('renders an empty state when no invoice is provided', () => {
    render(<InvoicePreview invoice={null} />);

    expect(screen.getByText(/no invoice/i)).toBeInTheDocument();
  });
});
