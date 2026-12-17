export type PreferenceExportFormat = 'json' | 'base64';

export interface PreferenceBackup {
  version: number;
  createdAt: string;
  checksum: string;
  payload: string;
  format: PreferenceExportFormat;
}

export interface RestoreResult {
  success: boolean;
  preferences?: Record<string, unknown>;
  error?: string;
}

const BACKUP_VERSION = 1;

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`);
  return `{${entries.join(',')}}`;
}

function computeChecksum(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function encodeBase64(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'utf8').toString('base64');
  }
  return btoa(unescape(encodeURIComponent(input)));
}

function decodeBase64(input: string): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(input, 'base64').toString('utf8');
  }
  return decodeURIComponent(escape(atob(input)));
}

export function exportPreferences(
  preferences: Record<string, unknown>,
  format: PreferenceExportFormat = 'json',
): string {
  const serialized = stableStringify(preferences);
  if (format === 'base64') {
    return encodeBase64(serialized);
  }
  return serialized;
}

export function createPreferenceBackup(
  preferences: Record<string, unknown>,
  format: PreferenceExportFormat = 'json',
): PreferenceBackup {
  const serialized = stableStringify(preferences);
  const payload = format === 'base64' ? encodeBase64(serialized) : serialized;
  return {
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    checksum: computeChecksum(serialized),
    payload,
    format,
  };
}

export function verifyPreferenceBackup(backup: PreferenceBackup): boolean {
  if (!backup || typeof backup.payload !== 'string' || typeof backup.checksum !== 'string') {
    return false;
  }
  try {
    const serialized = backup.format === 'base64' ? decodeBase64(backup.payload) : backup.payload;
    return computeChecksum(serialized) === backup.checksum;
  } catch {
    return false;
  }
}

export function restorePreferences(backup: PreferenceBackup): RestoreResult {
  if (!verifyPreferenceBackup(backup)) {
    return { success: false, error: 'Backup verification failed' };
  }
  try {
    const serialized = backup.format === 'base64' ? decodeBase64(backup.payload) : backup.payload;
    const preferences = JSON.parse(serialized) as Record<string, unknown>;
    if (preferences === null || typeof preferences !== 'object' || Array.isArray(preferences)) {
      return { success: false, error: 'Invalid preferences payload' };
    }
    return { success: true, preferences };
  } catch {
    return { success: false, error: 'Failed to parse backup payload' };
  }
}

export async function notifyBackupFailure(data: any): Promise<void> {}
