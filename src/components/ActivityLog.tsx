import React, { useMemo, useState } from 'react';

export interface ActivityEntry {
  id: string;
  timestamp: string;
  action: string;
  category: string;
  description: string;
  actor?: string;
  ipAddress?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface ActivityLogProps {
  entries: ActivityEntry[];
  onExport?: (entries: ActivityEntry[], format: 'json' | 'csv') => void;
}

const formatTimestamp = (timestamp: string): string => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return timestamp;
  }
  return date.toLocaleString();
};

const toCsv = (entries: ActivityEntry[]): string => {
  const headers = ['id', 'timestamp', 'action', 'category', 'description', 'actor', 'ipAddress'];
  const escape = (value: string): string => `"${value.replace(/"/g, '""')}"`;
  const rows = entries.map((entry) =>
    headers
      .map((header) => escape(String(entry[header as keyof ActivityEntry] ?? '')))
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
};

const ActivityLog: React.FC<ActivityLogProps> = ({ entries, onExport }) => {
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.category))).sort(),
    [entries],
  );

  const actions = useMemo(
    () => Array.from(new Set(entries.map((entry) => entry.action))).sort(),
    [entries],
  );

  const filteredEntries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
        return false;
      }
      if (actionFilter !== 'all' && entry.action !== actionFilter) {
        return false;
      }
      if (query) {
        const haystack = `${entry.action} ${entry.category} ${entry.description} ${entry.actor ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }, [entries, categoryFilter, actionFilter, searchQuery]);

  const handleExport = (format: 'json' | 'csv') => {
    if (onExport) {
      onExport(filteredEntries, format);
      return;
    }
    const content = format === 'json' ? JSON.stringify(filteredEntries, null, 2) : toCsv(filteredEntries);
    const mimeType = format === 'json' ? 'application/json' : 'text/csv';
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-log.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="activity-log">
      <div className="activity-log__header">
        <h2>Activity Log</h2>
        <div className="activity-log__export">
          <button type="button" onClick={() => handleExport('json')}>
            Export JSON
          </button>
          <button type="button" onClick={() => handleExport('csv')}>
            Export CSV
          </button>
        </div>
      </div>

      <div className="activity-log__filters">
        <label>
          Category
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="all">All</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>

        <label>
          Action
          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value)}
          >
            <option value="all">All</option>
            {actions.map((action) => (
              <option key={action} value={action}>
                {action}
              </option>
            ))}
          </select>
        </label>

        <label>
          Search
          <input
            type="search"
            aria-label="Search activity"
            placeholder="Search activity..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </label>
      </div>

      {filteredEntries.length === 0 ? (
        <p className="activity-log__empty">No activity found.</p>
      ) : (
        <ul className="activity-log__list">
          {filteredEntries.map((entry) => (
            <li key={entry.id} className="activity-log__item">
              <button type="button" onClick={() => setSelectedEntry(entry)}>
                <span className="activity-log__timestamp">{formatTimestamp(entry.timestamp)}</span>
                <span className="activity-log__action">{entry.action}</span>
                <span className="activity-log__description">{entry.description}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selectedEntry && (
        <div className="activity-log__detail" role="dialog" aria-label="Activity detail">
          <h3>Activity Detail</h3>
          <dl>
            <dt>Timestamp</dt>
            <dd>{formatTimestamp(selectedEntry.timestamp)}</dd>
            <dt>Action</dt>
            <dd>{selectedEntry.action}</dd>
            <dt>Category</dt>
            <dd>{selectedEntry.category}</dd>
            <dt>Description</dt>
            <dd>{selectedEntry.description}</dd>
            {selectedEntry.actor && (
              <>
                <dt>Actor</dt>
                <dd>{selectedEntry.actor}</dd>
              </>
            )}
            {selectedEntry.ipAddress && (
              <>
                <dt>IP Address</dt>
                <dd>{selectedEntry.ipAddress}</dd>
              </>
            )}
            {selectedEntry.metadata &&
              Object.entries(selectedEntry.metadata).map(([key, value]) => (
                <React.Fragment key={key}>
                  <dt>{key}</dt>
                  <dd>{String(value)}</dd>
                </React.Fragment>
              ))}
          </dl>
          <button type="button" onClick={() => setSelectedEntry(null)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
};

export default ActivityLog;
