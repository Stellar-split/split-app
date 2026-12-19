export interface PaymentFee {
  /** Human-readable label for the fee, e.g. "Processing fee" */
  label: string;
  /** Fee amount in the smallest currency unit (e.g. cents) */
  amount: number;
}

export interface PaymentPreview {
  /** Amount being paid, in the smallest currency unit (e.g. cents) */
  amount: number;
  /** ISO 4217 currency code, e.g. "USD" */
  currency: string;
  /** Applicable fees applied to this payment */
  fees: PaymentFee[];
  /** Total amount including fees, in the smallest currency unit */
  total: number;
  /** Optional recipient/merchant display name */
  recipient?: string;
  /** Optional payment method summary, e.g. "Visa •••• 4242" */
  method?: string;
}

export type PaymentConfirmationStatus =
  | "idle"
  | "confirming"
  | "confirmed"
  | "failed";

export interface PaymentConfirmationState {
  status: PaymentConfirmationStatus;
  preview: PaymentPreview | null;
  error?: string;
}

export type PaymentMethodType =
  | "card"
  | "bank"
  | "wallet"
  | "cash";

export interface PaymentMethod {
  /** Unique identifier for the payment method */
  id: string;
  /** Category of the payment method */
  type: PaymentMethodType;
  /** Human-readable label, e.g. "Visa •••• 4242" */
  label: string;
  /** Optional summary/details, e.g. last four digits or account ending */
  details?: string;
  /** Whether this method can currently be used */
  available: boolean;
  /** Whether this method is the default selection */
  isDefault?: boolean;
}

export interface PaymentMethodSelectionState {
  /** All available payment methods */
  methods: PaymentMethod[];
  /** Currently selected method id, if any */
  selectedId: string | null;
  /** Validation error message, if selection is invalid */
  error?: string;
}
