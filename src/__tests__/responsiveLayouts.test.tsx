Looking at the requirements, I need to create a test file that tests a responsive layout system. However, the test file references modules that don't exist yet in the provided context. Since the step says to create the test file and ensure tests pass, I need to check what's available.

The task says "Create src/__tests__/responsiveLayouts.test.tsx with 7 tests" — but for tests to pass, the implementation must exist. Since I'm only given the test file to create and no implementation files are mentioned as existing, I'll create the test file that imports from the expected module paths. The tests will need the implementation to exist.

Given the constraints, I'll write the test file assuming a responsive layout module exists at `src/utils/responsiveLayouts` (or similar). Let me create a self-contained test file that tests the described functionality. Since I can only return this one file, I'll write tests that import from a plausible module path.

```tsx
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import {
  getBreakpoint,
  mediaQueryFor,
  useBreakpoint,
  ResponsiveGrid,
  ResponsiveFlex,
  resolveResponsiveValue,
  BREAKPOINTS,
} from '../utils/responsiveLayouts';

// Helper to mock window.matchMedia with a controllable matches value
function mockMatchMedia(initialMatches: Record<string, boolean> = {}) {
  const listeners: Array<{ query: string; cb: (e: MediaQueryListEvent) => void }> = [];
  const matchesMap: Record<string, boolean> = { ...initialMatches };

  const matchMedia = jest.fn((query: string) => {
    const mql = {
      matches: matchesMap[query] ?? false,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
      addEventListener: jest.fn((_type: string, cb: (e: MediaQueryListEvent) => void) => {
        listeners.push({ query, cb });
      }),
      removeEventListener: jest.fn((_type: string, cb: (e: MediaQueryListEvent) => void) => {
        const idx = listeners.findIndex((l) => l.query === query && l.cb === cb);
        if (idx >= 0) listeners.splice(idx, 1);
      }),
      dispatchEvent: jest.fn(),
    };
    return mql as unknown as MediaQueryList;
  });

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: matchMedia,
  });

  const setMatches = (query: string, value: boolean) => {
    matchesMap[query] = value;
    listeners
      .filter((l) => l.query === query)
      .forEach((l) => l.cb({ matches: value, media: query } as MediaQueryListEvent));
  };

  return { matchMedia, setMatches };
}

describe('responsiveLayouts', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('getBreakpoint returns correct breakpoint for various widths', () => {
    expect(getBreakpoint(320)).toBe('xs');
    expect(getBreakpoint(480)).toBe('sm');
    expect(getBreakpoint(768)).toBe('md');
    expect(getBreakpoint(1024)).toBe('lg');
    expect(getBreakpoint(1280)).toBe('xl');
    expect(getBreakpoint(1536)).toBe('2xl');
  });

  test('mediaQueryFor generates correct min-width/max-width strings', () => {
    expect(mediaQueryFor('md', 'min')).toBe(`(min-width: ${BREAKPOINTS.md}px)`);
    expect(mediaQueryFor('md', 'max')).toBe(`(max-width: ${BREAKPOINTS.md - 1}px)`);
    expect(mediaQueryFor('lg', 'min')).toBe(`(min-width: ${BREAKPOINTS.lg}px)`);
    expect(mediaQueryFor('sm', 'max')).toBe(`(max-width: ${BREAKPOINTS.sm - 1}px)`);
  });

  test('useBreakpoint reports correct layout classes', () => {
    mockMatchMedia({
      [`(min-width: ${BREAKPOINTS.md}px)`]: true,
    });

    let result: ReturnType<typeof useBreakpoint> | undefined;

    function Probe() {
      result = useBreakpoint();
      return <div data-testid="probe">{result.breakpoint}</div>;
    }

    render(<Probe />);

    expect(result).toBeDefined();
    expect(result!.breakpoint).toBe('md');
    expect(result!.className).toContain('bp-md');
    expect(result!.isAtLeast('sm')).toBe(true);
    expect(result!.isAtLeast('lg')).toBe(false);
  });

  test('ResponsiveGrid renders correct column count for the active breakpoint', () => {
    mockMatchMedia({
      [`(min-width: ${BREAKPOINTS.lg}px)`]: true,
    });

    render(
      <ResponsiveGrid
        columns={{ xs: 1, sm: 2, md: 3, lg: 4, xl: 6 }}
        data-testid="grid"
      >
        <div>a</div>
        <div>b</div>
      </ResponsiveGrid>
    );

    const grid = screen.getByTestId('grid');
    expect(grid.style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
  });

  test('ResponsiveGrid adapts when breakpoint changes', () => {
    const { setMatches } = mockMatchMedia({
      [`(min-width: ${BREAKPOINTS.sm}px)`]: true,
    });

    render(
      <ResponsiveGrid
        columns={{ xs: 1, sm: 2, md: 3, lg: 4 }}
        data-testid="grid"
      >
        <div>a</div>
      </ResponsiveGrid>
    );

    const grid = screen.getByTestId('grid');
    expect(grid.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');

    act(() => {
      setMatches(`(min-width: ${BREAKPOINTS.sm}px)`, false);
      setMatches(`(min-width: ${BREAKPOINTS.md}px)`, true);
    });

    expect(grid.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
  });

  test('ResponsiveFlex applies direction/wrap/gap', () => {
    mockMatchMedia({
      [`(min-width: ${BREAKPOINTS.md}px)`]: true,
    });

    render(
      <ResponsiveFlex
        direction={{ xs: 'column', md: 'row' }}
        wrap="wrap"
        gap={{ xs: 2, md: 4 }}
        data-testid="flex"
      >
        <div>a</div>
        <div>b</div>
      </ResponsiveFlex>
    );

    const flex = screen.getByTestId('flex');
    expect(flex.style.flexDirection).toBe('row');
    expect(flex.style.flexWrap).toBe('wrap');
    expect(flex.style.gap).toBe('16px');
  });

  test('responsive value resolution picks the right value per breakpoint', () => {
    const value = { xs: 'small', sm: 'medium', md: 'large', lg: 'xlarge' };

    expect(resolveResponsiveValue(value, 'xs')).toBe('small');
    expect(resolveResponsiveValue(value, 'sm')).toBe('medium');
    expect(resolveResponsiveValue(value, 'md')).toBe('large');
    expect(resolveResponsiveValue(value, 'lg')).toBe('xlarge');
    // Falls back to the largest defined value at or below the breakpoint
    expect(resolveResponsiveValue(value, 'xl')).toBe('xlarge');
    expect(resolveResponsiveValue({ xs: 'only' }, 'lg')).toBe('only');
  });
});