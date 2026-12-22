export interface CssPerformanceSummary {
  originalBytes: number;
  optimizedBytes: number;
  reductionBytes: number;
  reductionPercentage: number;
}

/**
 * Minify CSS by stripping comments, collapsing whitespace, and removing
 * unnecessary spaces around selectors and declarations.
 */
export function minifyCss(css: string): string {
  if (!css) return '';

  let result = css;

  // Remove CSS comments (/* ... */)
  result = result.replace(/\/\*[\s\S]*?\*\//g, '');

  // Collapse whitespace sequences to a single space
  result = result.replace(/\s+/g, ' ');

  // Remove spaces around structural characters
  result = result.replace(/\s*([{}:;,>+~])\s*/g, '$1');

  // Remove trailing semicolon before closing brace
  result = result.replace(/;}/g, '}');

  // Trim leading/trailing whitespace
  result = result.trim();

  return result;
}

/**
 * Parse CSS into top-level blocks, preserving at-rule wrappers such as
 * @media and @keyframes. Returns an array of raw block strings.
 */
function splitTopLevelBlocks(css: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  let inComment = false;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        blocks.push(css.slice(start, i + 1).trim());
        start = i + 1;
      }
    }
  }

  const remainder = css.slice(start).trim();
  if (remainder) {
    blocks.push(remainder);
  }

  return blocks.filter(Boolean);
}

/**
 * Extract class names referenced in a selector string.
 */
function extractClassNames(selector: string): string[] {
  const classes: string[] = [];
  const regex = /\.(-?[_a-zA-Z]+[_a-zA-Z0-9-]*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(selector)) !== null) {
    classes.push(match[1]);
  }
  return classes;
}

/**
 * Determine whether a selector should be kept given the set of used classes.
 * Selectors without any class references (e.g. element selectors) are kept.
 */
function selectorIsUsed(selector: string, usedClasses: Set<string>): boolean {
  const classes = extractClassNames(selector);
  if (classes.length === 0) return true;
  return classes.some((cls) => usedClasses.has(cls));
}

/**
 * Filter the rules inside a block body (the content between braces).
 */
function filterRuleBody(body: string, usedClasses: Set<string>): string {
  const innerBlocks = splitTopLevelBlocks(body);
  const kept: string[] = [];

  for (const block of innerBlocks) {
    const braceIndex = block.indexOf('{');
    if (braceIndex === -1) {
      // Declaration or stray content; keep as-is
      kept.push(block);
      continue;
    }

    const selectorPart = block.slice(0, braceIndex).trim();
    const bodyPart = block.slice(braceIndex + 1, block.lastIndexOf('}'));

    // Nested at-rule (e.g. @media inside @media) or nested rule
    if (selectorPart.startsWith('@')) {
      const filteredInner = filterRuleBody(bodyPart, usedClasses);
      if (filteredInner.trim()) {
        kept.push(`${selectorPart}{${filteredInner}}`);
      }
      continue;
    }

    const selectors = selectorPart.split(',').map((s) => s.trim()).filter(Boolean);
    const keptSelectors = selectors.filter((s) => selectorIsUsed(s, usedClasses));

    if (keptSelectors.length > 0) {
      kept.push(`${keptSelectors.join(',')}{${bodyPart}}`);
    }
  }

  return kept.join('');
}

/**
 * Remove CSS rules whose class selectors are not present in the used set.
 * Preserves @media / @keyframes wrappers (filtering their inner rules).
 */
export function removeUnusedCss(css: string, usedClasses: string[] | Set<string>): string {
  if (!css) return '';

  const usedSet = usedClasses instanceof Set ? usedClasses : new Set(usedClasses);
  const blocks = splitTopLevelBlocks(css);
  const kept: string[] = [];

  for (const block of blocks) {
    const braceIndex = block.indexOf('{');
    if (braceIndex === -1) {
      kept.push(block);
      continue;
    }

    const selectorPart = block.slice(0, braceIndex).trim();
    const bodyPart = block.slice(braceIndex + 1, block.lastIndexOf('}'));

    if (selectorPart.startsWith('@')) {
      // At-rule wrapper: @media, @keyframes, @supports, etc.
      if (selectorPart.startsWith('@keyframes') || selectorPart.startsWith('@-webkit-keyframes')) {
        // Keyframes contain percentage selectors; keep whole block
        kept.push(block);
        continue;
      }

      const filteredInner = filterRuleBody(bodyPart, usedSet);
      if (filteredInner.trim()) {
        kept.push(`${selectorPart}{${filteredInner}}`);
      }
      continue;
    }

    const selectors = selectorPart.split(',').map((s) => s.trim()).filter(Boolean);
    const keptSelectors = selectors.filter((s) => selectorIsUsed(s, usedSet));

    if (keptSelectors.length > 0) {
      kept.push(`${keptSelectors.join(',')}{${bodyPart}}`);
    }
  }

  return kept.join('');
}

/**
 * Extract only the CSS rules matching the provided critical (above-the-fold)
 * selectors.
 */
export function extractCriticalCss(css: string, criticalSelectors: string[] | Set<string>): string {
  if (!css) return '';

  const criticalSet = criticalSelectors instanceof Set ? criticalSelectors : new Set(criticalSelectors);
  const blocks = splitTopLevelBlocks(css);
  const kept: string[] = [];

  for (const block of blocks) {
    const braceIndex = block.indexOf('{');
    if (braceIndex === -1) {
      kept.push(block);
      continue;
    }

    const selectorPart = block.slice(0, braceIndex).trim();
    const bodyPart = block.slice(braceIndex + 1, block.lastIndexOf('}'));

    if (selectorPart.startsWith('@')) {
      if (selectorPart.startsWith('@keyframes') || selectorPart.startsWith('@-webkit-keyframes')) {
        // Keep keyframes only if referenced; include whole block for safety
        kept.push(block);
        continue;
      }

      const filteredInner = filterCriticalBody(bodyPart, criticalSet);
      if (filteredInner.trim()) {
        kept.push(`${selectorPart}{${filteredInner}}`);
      }
      continue;
    }

    const selectors = selectorPart.split(',').map((s) => s.trim()).filter(Boolean);
    const matched = selectors.filter((s) => criticalSet.has(s));

    if (matched.length > 0) {
      kept.push(`${matched.join(',')}{${bodyPart}}`);
    }
  }

  return kept.join('');
}

function filterCriticalBody(body: string, criticalSet: Set<string>): string {
  const innerBlocks = splitTopLevelBlocks(body);
  const kept: string[] = [];

  for (const block of innerBlocks) {
    const braceIndex = block.indexOf('{');
    if (braceIndex === -1) {
      kept.push(block);
      continue;
    }

    const selectorPart = block.slice(0, braceIndex).trim();
    const bodyPart = block.slice(braceIndex + 1, block.lastIndexOf('}'));

    if (selectorPart.startsWith('@')) {
      const filteredInner = filterCriticalBody(bodyPart, criticalSet);
      if (filteredInner.trim()) {
        kept.push(`${selectorPart}{${filteredInner}}`);
      }
      continue;
    }

    const selectors = selectorPart.split(',').map((s) => s.trim()).filter(Boolean);
    const matched = selectors.filter((s) => criticalSet.has(s));

    if (matched.length > 0) {
      kept.push(`${matched.join(',')}{${bodyPart}}`);
    }
  }

  return kept.join('');
}

/**
 * Compute a performance summary comparing original and optimized CSS sizes.
 */
export function getCssPerformanceSummary(original: string, optimized: string): CssPerformanceSummary {
  const originalBytes = new TextEncoder().encode(original || '').length;
  const optimizedBytes = new TextEncoder().encode(optimized || '').length;
  const reductionBytes = originalBytes - optimizedBytes;
  const reductionPercentage =
    originalBytes === 0 ? 0 : Math.round((reductionBytes / originalBytes) * 10000) / 100;

  return {
    originalBytes,
    optimizedBytes,
    reductionBytes,
    reductionPercentage,
  };
}