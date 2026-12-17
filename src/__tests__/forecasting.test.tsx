import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Forecasting } from '../components/Forecasting';
import { forecast, computeConfidence } from '../lib/forecasting';

describe('Forecasting', () => {
  const history = [10, 12, 14, 16, 18];

  it('produces forecast points for requested periods', () => {
    const result = forecast(history, 3);
    expect(result.model.points).toHaveLength(3);
    expect(result.model.points[0].period).toBe(1);
  });

  it('computes confidence between 0.5 and 0.99', () => {
    const confidence = computeConfidence(history);
    expect(confidence).toBeGreaterThanOrEqual(0.5);
    expect(confidence).toBeLessThanOrEqual(0.99);
  });

  it('provides best, base, and worst scenarios', () => {
    const result = forecast(history, 3);
    const names = result.scenarios.map((s) => s.scenario);
    expect(names).toEqual(['best', 'base', 'worst']);
  });

  it('orders scenario totals best > base > worst', () => {
    const result = forecast(history, 3);
    const best = result.scenarios.find((s) => s.scenario === 'best')!;
    const base = result.scenarios.find((s) => s.scenario === 'base')!;
    const worst = result.scenarios.find((s) => s.scenario === 'worst')!;
    expect(best.total).toBeGreaterThan(base.total);
    expect(base.total).toBeGreaterThan(worst.total);
  });

  it('renders confidence level', () => {
    render(<Forecasting history={history} periods={3} />);
    expect(screen.getByText(/Confidence:/)).toBeInTheDocument();
  });

  it('renders projection table rows', () => {
    render(<Forecasting history={history} periods={3} />);
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('switches scenario when tab clicked', () => {
    render(<Forecasting history={history} periods={3} />);
    fireEvent.click(screen.getByText('Best Case'));
    expect(screen.getByText(/Total:/)).toBeInTheDocument();
  });
});
