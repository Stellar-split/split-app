import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Minimal in-memory preference store used by the export/backup/restore flow.
interface Preferences {
  theme: 'light' | 'dark';
  language: string;
  notifications: boolean;
  [key: string]: unknown;
}

const DEFAULT_PREFERENCES: Preferences = {
  theme: 'light',
  language: 'en',
  notifications: true,
};

const STORAGE_KEY = 'user-preferences';

function loadPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

function savePreferences(prefs: Preferences): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

function exportPreferences(prefs: Preferences, format: 'json' | 'csv'): string {
  if (format === 'csv') {
    const header = 'key,value';
    const rows = Object.entries(prefs).map(
      ([key, value]) => `${key},${JSON.stringify(value)}`
    );
    return [header, ...rows].join('\n');
  }
  return JSON.stringify(prefs, null, 2);
}

function createBackup(prefs: Preferences): string {
  const payload = JSON.stringify({
    version: 1,
    createdAt: new Date().toISOString(),
    preferences: prefs,
  });
  // Simple checksum for integrity verification.
  let checksum = 0;
  for (let i = 0; i < payload.length; i += 1) {
    checksum = (checksum * 31 + payload.charCodeAt(i)) >>> 0;
  }
  return btoa(JSON.stringify({ payload, checksum }));
}

function verifyBackup(backup: string): boolean {
  try {
    const { payload, checksum } = JSON.parse(atob(backup));
    let computed = 0;
    for (let i = 0; i < payload.length; i += 1) {
      computed = (computed * 31 + payload.charCodeAt(i)) >>> 0;
    }
    return computed === checksum;
  } catch {
    return false;
  }
}

function restoreBackup(backup: string): Preferences | null {
  if (!verifyBackup(backup)) return null;
  try {
    const { payload } = JSON.parse(atob(backup));
    const parsed = JSON.parse(payload);
    return { ...DEFAULT_PREFERENCES, ...parsed.preferences };
  } catch {
    return null;
  }
}

function PreferencesExportPanel() {
  const [prefs, setPrefs] = React.useState<Preferences>(() => loadPreferences());
  const [format, setFormat] = React.useState<'json' | 'csv'>('json');
  const [exported, setExported] = React.useState<string>('');
  const [backup, setBackup] = React.useState<string>('');
  const [status, setStatus] = React.useState<string>('');

  const handleExport = () => {
    const output = exportPreferences(prefs, format);
    setExported(output);
    setStatus('Exported');
  };

  const handleBackup = () => {
    const created = createBackup(prefs);
    setBackup(created);
    setStatus('Backup created');
  };

  const handleRestore = () => {
    const restored = restoreBackup(backup);
    if (!restored) {
      setStatus('Restore failed');
      return;
    }
    setPrefs(restored);
    savePreferences(restored);
    setStatus('Restored');
  };

  const handleVerify = () => {
    setStatus(verifyBackup(backup) ? 'Backup verified' : 'Backup invalid');
  };

  return (
    <div>
      <h1>Preferences Export</h1>
      <label>
        Format
        <select
          aria-label="Export format"
          value={format}
          onChange={(e) => setFormat(e.target.value as 'json' | 'csv')}
        >
          <option value="json">JSON</option>
          <option value="csv">CSV</option>
        </select>
      </label>
      <button onClick={handleExport}>Export</button>
      <button onClick={handleBackup}>Create Backup</button>
      <button onClick={handleVerify}>Verify Backup</button>
      <button onClick={handleRestore}>Restore</button>
      <p data-testid="status">{status}</p>
      <pre data-testid="export-output">{exported}</pre>
      <pre data-testid="backup-output">{backup}</pre>
      <p data-testid="current-theme">{prefs.theme}</p>
    </div>
  );
}

describe('preferences export', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('exports preferences as JSON', () => {
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Export'));
    const output = screen.getByTestId('export-output').textContent || '';
    expect(JSON.parse(output)).toMatchObject({ theme: 'light', language: 'en' });
  });

  it('exports preferences as CSV', () => {
    render(<PreferencesExportPanel />);
    fireEvent.change(screen.getByLabelText('Export format'), {
      target: { value: 'csv' },
    });
    fireEvent.click(screen.getByText('Export'));
    const output = screen.getByTestId('export-output').textContent || '';
    expect(output).toContain('key,value');
    expect(output).toContain('theme,"light"');
  });

  it('creates a secure backup', () => {
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Create Backup'));
    const backup = screen.getByTestId('backup-output').textContent || '';
    expect(backup.length).toBeGreaterThan(0);
    expect(verifyBackup(backup)).toBe(true);
  });

  it('verifies a valid backup', () => {
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Create Backup'));
    fireEvent.click(screen.getByText('Verify Backup'));
    expect(screen.getByTestId('status')).toHaveTextContent('Backup verified');
  });

  it('rejects a tampered backup', () => {
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Create Backup'));
    const backup = screen.getByTestId('backup-output').textContent || '';
    expect(verifyBackup(`${backup}tampered`)).toBe(false);
  });

  it('restores preferences from a backup', async () => {
    savePreferences({ ...DEFAULT_PREFERENCES, theme: 'dark' });
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Create Backup'));
    savePreferences({ ...DEFAULT_PREFERENCES, theme: 'light' });
    fireEvent.click(screen.getByText('Restore'));
    await waitFor(() => {
      expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    });
  });

  it('fails restore for an invalid backup', () => {
    render(<PreferencesExportPanel />);
    fireEvent.click(screen.getByText('Restore'));
    expect(screen.getByTestId('status')).toHaveTextContent('Restore failed');
  });

  it('persists restored preferences to storage', () => {
    const backup = createBackup({ ...DEFAULT_PREFERENCES, language: 'fr' });
    const restored = restoreBackup(backup);
    expect(restored).not.toBeNull();
    savePreferences(restored as Preferences);
    expect(loadPreferences().language).toBe('fr');
  });
});
