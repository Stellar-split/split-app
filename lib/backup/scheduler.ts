export type PreferenceExportFormat = 'json' | 'csv';

export interface PreferenceBackup {
  id: string;
  createdAt: string;
  format: PreferenceExportFormat;
  checksum: string;
  encrypted: boolean;
  data: string;
}

export interface BackupSchedulerConfig {
  intervalMs?: number;
  format?: PreferenceExportFormat;
  encryptionKey?: string;
  getPreferences?: () => Record<string, unknown>;
  onBackup?: (backup: PreferenceBackup) => void | Promise<void>;
}

function serializePreferences(
  preferences: Record<string, unknown>,
  format: PreferenceExportFormat
): string {
  if (format === 'csv') {
    const header = 'key,value';
    const rows = Object.entries(preferences).map(([key, value]) => {
      const serialized = typeof value === 'string' ? value : JSON.stringify(value);
      const escaped = serialized.replace(/"/g, '""');
      return `${key},"${escaped}"`;
    });
    return [header, ...rows].join('\n');
  }
  return JSON.stringify(preferences, null, 2);
}

function computeChecksum(data: string): string {
  let hash = 0;
  for (let i = 0; i < data.length; i += 1) {
    hash = (hash << 5) - hash + data.charCodeAt(i);
    hash |= 0;
  }
  return `chk_${Math.abs(hash).toString(16)}`;
}

function encryptData(data: string, key: string): string {
  let result = '';
  for (let i = 0; i < data.length; i += 1) {
    const charCode = data.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(charCode);
  }
  return Buffer.from(result, 'binary').toString('base64');
}

function decryptData(data: string, key: string): string {
  const binary = Buffer.from(data, 'base64').toString('binary');
  let result = '';
  for (let i = 0; i < binary.length; i += 1) {
    const charCode = binary.charCodeAt(i) ^ key.charCodeAt(i % key.length);
    result += String.fromCharCode(charCode);
  }
  return result;
}

export function exportPreferences(
  preferences: Record<string, unknown>,
  format: PreferenceExportFormat = 'json'
): string {
  return serializePreferences(preferences, format);
}

export function createPreferenceBackup(
  preferences: Record<string, unknown>,
  options: { format?: PreferenceExportFormat; encryptionKey?: string } = {}
): PreferenceBackup {
  const format = options.format ?? 'json';
  const serialized = serializePreferences(preferences, format);
  const checksum = computeChecksum(serialized);
  const encrypted = Boolean(options.encryptionKey);
  const data = encrypted
    ? encryptData(serialized, options.encryptionKey as string)
    : serialized;

  return {
    id: `backup_${Date.now()}`,
    createdAt: new Date().toISOString(),
    format,
    checksum,
    encrypted,
    data,
  };
}

export function verifyPreferenceBackup(
  backup: PreferenceBackup,
  encryptionKey?: string
): boolean {
  try {
    const serialized = backup.encrypted
      ? decryptData(backup.data, encryptionKey ?? '')
      : backup.data;
    return computeChecksum(serialized) === backup.checksum;
  } catch {
    return false;
  }
}

export function restorePreferences(
  backup: PreferenceBackup,
  encryptionKey?: string
): Record<string, unknown> {
  if (!verifyPreferenceBackup(backup, encryptionKey)) {
    throw new Error('Backup verification failed');
  }

  const serialized = backup.encrypted
    ? decryptData(backup.data, encryptionKey ?? '')
    : backup.data;

  if (backup.format === 'csv') {
    const lines = serialized.split('\n').slice(1);
    const restored: Record<string, unknown> = {};
    for (const line of lines) {
      const separatorIndex = line.indexOf(',');
      if (separatorIndex === -1) continue;
      const key = line.slice(0, separatorIndex);
      const rawValue = line.slice(separatorIndex + 1).replace(/^"|"$/g, '').replace(/""/g, '"');
      try {
        restored[key] = JSON.parse(rawValue);
      } catch {
        restored[key] = rawValue;
      }
    }
    return restored;
  }

  return JSON.parse(serialized) as Record<string, unknown>;
}

export async function registerBackupScheduler(config: BackupSchedulerConfig): Promise<void> {
  const intervalMs = config.intervalMs ?? 60 * 60 * 1000;
  const format = config.format ?? 'json';

  const runBackup = async () => {
    if (!config.getPreferences) return;
    const preferences = config.getPreferences();
    const backup = createPreferenceBackup(preferences, {
      format,
      encryptionKey: config.encryptionKey,
    });
    if (config.onBackup) {
      await config.onBackup(backup);
    }
  };

  await runBackup();
  setInterval(() => {
    void runBackup();
  }, intervalMs);
}
