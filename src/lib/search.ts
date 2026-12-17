export interface SearchableItem {
  id: string;
  title: string;
  description?: string;
  content?: string;
  tags?: string[];
  category?: string;
  date?: string | number | Date;
  [key: string]: unknown;
}

export interface SearchFilter {
  category?: string;
  tags?: string[];
  dateFrom?: string | number | Date;
  dateTo?: string | number | Date;
  field?: string;
  value?: unknown;
}

export interface AdvancedSearchOptions {
  caseSensitive?: boolean;
  exactMatch?: boolean;
  fields?: string[];
  includeDescription?: boolean;
  includeContent?: boolean;
  includeTags?: boolean;
  fuzzy?: boolean;
  minScore?: number;
}

export interface SearchOptions {
  filters?: SearchFilter[];
  advanced?: AdvancedSearchOptions;
  limit?: number;
}

export interface SearchResult<T extends SearchableItem = SearchableItem> {
  item: T;
  score: number;
  matches: string[];
}

const DEFAULT_FIELDS = ['title', 'description', 'content', 'tags'];

function normalize(value: string, caseSensitive: boolean): string {
  return caseSensitive ? value : value.toLowerCase();
}

function toTimestamp(value: string | number | Date): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getFieldValue(item: SearchableItem, field: string): string[] {
  const value = item[field];
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value.map((v) => String(v));
  }
  return [String(value)];
}

function tokenize(query: string, caseSensitive: boolean): string[] {
  return normalize(query.trim(), caseSensitive)
    .split(/\s+/)
    .filter(Boolean);
}

function scoreField(
  fieldValue: string,
  tokens: string[],
  query: string,
  options: AdvancedSearchOptions,
  fieldWeight: number
): { score: number; matched: boolean } {
  const caseSensitive = options.caseSensitive ?? false;
  const value = normalize(fieldValue, caseSensitive);
  const normalizedQuery = normalize(query, caseSensitive);

  if (!value) return { score: 0, matched: false };

  if (options.exactMatch) {
    const matched = value === normalizedQuery;
    return { score: matched ? fieldWeight * 2 : 0, matched };
  }

  let score = 0;
  let matched = false;

  if (value === normalizedQuery) {
    score += fieldWeight * 2;
    matched = true;
  } else if (value.startsWith(normalizedQuery)) {
    score += fieldWeight * 1.5;
    matched = true;
  } else if (value.includes(normalizedQuery)) {
    score += fieldWeight;
    matched = true;
  }

  for (const token of tokens) {
    if (value.includes(token)) {
      score += fieldWeight * 0.5;
      matched = true;
    } else if (options.fuzzy && token.length > 2) {
      const fuzzyScore = fuzzyMatch(value, token);
      if (fuzzyScore > 0) {
        score += fieldWeight * 0.25 * fuzzyScore;
        matched = true;
      }
    }
  }

  return { score, matched };
}

function fuzzyMatch(value: string, token: string): number {
  let tokenIndex = 0;
  let matches = 0;
  for (let i = 0; i < value.length && tokenIndex < token.length; i++) {
    if (value[i] === token[tokenIndex]) {
      tokenIndex++;
      matches++;
    }
  }
  return tokenIndex === token.length ? matches / token.length : 0;
}

function matchesFilter(item: SearchableItem, filter: SearchFilter): boolean {
  if (filter.category !== undefined) {
    if (item.category !== filter.category) return false;
  }

  if (filter.tags && filter.tags.length > 0) {
    const itemTags = Array.isArray(item.tags) ? item.tags : [];
    const hasAll = filter.tags.every((tag) => itemTags.includes(tag));
    if (!hasAll) return false;
  }

  if (filter.dateFrom !== undefined || filter.dateTo !== undefined) {
    if (item.date === undefined) return false;
    const itemTime = toTimestamp(item.date);
    if (filter.dateFrom !== undefined && itemTime < toTimestamp(filter.dateFrom)) {
      return false;
    }
    if (filter.dateTo !== undefined && itemTime > toTimestamp(filter.dateTo)) {
      return false;
    }
  }

  if (filter.field !== undefined) {
    const values = getFieldValue(item, filter.field);
    if (!values.some((v) => v === String(filter.value))) return false;
  }

  return true;
}

export function search<T extends SearchableItem>(
  items: T[],
  query: string,
  options: SearchOptions = {}
): SearchResult<T>[] {
  const advanced = options.advanced ?? {};
  const caseSensitive = advanced.caseSensitive ?? false;
  const tokens = tokenize(query, caseSensitive);
  const fields = advanced.fields ?? DEFAULT_FIELDS;

  const fieldWeights: Record<string, number> = {
    title: 3,
    description: 2,
    content: 1,
    tags: 2,
  };

  const results: SearchResult<T>[] = [];

  for (const item of items) {
    if (options.filters && options.filters.length > 0) {
      const passes = options.filters.every((filter) => matchesFilter(item, filter));
      if (!passes) continue;
    }

    if (tokens.length === 0) {
      results.push({ item, score: 0, matches: [] });
      continue;
    }

    let totalScore = 0;
    const matches: string[] = [];

    for (const field of fields) {
      if (field === 'description' && advanced.includeDescription === false) continue;
      if (field === 'content' && advanced.includeContent === false) continue;
      if (field === 'tags' && advanced.includeTags === false) continue;

      const values = getFieldValue(item, field);
      const weight = fieldWeights[field] ?? 1;

      for (const value of values) {
        const { score, matched } = scoreField(value, tokens, query, advanced, weight);
        if (matched) {
          totalScore += score;
          if (!matches.includes(field)) matches.push(field);
        }
      }
    }

    if (totalScore > 0 && totalScore >= (advanced.minScore ?? 0)) {
      results.push({ item, score: totalScore, matches });
    }
  }

  results.sort((a, b) => b.score - a.score);

  if (options.limit !== undefined && options.limit >= 0) {
    return results.slice(0, options.limit);
  }

  return results;
}

export function filterItems<T extends SearchableItem>(
  items: T[],
  filters: SearchFilter[]
): T[] {
  return items.filter((item) => filters.every((filter) => matchesFilter(item, filter)));
}

export function advancedSearch<T extends SearchableItem>(
  items: T[],
  query: string,
  options: AdvancedSearchOptions = {}
): SearchResult<T>[] {
  return search(items, query, { advanced: options });
}
