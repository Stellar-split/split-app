import React, { useMemo, useState } from 'react';

export interface TaxTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  category: string;
  taxRate: number;
  taxPaid: number;
  deductible: boolean;
}

export interface TaxReport {
  period: string;
  totalIncome: number;
  totalExpenses: number;
  taxableIncome: number;
  estimatedTax: number;
  taxPaid: number;
  balanceDue: number;
  transactions: TaxTransaction[];
}

export interface FilingRecord {
  id: string;
  period: string;
  filedDate: string;
  status: 'draft' | 'ready' | 'filed';
  amount: number;
}

export function calculateTax(taxableIncome: number, rate: number): number {
  if (taxableIncome <= 0) return 0;
  return Math.round(taxableIncome * rate * 100) / 100;
}

export function generateTaxReport(
  period: string,
  transactions: TaxTransaction[],
  rate: number
): TaxReport {
  const totalIncome = transactions
    .filter((t) => t.amount > 0)
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = transactions
    .filter((t) => t.amount < 0 && t.deductible)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const taxableIncome = Math.max(0, totalIncome - totalExpenses);
  const estimatedTax = calculateTax(taxableIncome, rate);
  const taxPaid = transactions.reduce((sum, t) => sum + t.taxPaid, 0);
  const balanceDue = Math.round((estimatedTax - taxPaid) * 100) / 100;

  return {
    period,
    totalIncome,
    totalExpenses,
    taxableIncome,
    estimatedTax,
    taxPaid,
    balanceDue,
    transactions,
  };
}

export function createFilingRecord(report: TaxReport): FilingRecord {
  return {
    id: `filing-${report.period}`,
    period: report.period,
    filedDate: new Date().toISOString(),
    status: report.balanceDue <= 0 ? 'ready' : 'draft',
    amount: report.estimatedTax,
  };
}

export function keepTaxRecord(record: FilingRecord): FilingRecord {
  return { ...record, status: 'filed' };
}

const DEFAULT_TRANSACTIONS: TaxTransaction[] = [
  {
    id: '1',
    date: '2024-01-15',
    description: 'Client payment',
    amount: 5000,
    category: 'Income',
    taxRate: 0.2,
    taxPaid: 1000,
    deductible: false,
  },
  {
    id: '2',
    date: '2024-02-10',
    description: 'Office supplies',
    amount: -500,
    category: 'Expense',
    taxRate: 0.2,
    taxPaid: 0,
    deductible: true,
  },
];

const TaxReporting: React.FC = () => {
  const [transactions] = useState<TaxTransaction[]>(DEFAULT_TRANSACTIONS);
  const [taxRate, setTaxRate] = useState(0.2);
  const [period, setPeriod] = useState('2024-Q1');
  const [filings, setFilings] = useState<FilingRecord[]>([]);

  const report = useMemo(
    () => generateTaxReport(period, transactions, taxRate),
    [period, transactions, taxRate]
  );

  const handlePrepareFiling = () => {
    const record = createFilingRecord(report);
    setFilings((prev) => [...prev.filter((f) => f.period !== record.period), record]);
  };

  const handleFile = (id: string) => {
    setFilings((prev) =>
      prev.map((f) => (f.id === id ? keepTaxRecord(f) : f))
    );
  };

  return (
    <div className="tax-reporting">
      <h2>Tax Reporting</h2>

      <div className="tax-controls">
        <label>
          Period
          <input
            type="text"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
          />
        </label>
        <label>
          Tax Rate
          <input
            type="number"
            step="0.01"
            min="0"
            max="1"
            value={taxRate}
            onChange={(e) => setTaxRate(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="tax-summary">
        <h3>Tax Report — {report.period}</h3>
        <p>Total Income: ${report.totalIncome.toFixed(2)}</p>
        <p>Deductible Expenses: ${report.totalExpenses.toFixed(2)}</p>
        <p>Taxable Income: ${report.taxableIncome.toFixed(2)}</p>
        <p>Estimated Tax: ${report.estimatedTax.toFixed(2)}</p>
        <p>Tax Paid: ${report.taxPaid.toFixed(2)}</p>
        <p>Balance Due: ${report.balanceDue.toFixed(2)}</p>
      </div>

      <div className="tax-transactions">
        <h3>Transactions</h3>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Tax Paid</th>
            </tr>
          </thead>
          <tbody>
            {report.transactions.map((t) => (
              <tr key={t.id}>
                <td>{t.date}</td>
                <td>{t.description}</td>
                <td>{t.category}</td>
                <td>${t.amount.toFixed(2)}</td>
                <td>${t.taxPaid.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="tax-filing">
        <h3>Filing</h3>
        <button onClick={handlePrepareFiling}>Prepare Filing</button>
        {filings.length > 0 && (
          <ul>
            {filings.map((f) => (
              <li key={f.id}>
                {f.period} — {f.status} — ${f.amount.toFixed(2)}
                {f.status !== 'filed' && (
                  <button onClick={() => handleFile(f.id)}>Mark Filed</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default TaxReporting;
