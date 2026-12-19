'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

type UserData = {
  profile: { name: string; email: string; joinedAt: string };
  preferences: Record<string, unknown>;
  activity: { id: string; action: string; timestamp: string }[];
};

type PrivacySettings = {
  analytics: boolean;
  personalizedAds: boolean;
  dataSharing: boolean;
};

const DEFAULT_PRIVACY: PrivacySettings = {
  analytics: true,
  personalizedAds: false,
  dataSharing: false,
};

const PRIVACY_STORAGE_KEY = 'privacy-settings';

export default function PrivacySettingsPage() {
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings>(DEFAULT_PRIVACY);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch('/api/user/data');
        if (!res.ok) throw new Error('Failed to load user data');
        const data: UserData = await res.json();
        if (!cancelled) setUserData(data);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load user data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    try {
      const stored = window.localStorage.getItem(PRIVACY_STORAGE_KEY);
      if (stored) setPrivacy({ ...DEFAULT_PRIVACY, ...JSON.parse(stored) });
    } catch {
      // ignore malformed stored settings
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const updatePrivacy = useCallback((key: keyof PrivacySettings, value: boolean) => {
    setPrivacy((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(PRIVACY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage failures
      }
      return next;
    });
  }, []);

  const handleDownload = useCallback(() => {
    if (!userData) return;
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), ...userData }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'user-data.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatus('Your data download has started.');
  }, [userData]);

  const handleDelete = useCallback(async () => {
    if (deleteInput.trim().toUpperCase() !== 'DELETE') return;
    try {
      const res = await fetch('/api/user/data', { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete user data');
      setUserData(null);
      setConfirmDelete(false);
      setDeleteInput('');
      setStatus('Your account data has been deleted.');
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Failed to delete user data');
    }
  }, [deleteInput]);

  const activityPreview = useMemo(() => userData?.activity.slice(0, 10) ?? [], [userData]);

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p role="status">Loading your data…</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-6">
        <p role="alert">{error}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl space-y-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Privacy &amp; Data</h1>
        <p className="text-sm text-gray-600">Manage your personal data and privacy preferences.</p>
      </header>

      {status && (
        <p role="status" className="rounded bg-blue-50 p-3 text-sm text-blue-800">
          {status}
        </p>
      )}

      <section aria-labelledby="data-display-heading" className="space-y-4">
        <h2 id="data-display-heading" className="text-lg font-medium">
          Your Data
        </h2>
        {userData ? (
          <div className="space-y-4 rounded border p-4">
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="font-medium">Name</dt>
              <dd>{userData.profile.name}</dd>
              <dt className="font-medium">Email</dt>
              <dd>{userData.profile.email}</dd>
              <dt className="font-medium">Member since</dt>
              <dd>{new Date(userData.profile.joinedAt).toLocaleDateString()}</dd>
            </dl>
            <div>
              <h3 className="text-sm font-medium">Preferences</h3>
              <pre className="mt-1 overflow-x-auto rounded bg-gray-50 p-2 text-xs">
                {JSON.stringify(userData.preferences, null, 2)}
              </pre>
            </div>
            <div>
              <h3 className="text-sm font-medium">Recent Activity</h3>
              {activityPreview.length > 0 ? (
                <ul className="mt-1 space-y-1 text-sm">
                  {activityPreview.map((item) => (
                    <li key={item.id}>
                      {item.action} — {new Date(item.timestamp).toLocaleString()}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-500">No recent activity.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-500">No data available.</p>
        )}
      </section>

      <section aria-labelledby="download-heading" className="space-y-2">
        <h2 id="download-heading" className="text-lg font-medium">
          Download Your Data
        </h2>
        <p className="text-sm text-gray-600">
          Export a copy of your personal data in JSON format.
        </p>
        <button
          type="button"
          onClick={handleDownload}
          disabled={!userData}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Download Data
        </button>
      </section>

      <section aria-labelledby="privacy-heading" className="space-y-3">
        <h2 id="privacy-heading" className="text-lg font-medium">
          Privacy Controls
        </h2>
        <label className="flex items-center justify-between text-sm">
          <span>Allow analytics</span>
          <input
            type="checkbox"
            checked={privacy.analytics}
            onChange={(e) => updatePrivacy('analytics', e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between text-sm">
          <span>Personalized ads</span>
          <input
            type="checkbox"
            checked={privacy.personalizedAds}
            onChange={(e) => updatePrivacy('personalizedAds', e.target.checked)}
          />
        </label>
        <label className="flex items-center justify-between text-sm">
          <span>Share data with partners</span>
          <input
            type="checkbox"
            checked={privacy.dataSharing}
            onChange={(e) => updatePrivacy('dataSharing', e.target.checked)}
          />
        </label>
      </section>

      <section aria-labelledby="delete-heading" className="space-y-3">
        <h2 id="delete-heading" className="text-lg font-medium text-red-700">
          Delete Your Data
        </h2>
        <p className="text-sm text-gray-600">
          Permanently delete your account and all associated data. This action cannot be undone.
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={!userData}
            className="rounded border border-red-600 px-4 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
          >
            Delete My Data
          </button>
        ) : (
          <div className="space-y-2 rounded border border-red-300 bg-red-50 p-4">
            <p className="text-sm text-red-800">
              Type <strong>DELETE</strong> to confirm permanent deletion.
            </p>
            <input
              type="text"
              value={deleteInput}
              onChange={(e) => setDeleteInput(e.target.value)}
              aria-label="Type DELETE to confirm"
              className="w-full rounded border px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleteInput.trim().toUpperCase() !== 'DELETE'}
                className="rounded bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Confirm Deletion
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  setDeleteInput('');
                }}
                className="rounded border px-4 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
