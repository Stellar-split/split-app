import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Tax reporting module under test. The implementation is expected to expose
// calculation, report generation, filing support, and record keeping.
import {
  calculateTax,
  generateTaxReport,
  prepareTaxFiling,
  TaxRecordKeeper,
} from '../lib/taxReporting';

import TaxReporting from '../components/TaxReporting';

describe('Tax reporting', () => {
  describe('tax calculation', () => {
    it('calculates tax for a single income amount', () => {
      const result = calculateTax({ income: 100000, rate: 0.2 });
      expect(result.tax).toBeCloseTo(20000, 2);
      expect(result.net).toBeCloseTo(80000, 2);
    });

    it('applies progressive brackets correctly', () => {
      const result = calculateTax({
        income: 100000,
        brackets: [
          { upTo: 20000, rate: 0.1 },
          { upTo: 50000, rate: 0.2 },
          { upTo: Infinity, rate: 0.3 },
        ],
      });
      // 20k * 10% + 30k * 20% + 50k * 30% = 2k + 6k + 15k = 23k
      expect(result.tax).toBeCloseTo(23000, 2);
      expect(result.net).toBeCloseTo(77000, 2);
    });

    it('handles zero income without error', () => {
      const result = calculateTax({ income: 0, rate: 0.2 });
      expect(result.tax).toBe(0);
      expect(result.net).toBe(0);
    });
  });

  describe('report generation', () => {
    it('generates a complete tax report', () => {
      const report = generateTaxReport({
        period: '2024-Q1',
        income: 50000,
        deductions: 5000,
        rate: 0.2,
      });
      expect(report.period).toBe('2024-Q1');
      expect(report.taxableIncome).toBeCloseTo(45000, 2);
      expect(report.tax).toBeCloseTo(9000, 2);
      expect(report.generatedAt).toBeInstanceOf(Date);
    });
  });

  describe('filing support', () => {
    it('prepares a filing payload from a report', () => {
      const report = generateTaxReport({
        period: '2024-Q1',
        income: 50000,
        deductions: 5000,
        rate: 0.2,
      });
      const filing = prepareTaxFiling(report);
      expect(filing.period).toBe('2024-Q1');
      expect(filing.amountDue).toBeCloseTo(9000, 2);
      expect(filing.status).toBe('ready');
    });
  });

  describe('record keeping', () => {
    it('stores and retrieves tax records', () => {
      const keeper = new TaxRecordKeeper();
      const report = generateTaxReport({
        period: '2024-Q1',
        income: 50000,
        deductions: 5000,
        rate: 0.2,
      });
      keeper.add(report);
      expect(keeper.list()).toHaveLength(1);
      expect(keeper.get('2024-Q1')).toEqual(report);
    });
  });

  describe('TaxReporting component', () => {
    it('renders and calculates tax from user input', async () => {
      render(<TaxReporting />);
      const incomeInput = screen.getByLabelText(/income/i);
      fireEvent.change(incomeInput, { target: { value: '100000' } });
      const rateInput = screen.getByLabelText(/rate/i);
      fireEvent.change(rateInput, { target: { value: '0.2' } });
      fireEvent.click(screen.getByRole('button', { name: /calculate/i }));
      await waitFor(() => {
        expect(screen.getByText(/20,000/)).toBeInTheDocument();
      });
    });
  });
});
