export type TaxJurisdiction = 'federal' | 'state' | 'local';

export interface TaxRate {
  jurisdiction: TaxJurisdiction;
  rate: number;
  name?: string;
}

export interface TaxableTransaction {
  id: string;
  date: string;
  amount: number;
  category?: string;
  description?: string;
  taxExempt?: boolean;
}

export interface TaxCalculationResult {
  transactionId: string;
  taxableAmount: number;
  taxAmount: number;
  totalAmount: number;
  breakdown: Array<{
    jurisdiction: TaxJurisdiction;
    rate: number;
    amount: number;
  }>;
}

export interface TaxReport {
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  totalTaxableAmount: number;
  totalTaxAmount: number;
  totalAmount: number;
  byJurisdiction: Record<TaxJurisdiction, number>;
  transactions: TaxCalculationResult[];
}

export interface TaxFiling {
  id: string;
  jurisdiction: TaxJurisdiction;
  periodStart: string;
  periodEnd: string;
  totalTaxDue: number;
  status: 'draft' | 'ready' | 'filed';
  filedAt?: string;
  report: TaxReport;
}

export interface TaxRecord {
  id: string;
  createdAt: string;
  type: 'calculation' | 'report' | 'filing';
  referenceId: string;
  data: unknown;
}

const roundCurrency = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Calculate tax for a single transaction across the provided rates.
 */
export function calculateTax(
  transaction: TaxableTransaction,
  rates: TaxRate[]
): TaxCalculationResult {
  const taxableAmount = transaction.taxExempt ? 0 : roundCurrency(transaction.amount);
  const breakdown = rates.map((rate) => ({
    jurisdiction: rate.jurisdiction,
    rate: rate.rate,
    amount: roundCurrency(taxableAmount * rate.rate),
  }));
  const taxAmount = roundCurrency(breakdown.reduce((sum, item) => sum + item.amount, 0));

  return {
    transactionId: transaction.id,
    taxableAmount,
    taxAmount,
    totalAmount: roundCurrency(taxableAmount + taxAmount),
    breakdown,
  };
}

/**
 * Generate a tax report for transactions within an inclusive date range.
 */
export function generateTaxReport(
  transactions: TaxableTransaction[],
  rates: TaxRate[],
  periodStart: string,
  periodEnd: string
): TaxReport {
  const start = new Date(periodStart).getTime();
  const end = new Date(periodEnd).getTime();

  const inRange = transactions.filter((transaction) => {
    const time = new Date(transaction.date).getTime();
    return time >= start && time <= end;
  });

  const results = inRange.map((transaction) => calculateTax(transaction, rates));
  const byJurisdiction: Record<TaxJurisdiction, number> = {
    federal: 0,
    state: 0,
    local: 0,
  };

  for (const result of results) {
    for (const item of result.breakdown) {
      byJurisdiction[item.jurisdiction] = roundCurrency(
        byJurisdiction[item.jurisdiction] + item.amount
      );
    }
  }

  const totalTaxableAmount = roundCurrency(
    results.reduce((sum, result) => sum + result.taxableAmount, 0)
  );
  const totalTaxAmount = roundCurrency(
    results.reduce((sum, result) => sum + result.taxAmount, 0)
  );

  return {
    periodStart,
    periodEnd,
    generatedAt: new Date().toISOString(),
    totalTaxableAmount,
    totalTaxAmount,
    totalAmount: roundCurrency(totalTaxableAmount + totalTaxAmount),
    byJurisdiction,
    transactions: results,
  };
}

/**
 * Prepare a filing for a given jurisdiction from a generated report.
 */
export function prepareTaxFiling(
  report: TaxReport,
  jurisdiction: TaxJurisdiction,
  id: string = `filing-${jurisdiction}-${report.periodStart}-${report.periodEnd}`
): TaxFiling {
  const totalTaxDue = roundCurrency(report.byJurisdiction[jurisdiction] ?? 0);

  return {
    id,
    jurisdiction,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    totalTaxDue,
    status: 'ready',
    report,
  };
}

/**
 * Mark a filing as filed and record the filing timestamp.
 */
export function markFilingAsFiled(filing: TaxFiling, filedAt: string = new Date().toISOString()): TaxFiling {
  return {
    ...filing,
    status: 'filed',
    filedAt,
  };
}

/**
 * Create a record-keeping entry for tax calculations, reports, or filings.
 */
export function createTaxRecord(
  type: TaxRecord['type'],
  referenceId: string,
  data: unknown,
  id: string = `record-${type}-${referenceId}`
): TaxRecord {
  return {
    id,
    createdAt: new Date().toISOString(),
    type,
    referenceId,
    data,
  };
}

/**
 * In-memory record keeper for tax-related artifacts.
 */
export class TaxRecordKeeper {
  private records: TaxRecord[] = [];

  add(record: TaxRecord): TaxRecord {
    this.records.push(record);
    return record;
  }

  list(): TaxRecord[] {
    return [...this.records];
  }

  findByType(type: TaxRecord['type']): TaxRecord[] {
    return this.records.filter((record) => record.type === type);
  }

  findByReference(referenceId: string): TaxRecord[] {
    return this.records.filter((record) => record.referenceId === referenceId);
  }
}
