import React from 'react';
import { screen } from '@testing-library/react';
import { renderWithProviders, createMockFetch, makeInvoice, makeInvoiceItem, invoiceFixtures } from '@/test-utils';

const coverage = require('@/test-utils/coverage.config.js');

describe('unit testing utilities', () => {
  it('renders with providers', () => {
    renderWithProviders(<p>hello</p>);
    expect(screen.getByText('hello')).toBeInTheDocument();
  });
  it('applies wrappers', () => {
    const W = ({ children }: { children: React.ReactNode }) => <div data-testid="w">{children}</div>;
    renderWithProviders(<p>x</p>, [W]);
    expect(screen.getByTestId('w')).toBeInTheDocument();
  });
  it('mock fetch returns queued responses', async () => {
    const f = createMockFetch({ body: { a: 1 } }, { status: 500 });
    const r1 = await f();
    expect(await r1.json()).toEqual({ a: 1 });
    expect((await f()).ok).toBe(false);
  });
  it('mock fetch repeats the last response', async () => {
    const f = createMockFetch({ status: 204 });
    await f();
    expect((await f()).status).toBe(204);
  });
  it('invoice factory has defaults', () => {
    expect(makeInvoice().invoiceNumber).toBe('INV-0001');
  });
  it('invoice factory computes subtotal and honors overrides', () => {
    const inv = makeInvoice({ items: [makeInvoiceItem({ amount: 30 }), makeInvoiceItem({ id: 'i2', amount: 20 })] });
    expect(inv.subtotal).toBe(50);
    expect(makeInvoice({ customerName: 'Z' }).customerName).toBe('Z');
  });
  it('fixtures are loaded', () => {
    expect(invoiceFixtures).toHaveLength(2);
  });
  it('coverage config is defined', () => {
    expect(coverage.collectCoverageFrom.length).toBeGreaterThan(0);
  });
});
