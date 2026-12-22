import { useEffect, useState } from 'react';

export interface SafeAreaInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const ZERO_INSETS: SafeAreaInsets = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

const PROBE_ID = '__safe_area_probe__';

const INSET_PROPERTIES: Array<{ key: keyof SafeAreaInsets; cssVar: string; env: string }> = [
  { key: 'top', cssVar: '--safe-area-inset-top', env: 'safe-area-inset-top' },
  { key: 'right', cssVar: '--safe-area-inset-right', env: 'safe-area-inset-right' },
  { key: 'bottom', cssVar: '--safe-area-inset-bottom', env: 'safe-area-inset-bottom' },
  { key: 'left', cssVar: '--safe-area-inset-left', env: 'safe-area-inset-left' },
];

function parsePx(value: string | null | undefined): number {
  if (!value) return 0;
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === 'auto') return 0;
  const num = parseFloat(trimmed);
  if (!Number.isFinite(num)) return 0;
  return num;
}

function getOrCreateProbe(doc: Document): HTMLElement {
  let probe = doc.getElementById(PROBE_ID);
  if (!probe) {
    probe = doc.createElement('div');
    probe.id = PROBE_ID;
    probe.setAttribute('aria-hidden', 'true');
    probe.style.position = 'fixed';
    probe.style.top = '0';
    probe.style.left = '0';
    probe.style.width = '0';
    probe.style.height = '0';
    probe.style.visibility = 'hidden';
    probe.style.pointerEvents = 'none';
    probe.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    probe.style.paddingRight = 'env(safe-area-inset-right, 0px)';
    probe.style.paddingBottom = 'env(safe-area-inset-bottom, 0px)';
    probe.style.paddingLeft = 'env(safe-area-inset-left, 0px)';
    (doc.body || doc.documentElement).appendChild(probe);
  }
  return probe;
}

/**
 * Detect safe area insets by reading CSS env(safe-area-inset-*) values
 * from a hidden probe element's computed style.
 * Returns zero fallbacks when unsupported or during SSR.
 */
export function detectSafeAreaInsets(): SafeAreaInsets {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ...ZERO_INSETS };
  }

  try {
    const probe = getOrCreateProbe(document);
    const computed = window.getComputedStyle(probe);

    return {
      top: parsePx(computed.paddingTop),
      right: parsePx(computed.paddingRight),
      bottom: parsePx(computed.paddingBottom),
      left: parsePx(computed.paddingLeft),
    };
  } catch {
    return { ...ZERO_INSETS };
  }
}

/**
 * Apply safe area insets as CSS custom properties on document.documentElement.
 */
export function applySafeAreaInsets(insets: SafeAreaInsets): void {
  if (typeof document === 'undefined' || !document.documentElement) return;

  const root = document.documentElement;
  for (const { key, cssVar } of INSET_PROPERTIES) {
    const value = insets[key];
    root.style.setProperty(cssVar, `${Number.isFinite(value) ? value : 0}px`);
  }
}

function insetsEqual(a: SafeAreaInsets, b: SafeAreaInsets): boolean {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left;
}

export function useSafeArea(): SafeAreaInsets {
  const [insets, setInsets] = useState<SafeAreaInsets>(() => detectSafeAreaInsets());

  useEffect(() => {
    const update = () => {
      const next = detectSafeAreaInsets();
      applySafeAreaInsets(next);
      setInsets((prev) => (insetsEqual(prev, next) ? prev : next));
    };

    update();

    if (typeof window === 'undefined') return;

    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return insets;
}

export default useSafeArea;