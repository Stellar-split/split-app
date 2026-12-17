import React, { useCallback, useMemo, useState } from 'react';

export interface SearchItem {
  id: string;
  title: string;
  description?: string;
  category?: string;
  tags?: string[];
  date?: string | number | Date;
  [key: string]: unknown;
}

export interface SearchFilters {
  category?: string;
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
}

export interface AdvancedSearchOptions {
  caseSensitive?: boolean;
  exactMatch?: boolean;
  searchFields?: string[];
  matchAllTerms?: boolean;
}

export interface SearchResult<T extends SearchItem = SearchItem> {
  item: T;
  score: number;
  matchedFields: string[];
}

export interface SearchBarProps<T extends SearchItem = SearchItem> {
  items: T[];
  onSearch?: (query: string, results: SearchResult<T>[]) => void;
  onSelect?: (item: T) => void;
  placeholder?: string;
  showAdvanced?: boolean;
  className?: string;
}

const DEFAULT_SEARCH_FIELDS = ['title', 'description', 'category', 'tags'];

function normalize(value: string, caseSensitive: boolean): string {
  return caseSensitive ? value : value.toLowerCase();
}

function getFieldValue(item: SearchItem, field: string): string {
  const value = item[field];
  if (Array.isArray(value)) {
    return value.map((v) => String(v)).join(' ');
  }
  return value == null ? '' : String(value);
}

function tokenize(query: string, caseSensitive: boolean): string[] {
  return normalize(query, caseSensitive)
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function scoreField(fieldValue: string, terms: string[], options: AdvancedSearchOptions): number {
  const caseSensitive = Boolean(options.caseSensitive);
  const haystack = normalize(fieldValue, caseSensitive);
  if (!haystack) return 0;

  if (options.exactMatch) {
    const phrase = terms.join(' ');
    return haystack === phrase ? 10 : 0;
  }

  let score = 0;
  for (const term of terms) {
    if (haystack === term) {
      score += 5;
    } else if (haystack.startsWith(term)) {
      score += 3;
    } else if (haystack.includes(term)) {
      score += 1;
    }
  }
  return score;
}

export function searchItems<T extends SearchItem>(
  items: T[],
  query: string,
  filters: SearchFilters = {},
  options: AdvancedSearchOptions = {}
): SearchResult<T>[] {
  const caseSensitive = Boolean(options.caseSensitive);
  const terms = tokenize(query, caseSensitive);
  const fields = options.searchFields && options.searchFields.length > 0
    ? options.searchFields
    : DEFAULT_SEARCH_FIELDS;

  const filtered = items.filter((item) => {
    if (filters.category && item.category !== filters.category) {
      return false;
    }
    if (filters.tags && filters.tags.length > 0) {
      const itemTags = item.tags ?? [];
      const hasAll = filters.tags.every((tag) => itemTags.includes(tag));
      if (!hasAll) return false;
    }
    if (filters.dateFrom || filters.dateTo) {
      const itemDate = item.date ? new Date(item.date).getTime() : NaN;
      if (Number.isNaN(itemDate)) return false;
      if (filters.dateFrom && itemDate < new Date(filters.dateFrom).getTime()) return false;
      if (filters.dateTo && itemDate > new Date(filters.dateTo).getTime()) return false;
    }
    return true;
  });

  if (terms.length === 0) {
    return filtered.map((item) => ({ item, score: 0, matchedFields: [] }));
  }

  const results: SearchResult<T>[] = [];
  for (const item of filtered) {
    let totalScore = 0;
    const matchedFields: string[] = [];
    let matchedTermCount = 0;

    for (const field of fields) {
      const value = getFieldValue(item, field);
      const fieldScore = scoreField(value, terms, options);
      if (fieldScore > 0) {
        totalScore += fieldScore;
        matchedFields.push(field);
      }
    }

    if (options.matchAllTerms) {
      const haystack = fields.map((f) => normalize(getFieldValue(item, f), caseSensitive)).join(' ');
      matchedTermCount = terms.filter((term) => haystack.includes(term)).length;
      if (matchedTermCount < terms.length) {
        continue;
      }
    }

    if (totalScore > 0) {
      results.push({ item, score: totalScore, matchedFields });
    }
  }

  return results.sort((a, b) => b.score - a.score);
}

export const SearchBar: React.FC<SearchBarProps> = ({
  items,
  onSearch,
  onSelect,
  placeholder = 'Search...',
  showAdvanced = true,
  className = '',
}) => {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [options, setOptions] = useState<AdvancedSearchOptions>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((item) => {
      if (item.category) set.add(item.category);
    });
    return Array.from(set).sort();
  }, [items]);

  const results = useMemo(
    () => searchItems(items, query, filters, options),
    [items, query, filters, options]
  );

  const handleQueryChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setQuery(value);
      onSearch?.(value, searchItems(items, value, filters, options));
    },
    [items, filters, options, onSearch]
  );

  const updateFilters = useCallback(
    (next: SearchFilters) => {
      setFilters(next);
      onSearch?.(query, searchItems(items, query, next, options));
    },
    [items, query, options, onSearch]
  );

  const updateOptions = useCallback(
    (next: AdvancedSearchOptions) => {
      setOptions(next);
      onSearch?.(query, searchItems(items, query, filters, next));
    },
    [items, query, filters, onSearch]
  );

  return (
    <div className={`search-bar ${className}`.trim()}>
      <div className="search-bar__input-row">
        <input
          type="search"
          value={query}
          onChange={handleQueryChange}
          placeholder={placeholder}
          aria-label="Search"
          className="search-bar__input"
        />
        {showAdvanced && (
          <button
            type="button"
            className="search-bar__advanced-toggle"
            onClick={() => setAdvancedOpen((open) => !open)}
            aria-expanded={advancedOpen}
          >
            {advancedOpen ? 'Hide filters' : 'Filters'}
          </button>
        )}
      </div>

      {showAdvanced && advancedOpen && (
        <div className="search-bar__advanced">
          <label className="search-bar__filter">
            Category
            <select
              value={filters.category ?? ''}
              onChange={(e) =>
                updateFilters({ ...filters, category: e.target.value || undefined })
              }
            >
              <option value="">All</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="search-bar__filter">
            Tags (comma separated)
            <input
              type="text"
              value={(filters.tags ?? []).join(', ')}
              onChange={(e) => {
                const tags = e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean);
                updateFilters({ ...filters, tags: tags.length ? tags : undefined });
              }}
            />
          </label>

          <label className="search-bar__filter">
            From
            <input
              type="date"
              value={filters.dateFrom ?? ''}
              onChange={(e) =>
                updateFilters({ ...filters, dateFrom: e.target.value || undefined })
              }
            />
          </label>

          <label className="search-bar__filter">
            To
            <input
              type="date"
              value={filters.dateTo ?? ''}
              onChange={(e) =>
                updateFilters({ ...filters, dateTo: e.target.value || undefined })
              }
            />
          </label>

          <label className="search-bar__option">
            <input
              type="checkbox"
              checked={Boolean(options.caseSensitive)}
              onChange={(e) =>
                updateOptions({ ...options, caseSensitive: e.target.checked })
              }
            />
            Case sensitive
          </label>

          <label className="search-bar__option">
            <input
              type="checkbox"
              checked={Boolean(options.exactMatch)}
              onChange={(e) =>
                updateOptions({ ...options, exactMatch: e.target.checked })
              }
            />
            Exact match
          </label>

          <label className="search-bar__option">
            <input
              type="checkbox"
              checked={Boolean(options.matchAllTerms)}
              onChange={(e) =>
                updateOptions({ ...options, matchAllTerms: e.target.checked })
              }
            />
            Match all terms
          </label>
        </div>
      )}

      <ul className="search-bar__results" role="listbox">
        {results.map(({ item, score }) => (
          <li
            key={item.id}
            role="option"
            className="search-bar__result"
            onClick={() => onSelect?.(item)}
          >
            <span className="search-bar__result-title">{item.title}</span>
            {item.description && (
              <span className="search-bar__result-description">{item.description}</span>
            )}
            <span className="search-bar__result-score">{score}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SearchBar;
