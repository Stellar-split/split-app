'use client';

import { useMemo, useState } from 'react';

type SearchItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  date: string;
};

const SEARCH_ITEMS: SearchItem[] = [
  {
    id: '1',
    title: 'Getting Started Guide',
    description: 'Learn how to set up your account and start using the platform.',
    category: 'Documentation',
    tags: ['guide', 'setup', 'onboarding'],
    date: '2024-01-15',
  },
  {
    id: '2',
    title: 'Data Visualization Components',
    description: 'Charts and graphs for displaying analytics data.',
    category: 'Components',
    tags: ['charts', 'graphs', 'analytics'],
    date: '2024-02-20',
  },
  {
    id: '3',
    title: 'Notification System',
    description: 'Real-time notifications and alerts for users.',
    category: 'Components',
    tags: ['notifications', 'alerts', 'realtime'],
    date: '2024-03-10',
  },
  {
    id: '4',
    title: 'User Preferences',
    description: 'Customize your experience with theme and language settings.',
    category: 'Settings',
    tags: ['preferences', 'theme', 'settings'],
    date: '2024-04-05',
  },
  {
    id: '5',
    title: 'API Reference',
    description: 'Complete documentation for all API endpoints.',
    category: 'Documentation',
    tags: ['api', 'reference', 'endpoints'],
    date: '2024-05-12',
  },
];

function scoreItem(item: SearchItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const terms = q.split(/\s+/).filter(Boolean);
  let score = 0;
  const title = item.title.toLowerCase();
  const description = item.description.toLowerCase();
  const tags = item.tags.map((t) => t.toLowerCase());
  const category = item.category.toLowerCase();

  for (const term of terms) {
    if (title === term) score += 100;
    else if (title.startsWith(term)) score += 60;
    else if (title.includes(term)) score += 40;
    if (tags.includes(term)) score += 30;
    else if (tags.some((t) => t.includes(term))) score += 15;
    if (category.includes(term)) score += 20;
    if (description.includes(term)) score += 10;
  }
  return score;
}

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [tag, setTag] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [exactMatch, setExactMatch] = useState(false);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(SEARCH_ITEMS.map((i) => i.category)))],
    []
  );
  const tags = useMemo(
    () => ['All', ...Array.from(new Set(SEARCH_ITEMS.flatMap((i) => i.tags)))],
    []
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SEARCH_ITEMS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (tag !== 'All' && !item.tags.includes(tag)) return false;
      if (dateFrom && item.date < dateFrom) return false;
      if (dateTo && item.date > dateTo) return false;
      if (!q) return true;
      if (exactMatch) {
        return (
          item.title.toLowerCase() === q ||
          item.description.toLowerCase() === q
        );
      }
      return scoreItem(item, q) > 0;
    })
      .map((item) => ({ item, score: scoreItem(item, q) }))
      .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
      .map(({ item }) => item);
  }, [query, category, tag, dateFrom, dateTo, exactMatch]);

  return (
    <main className="mx-auto max-w-4xl p-6">
      <h1 className="mb-4 text-2xl font-bold">Search</h1>

      <div className="mb-4 flex flex-col gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search..."
          aria-label="Search"
          className="w-full rounded border px-3 py-2"
        />

        <div className="flex flex-wrap gap-3">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="rounded border px-3 py-2"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            aria-label="Filter by tag"
            className="rounded border px-3 py-2"
          >
            {tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="rounded border px-3 py-2"
          >
            {showAdvanced ? 'Hide advanced' : 'Advanced options'}
          </button>
        </div>

        {showAdvanced && (
          <div className="flex flex-wrap items-center gap-3 rounded border p-3">
            <label className="flex items-center gap-2 text-sm">
              From
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="From date"
                className="rounded border px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              To
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="rounded border px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={exactMatch}
                onChange={(e) => setExactMatch(e.target.checked)}
              />
              Exact match
            </label>
          </div>
        )}
      </div>

      <p className="mb-2 text-sm text-gray-600">
        {results.length} result{results.length === 1 ? '' : 's'}
      </p>

      <ul className="flex flex-col gap-3">
        {results.map((item) => (
          <li key={item.id} className="rounded border p-4">
            <h2 className="font-semibold">{item.title}</h2>
            <p className="text-sm text-gray-600">{item.description}</p>
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <span className="rounded bg-gray-100 px-2 py-1">{item.category}</span>
              {item.tags.map((t) => (
                <span key={t} className="rounded bg-blue-50 px-2 py-1">
                  #{t}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {results.length === 0 && (
        <p className="text-gray-500">No results found.</p>
      )}
    </main>
  );
}
