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
