export type InvoiceStatus = 'draft' | 'pending' | 'paid' | 'overdue' | 'cancelled';

export interface Invoice {
  id: string;
  number: string;
  recipient: string;
  recipientEmail?: string;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  description?: string;
}

export type InvoiceSortField =
  | 'number'
  | 'recipient'
  | 'amount'
  | 'status'
  | 'issueDate'
  | 'dueDate';

export type SortDirection = 'asc' | 'desc';

export interface InvoiceSort {
  field: InvoiceSortField;
  direction: SortDirection;
}

export interface InvoiceFilters {
  search?: string;
  status?: InvoiceStatus | 'all';
  dateFrom?: string;
  dateTo?: string;
}

export interface InvoicePagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface InvoiceListResult {
  items: Invoice[];
  pagination: InvoicePagination;
}
