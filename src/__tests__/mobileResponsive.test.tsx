import React from "react";
import { render, screen, fireEvent, act, renderHook } from "@testing-library/react";
import ResponsiveLayout from "../components/ResponsiveLayout";
import { BREAKPOINTS, getBreakpoint, useBreakpoint, useMediaQuery, useSwipe } from "../hooks/useResponsive";

/** A controllable matchMedia for a given viewport width, counting listeners. */
function mockViewport(initialWidth: number) {
  let width = initialWidth;
  const lists = new Map<string, { listeners: Set<(e: { matches: boolean }) => void>; min: number }>();
  const matchesFor = (min: number) => width >= min;
  window.matchMedia = jest.fn((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0);
    if (!lists.has(query)) lists.set(query, { listeners: new Set(), min });
    const entry = lists.get(query)!;
    return {
      media: query,
      get matches() {
        return matchesFor(min);
      },
      addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => entry.listeners.add(fn),
      removeEventListener: (_: string, fn: (e: { matches: boolean }) => void) => entry.listeners.delete(fn),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
  return {
    resize(next: number) {
      width = next;
      act(() => {
        for (const { listeners, min } of lists.values()) for (const fn of listeners) fn({ matches: matchesFor(min) });
      });
    },
    listenerCount: () => [...lists.values()].reduce((n, l) => n + l.listeners.size, 0),
  };
}

const NAV = [
  { href: "/", label: "Home" },
  { href: "/invoices", label: "Invoices" },
  { href: "/payments", label: "Payments" },
  { href: "/settings", label: "Settings" },
  { href: "/help", label: "Help" },
];

const touch = (x: number, y: number) => ({ clientX: x, clientY: y });

describe("Mobile responsive design", () => {
  it("maps widths to the Tailwind breakpoints at their exact boundaries", () => {
    expect(getBreakpoint(320)).toBe("xs");
    expect(getBreakpoint(BREAKPOINTS.sm - 1)).toBe("xs");
    expect(getBreakpoint(BREAKPOINTS.sm)).toBe("sm");
    expect(getBreakpoint(BREAKPOINTS.md)).toBe("md");
    expect(getBreakpoint(BREAKPOINTS.lg - 1)).toBe("md");
    expect(getBreakpoint(BREAKPOINTS.lg)).toBe("lg");
    expect(getBreakpoint(BREAKPOINTS["2xl"] + 500)).toBe("2xl");
  });

  it("classifies the viewport as mobile, tablet or desktop and follows resizes", () => {
    const viewport = mockViewport(375);
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toEqual({ breakpoint: "xs", isMobile: true, isTablet: false, isDesktop: false });

    viewport.resize(800);
    expect(result.current).toEqual({ breakpoint: "md", isMobile: false, isTablet: true, isDesktop: false });

    viewport.resize(1300);
    expect(result.current).toEqual({ breakpoint: "xl", isMobile: false, isTablet: false, isDesktop: true });
  });

  it("listens for media query changes instead of resize events, and cleans up", () => {
    const viewport = mockViewport(375);
    const addResize = jest.spyOn(window, "addEventListener");
    const { result, unmount } = renderHook(() => useMediaQuery("(min-width: 768px)"));

    expect(result.current).toBe(false);
    expect(viewport.listenerCount()).toBe(1);
    expect(addResize.mock.calls.some(([type]) => type === "resize")).toBe(false);
    viewport.resize(900);
    expect(result.current).toBe(true);

    unmount();
    expect(viewport.listenerCount()).toBe(0);
    addResize.mockRestore();
  });

  it("renders a sidebar on desktop", () => {
    mockViewport(1280);
    const { container } = render(<ResponsiveLayout nav={NAV} title="Dashboard"><p>content</p></ResponsiveLayout>);
    expect(container.firstChild).toHaveAttribute("data-layout", "desktop");
    expect(screen.queryByRole("button", { name: "Open menu" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });

  it("renders a bottom navigation with touch-sized targets on mobile, and switches on resize", () => {
    const viewport = mockViewport(375);
    const { container } = render(<ResponsiveLayout nav={NAV} title="Dashboard"><p>content</p></ResponsiveLayout>);

    expect(container.firstChild).toHaveAttribute("data-layout", "mobile");
    const bottomLinks = screen.getByRole("navigation", { name: "Main" }).querySelectorAll("a");
    expect(bottomLinks).toHaveLength(4); // the bottom bar holds the first four
    for (const link of Array.from(bottomLinks)) expect(link.className).toMatch(/min-h-\[44px\]/);
    expect(screen.getByRole("button", { name: "Open menu" }).className).toMatch(/min-w-\[44px\]/);

    viewport.resize(1100);
    expect(container.firstChild).toHaveAttribute("data-layout", "desktop");
  });

  it("opens the menu drawer with a right swipe and closes it with a left swipe", () => {
    mockViewport(375);
    const { container } = render(<ResponsiveLayout nav={NAV} title="Dashboard"><p>content</p></ResponsiveLayout>);
    const shell = container.firstChild as HTMLElement;

    fireEvent.touchStart(shell, { touches: [touch(10, 300)] });
    fireEvent.touchEnd(shell, { changedTouches: [touch(150, 310)] });
    expect(screen.getByRole("navigation", { name: "Menu" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveAttribute("aria-expanded", "true");

    fireEvent.touchStart(shell, { touches: [touch(200, 300)] });
    fireEvent.touchEnd(shell, { changedTouches: [touch(40, 295)] });
    expect(screen.queryByRole("navigation", { name: "Menu" })).not.toBeInTheDocument();
  });

  it("opens and closes the drawer from its buttons for users who do not swipe", () => {
    mockViewport(375);
    render(<ResponsiveLayout nav={NAV} title="Dashboard"><p>content</p></ResponsiveLayout>);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("navigation", { name: "Menu" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(screen.queryByRole("navigation", { name: "Menu" })).not.toBeInTheDocument();
  });

  it("ignores short and slow gestures, and reports a swipe along its dominant axis", () => {
    let t = 0;
    const onSwipe = jest.fn();
    const { result } = renderHook(() => useSwipe({ onSwipe, threshold: 50, maxDurationMs: 600, now: () => t }));
    const gesture = (from: [number, number], to: [number, number], ms: number) => {
      t = 0;
      act(() => result.current.onTouchStart({ touches: [touch(...from)] } as never));
      t = ms;
      act(() => result.current.onTouchEnd({ changedTouches: [touch(...to)] } as never));
    };

    gesture([0, 0], [30, 0], 100); // too short
    gesture([0, 0], [200, 0], 900); // too slow
    expect(onSwipe).not.toHaveBeenCalled();

    gesture([0, 0], [20, 120], 200); // mostly vertical: reported as down, not right
    gesture([0, 200], [5, 100], 200);
    expect(onSwipe.mock.calls.map(([d]) => d)).toEqual(["down", "up"]);
  });
});
