/**
 * Unit-testing utilities: render helper, mocked fetch, fixtures re-export.
 * Coverage: see ./coverage.config.js (use `jest --coverage --config`-style
 * options or copy its collectCoverageFrom; package.json is intentionally untouched).
 */
import React from 'react';
import { render, type RenderResult } from '@testing-library/react';

export { makeInvoice, makeInvoiceItem, invoiceFixtures } from '@/__fixtures__/invoiceFixtures';

/** Render a component inside optional wrapper providers. */
export function renderWithProviders(
  ui: React.ReactElement,
  wrappers: Array<React.ComponentType<{ children: React.ReactNode }>> = [],
): RenderResult {
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    wrappers.reduceRight((acc, W) => <W>{acc}</W>, <>{children}</>);
  return render(ui, { wrapper: Wrapper });
}

export interface MockResponseSpec {
  status?: number;
  body?: unknown;
}

/** Create a jest mock fetch returning queued responses (last one repeats). */
export function createMockFetch(...specs: MockResponseSpec[]) {
  const queue = specs.length ? specs : [{}];
  let i = 0;
  return jest.fn(async () => {
    const s = queue[Math.min(i++, queue.length - 1)];
    const status = s.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => s.body ?? {},
      text: async () => JSON.stringify(s.body ?? {}),
    } as unknown as Response;
  });
}
