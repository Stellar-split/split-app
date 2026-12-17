import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

interface SearchItem {
  id: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  date: string;
}

const mockItems: SearchItem[] = [
  {
    id: '1',
    title: 'React Component Guide',
    description: 'Learn how to build reusable React components',
    category: 'documentation',
    tags: ['react', 'components', 'frontend'],
    date: '2024-01-15',
  },
  {
    id: '2',
    title: 'TypeScript Best Practices',
    description: 'Advanced TypeScript patterns for large applications',
    category: 'documentation',
    tags: ['typescript', 'patterns'],
    date: '2024-02-20',
  },
  {
    id: '3',
    title: 'API Integration Tutorial',
    description: 'How to integrate REST APIs into React applications',
    category: 'tutorial',
    tags: ['api', 'react', 'rest'],
    date: '2024-03-10',
  },
  {
    id: '4',
    title: 'Testing React Applications',
    description: 'Comprehensive guide to testing React components',
    category: 'tutorial',
    tags: ['testing', 'react', 'jest'],
    date: '2024-04-05',
  },
];

interface SearchOptions {
  query: string;
  category?: string;
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
  caseSensitive?: boolean;
  exactMatch?: boolean;
}

function searchItems(items: SearchItem[], options: SearchOptions): SearchItem[] {
  const { query, category, tags, dateFrom, dateTo, caseSensitive, exactMatch } = options;
  const normalizedQuery = caseSensitive ? query : query.toLowerCase();

  const scored = items
    .filter((item) => {
      if (category && item.category !== category) return false;
      if (tags && tags.length > 0 && !tags.some((t) => item.tags.includes(t))) return false;
      if (dateFrom && item.date < dateFrom) return false;
      if (dateTo && item.date > dateTo) return false;
      return true;
    })
    .map((item) => {
      const title = caseSensitive ? item.title : item.title.toLowerCase();
      const description = caseSensitive ? item.description : item.description.toLowerCase();
      const itemTags = caseSensitive ? item.tags : item.tags.map((t) => t.toLowerCase());

      let score = 0;
      if (exactMatch) {
        if (title === normalizedQuery) score += 100;
        else if (title.includes(normalizedQuery)) score += 50;
        else if (description.includes(normalizedQuery)) score += 20;
        else if (itemTags.some((t) => t === normalizedQuery)) score += 30;
      } else {
        if (title.includes(normalizedQuery)) score += 50;
        if (description.includes(normalizedQuery)) score += 20;
        if (itemTags.some((t) => t.includes(normalizedQuery))) score += 30;
      }
      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map(({ item }) => item);
}

function SearchComponent() {
  const [query, setQuery] = React.useState('');
  const [category, setCategory] = React.useState('');
  const [tag, setTag] = React.useState('');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [caseSensitive, setCaseSensitive] = React.useState(false);
  const [exactMatch, setExactMatch] = React.useState(false);
  const [showAdvanced, setShowAdvanced] = React.useState(false);

  const results = React.useMemo(() => {
    if (!query.trim()) return [];
    return searchItems(mockItems, {
      query: query.trim(),
      category: category || undefined,
      tags: tag ? [tag] : undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      caseSensitive,
      exactMatch,
    });
  }, [query, category, tag, dateFrom, dateTo, caseSensitive, exactMatch]);

  return (
    <div>
      <input
        aria-label="Search"
        placeholder="Search..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <select aria-label="Category filter" value={category} onChange={(e) => setCategory(e.target.value)}>
        <option value="">All Categories</option>
        <option value="documentation">Documentation</option>
        <option value="tutorial">Tutorial</option>
      </select>
      <button onClick={() => setShowAdvanced((v) => !v)}>Advanced</button>
      {showAdvanced && (
        <div>
          <input
            aria-label="Tag filter"
            placeholder="Tag"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
          />
          <input
            aria-label="Date from"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <input
            aria-label="Date to"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              checked={caseSensitive}
              onChange={(e) => setCaseSensitive(e.target.checked)}
            />
            Case sensitive
          </label>
          <label>
            <input
              type="checkbox"
              checked={exactMatch}
              onChange={(e) => setExactMatch(e.target.checked)}
            />
            Exact match
          </label>
        </div>
      )}
      <ul>
        {results.map((item) => (
          <li key={item.id}>{item.title}</li>
        ))}
      </ul>
    </div>
  );
}

describe('Search functionality', () => {
  test('matches queries across searchable content', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React' } });
    expect(screen.getByText('React Component Guide')).toBeInTheDocument();
    expect(screen.getByText('API Integration Tutorial')).toBeInTheDocument();
    expect(screen.getByText('Testing React Applications')).toBeInTheDocument();
    expect(screen.queryByText('TypeScript Best Practices')).not.toBeInTheDocument();
  });

  test('filters results by category', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React' } });
    fireEvent.change(screen.getByLabelText('Category filter'), { target: { value: 'tutorial' } });
    expect(screen.getByText('API Integration Tutorial')).toBeInTheDocument();
    expect(screen.getByText('Testing React Applications')).toBeInTheDocument();
    expect(screen.queryByText('React Component Guide')).not.toBeInTheDocument();
  });

  test('filters results by tag', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React' } });
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.change(screen.getByLabelText('Tag filter'), { target: { value: 'jest' } });
    expect(screen.getByText('Testing React Applications')).toBeInTheDocument();
    expect(screen.queryByText('React Component Guide')).not.toBeInTheDocument();
  });

  test('filters results by date range', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React' } });
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.change(screen.getByLabelText('Date from'), { target: { value: '2024-03-01' } });
    expect(screen.getByText('API Integration Tutorial')).toBeInTheDocument();
    expect(screen.getByText('Testing React Applications')).toBeInTheDocument();
    expect(screen.queryByText('React Component Guide')).not.toBeInTheDocument();
  });

  test('supports case sensitive search', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'react' } });
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.click(screen.getByLabelText('Case sensitive'));
    expect(screen.queryByText('React Component Guide')).not.toBeInTheDocument();
  });

  test('supports exact match search', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React Component Guide' } });
    fireEvent.click(screen.getByText('Advanced'));
    fireEvent.click(screen.getByLabelText('Exact match'));
    expect(screen.getByText('React Component Guide')).toBeInTheDocument();
    expect(screen.queryByText('API Integration Tutorial')).not.toBeInTheDocument();
  });

  test('ranks results by relevance', () => {
    render(<SearchComponent />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'React' } });
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('React Component Guide');
  });
});
