import React, { useMemo, useState } from 'react';

export interface ActivityEntry {
  id: string;
  timestamp: string;
  action: string;
  category: string;
  description: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, string | number | boolean>;
}

const SAMPLE_ACTIVITIES: ActivityEntry[] = [
  {
    id: '1',
    timestamp: '2024-01-15T10:30:00Z',
    action: 'Login',
    category: 'auth',
    description: 'User signed in successfully',
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0',
  },
  {
    id: '2',
    timestamp: '2024-01-15T11:00:00Z',
    action: 'Profile Update',
    category: 'account',
    description: 'User updated profile information',
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0',
  },
  {
    id: '3',
    timestamp: '2024-01-15T12:15:00Z',
    action: 'Password Change',
    category: 'security',
    description: 'User changed account password',
    ipAddress: '192.168.1.2',
    userAgent: 'Mozilla/5.0',
  },
];

const CATEGORIES = ['all', 'auth', 'account', 'security'];

export default function ActivityLogPage() {
  const [activities] = useState<ActivityEntry[]>(SAMPLE_ACTIVITIES);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEntry, setSelectedEntry] = useState<ActivityEntry | null>(null);

  const filteredActivities = useMemo(() => {
    return activities.filter((entry) => {
      const matchesCategory =
        categoryFilter === 'all' || entry.category === categoryFilter;
      const matchesSearch =
        searchQuery.trim() === '' ||
        entry.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCategory && matchesSearch;
    });
  }, [activities, categoryFilter, searchQuery]);

  const handleExport = (format: 'json' | 'csv') => {
    let content: string;
    let mimeType: string;
    let extension: string;

    if (format === 'json') {
      content = JSON.stringify(filteredActivities, null, 2);
      mimeType = 'application/json';
      extension = 'json';
    } else {
      const headers = ['id', 'timestamp', 'action', 'category', 'description', 'ipAddress', 'userAgent'];
      const rows = filteredActivities.map((entry) =>
        headers.map((h) => {
          const value = entry[h as keyof ActivityEntry];
          return value === undefined ? '' : String(value);
        })
      );
      content = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      mimeType = 'text/csv';
      extension = 'csv';
    }

    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `activity-log.${extension}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="activity-log-page">
      <h1>Activity Log</h1>

      <div className="activity-log-filters">
        <label>
          Category
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All' : cat}
              </option>
            ))}
          </select>
        </label>

        <label>
          Search
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search activities..."
            aria-label="Search activities"
          />
        </label>

        <div className="activity-log-export">
          <button type="button" onClick={() => handleExport('json')}>
            Export JSON
          </button>
          <button type="button" onClick={() => handleExport('csv')}>
            Export CSV
          </button>
        </div>
      </div>

      {filteredActivities.length === 0 ? (
        <p className="activity-log-empty">No activity entries found.</p>
      ) : (
        <ul className="activity-log-list">
          {filteredActivities.map((entry) => (
            <li
              key={entry.id}
              className="activity-log-item"
              onClick={() => setSelectedEntry(entry)}
            >
              <span className="activity-log-timestamp">{entry.timestamp}</span>
              <span className="activity-log-action">{entry.action}</span>
              <span className="activity-log-category">{entry.category}</span>
              <span className="activity-log-description">{entry.description}</span>
            </li>
          ))}
        </ul>
      )}

      {selectedEntry && (
        <div className="activity-log-detail" role="dialog" aria-label="Activity detail">
          <h2>Activity Detail</h2>
          <dl>
            <dt>Timestamp</dt>
            <dd>{selectedEntry.timestamp}</dd>
            <dt>Action</dt>
            <dd>{selectedEntry.action}</dd>
            <dt>Category</dt>
            <dd>{selectedEntry.category}</dd>
            <dt>Description</dt>
            <dd>{selectedEntry.description}</dd>
            {selectedEntry.ipAddress && (
              <>
                <dt>IP Address</dt>
                <dd>{selectedEntry.ipAddress}</dd>
              </>
            )}
            {selectedEntry.userAgent && (
              <>
                <dt>User Agent</dt>
                <dd>{selectedEntry.userAgent}</dd>
              </>
            )}
          </dl>
          <button type="button" onClick={() => setSelectedEntry(null)}>
            Close
          </button>
        </div>
      )}
    </div>
  );
}
