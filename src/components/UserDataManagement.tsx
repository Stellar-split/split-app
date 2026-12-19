import React, { useCallback, useMemo, useState } from 'react';

export interface UserData {
  profile?: {
    name?: string;
    email?: string;
    createdAt?: string;
  };
  preferences?: Record<string, unknown>;
  activity?: Array<{ id: string; action: string; timestamp: string }>;
  [key: string]: unknown;
}

export interface UserDataManagementProps {
  userData: UserData;
  onDownload?: (data: UserData, format: 'json' | 'csv') => void;
  onDelete?: (scope: 'all' | 'activity' | 'preferences') => void;
  onPrivacyChange?: (settings: PrivacySettings) => void;
  initialPrivacy?: PrivacySettings;
}

export interface PrivacySettings {
  analytics: boolean;
  personalization: boolean;
  marketing: boolean;
  dataSharing: boolean;
}

const DEFAULT_PRIVACY: PrivacySettings = {
  analytics: true,
  personalization: true,
  marketing: false,
  dataSharing: false,
};

function toCsv(data: UserData): string {
  const rows: string[] = ['section,key,value'];
  const walk = (prefix: string, value: unknown) => {
    if (value === null || value === undefined) {
      rows.push(`${prefix},,`);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(`${prefix}[${index}]`, item));
      return;
    }
    if (typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([key, val]) =>
        walk(`${prefix}.${key}`, val),
      );
      return;
    }
    const escaped = String(value).replace(/"/g, '""');
    rows.push(`${prefix},,${escaped}`);
  };
  Object.entries(data).forEach(([key, value]) => walk(key, value));
  return rows.join('\n');
}

function triggerDownload(filename: string, content: string, mime: string) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const UserDataManagement: React.FC<UserDataManagementProps> = ({
  userData,
  onDownload,
  onDelete,
  onPrivacyChange,
  initialPrivacy,
}) => {
  const [privacy, setPrivacy] = useState<PrivacySettings>(
    initialPrivacy ?? DEFAULT_PRIVACY,
  );
  const [pendingDelete, setPendingDelete] = useState<
    'all' | 'activity' | 'preferences' | null
  >(null);
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const sections = useMemo(() => Object.keys(userData ?? {}), [userData]);

  const handleDownload = useCallback(
    (format: 'json' | 'csv') => {
      const content =
        format === 'json'
          ? JSON.stringify(userData, null, 2)
          : toCsv(userData);
      const mime =
        format === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
      triggerDownload(`user-data.${format}`, content, mime);
      onDownload?.(userData, format);
      setStatus(`Downloaded user data as ${format.toUpperCase()}.`);
    },
    [userData, onDownload],
  );

  const requestDelete = (scope: 'all' | 'activity' | 'preferences') => {
    setPendingDelete(scope);
    setConfirmText('');
    setStatus(null);
  };

  const cancelDelete = () => {
    setPendingDelete(null);
    setConfirmText('');
  };

  const confirmDelete = () => {
    if (!pendingDelete) return;
    if (confirmText.trim().toUpperCase() !== 'DELETE') return;
    onDelete?.(pendingDelete);
    setStatus(
      pendingDelete === 'all'
        ? 'All user data deletion requested.'
        : `Deletion of ${pendingDelete} requested.`,
    );
    setPendingDelete(null);
    setConfirmText('');
  };

  const togglePrivacy = (key: keyof PrivacySettings) => {
    const next = { ...privacy, [key]: !privacy[key] };
    setPrivacy(next);
    onPrivacyChange?.(next);
  };

  return (
    <section className="user-data-management" aria-label="User data management">
      <header>
        <h2>User Data Management</h2>
        <p>Review, download, and control your personal data.</p>
      </header>

      <div className="user-data-display">
        <h3>Your Data</h3>
        {sections.length === 0 ? (
          <p>No user data available.</p>
        ) : (
          <dl>
            {sections.map((section) => (
              <div key={section} className="user-data-section">
                <dt>{section}</dt>
                <dd>
                  <pre>{JSON.stringify(userData[section], null, 2)}</pre>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <div className="user-data-download">
        <h3>Download Your Data</h3>
        <button type="button" onClick={() => handleDownload('json')}>
          Download JSON
        </button>
        <button type="button" onClick={() => handleDownload('csv')}>
          Download CSV
        </button>
      </div>

      <div className="user-data-privacy">
        <h3>Privacy Controls</h3>
        <label>
          <input
            type="checkbox"
            checked={privacy.analytics}
            onChange={() => togglePrivacy('analytics')}
          />
          Analytics
        </label>
        <label>
          <input
            type="checkbox"
            checked={privacy.personalization}
            onChange={() => togglePrivacy('personalization')}
          />
          Personalization
        </label>
        <label>
          <input
            type="checkbox"
            checked={privacy.marketing}
            onChange={() => togglePrivacy('marketing')}
          />
          Marketing communications
        </label>
        <label>
          <input
            type="checkbox"
            checked={privacy.dataSharing}
            onChange={() => togglePrivacy('dataSharing')}
          />
          Data sharing with partners
        </label>
      </div>

      <div className="user-data-deletion">
        <h3>Delete Your Data</h3>
        <button type="button" onClick={() => requestDelete('activity')}>
          Delete activity data
        </button>
        <button type="button" onClick={() => requestDelete('preferences')}>
          Delete preferences
        </button>
        <button type="button" onClick={() => requestDelete('all')}>
          Delete all data
        </button>

        {pendingDelete && (
          <div
            className="delete-confirmation"
            role="alertdialog"
            aria-label="Confirm data deletion"
          >
            <p>
              This action cannot be undone. Type <strong>DELETE</strong> to
              confirm deletion of{' '}
              {pendingDelete === 'all' ? 'all user data' : pendingDelete}.
            </p>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              aria-label="Type DELETE to confirm"
              placeholder="DELETE"
            />
            <button
              type="button"
              onClick={confirmDelete}
              disabled={confirmText.trim().toUpperCase() !== 'DELETE'}
            >
              Confirm deletion
            </button>
            <button type="button" onClick={cancelDelete}>
              Cancel
            </button>
          </div>
        )}
      </div>

      {status && (
        <p className="user-data-status" role="status">
          {status}
        </p>
      )}
    </section>
  );
};

export default UserDataManagement;
