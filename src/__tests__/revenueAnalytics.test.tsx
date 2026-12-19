import { describe, it, expect } from 'vitest';
import {
  recordRevenue,
  getRevenueTrend,
  forecastRevenue,
  compareRevenuePeriods,
} from '../utils/revenueAnalytics';

describe('revenue analytics', () => {
  it('records revenue accurately', () => {
    const entries = [
      recordRevenue({ amount: 100, date: '2024-01-01' }),
      recordRevenue({ amount: 250, date: '2024-01-02' }),
    ];
    expect(entries).toHaveLength(2);
    expect(entries[0].amount).toBe(100);
    expect(entries[1].amount).toBe(250);
  });

  it('rejects invalid revenue amounts', () => {
    expect(() => recordRevenue({ amount: -10, date: '2024-01-01' })).toThrow();
    expect(() => recordRevenue({ amount: NaN, date: '2024-01-01' })).toThrow();
  });

  it('computes revenue trend direction', () => {
    const trend = getRevenueTrend([
      { amount: 100, date: '2024-01-01' },
      { amount: 150, date: '2024-01-02' },
      { amount: 200, date: '2024-01-03' },
    ]);
    expect(trend.direction).toBe('up');
    expect(trend.changePercent).toBeCloseTo(100, 5);
  });

  it('reports flat trend for constant revenue', () => {
    const trend = getRevenueTrend([
      { amount: 100, date: '2024-01-01' },
      { amount: 100, date: '2024-01-02' },
    ]);
    expect(trend.direction).toBe('flat');
    expect(trend.changePercent).toBe(0);
  });

  it('forecasts future revenue from historical data', () => {
    const forecast = forecastRevenue(
      [
        { amount: 100, date: '2024-01-01' },
        { amount: 200, date: '2024-01-02' },
        { amount: 300, date: '2024-01-03' },
      ],
      2
    );
    expect(forecast).toHaveLength(2);
    expect(forecast[0].amount).toBeCloseTo(400, 5);
    expect(forecast[1].amount).toBeCloseTo(500, 5);
  });

  it('compares revenue across periods', () => {
    const comparison = compareRevenuePeriods(
      [
        { amount: 100, date: '2024-01-01' },
        { amount: 200, date: '2024-01-02' },
      ],
      [
        { amount: 150, date: '2024-02-01' },
        { amount: 250, date: '2024-02-02' },
      ]
    );
    expect(comparison.currentTotal).toBe(400);
    expect(comparison.previousTotal).toBe(300);
    expect(comparison.changePercent).toBeCloseTo(33.333, 2);
  });

  it('handles empty data gracefully', () => {
    expect(getRevenueTrend([]).direction).toBe('flat');
    expect(forecastRevenue([], 3)).toEqual([]);
    const comparison = compareRevenuePeriods([], []);
    expect(comparison.changePercent).toBe(0);
  });
});
