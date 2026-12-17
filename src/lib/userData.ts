export interface UserData {
  profile: {
    id: string;
    name: string;
    email: string;
    createdAt: string;
  };
  preferences: Record<string, unknown>;
  activity: Array<{
    id: string;
    action: string;
    timestamp: string;
  }>;
}

export interface PrivacySettings {
  analyticsEnabled: boolean;
  personalizedAds: boolean;
  dataSharing: boolean;
  marketingEmails: boolean;
}

export interface DownloadOptions {
  format: 'json' | 'csv';
  includeActivity: boolean;
  includePreferences: boolean;
}

export interface DeletionOptions {
  deleteProfile: boolean;
  deletePreferences: boolean;
  deleteActivity: boolean;
  reason?: string;
}

export interface DeletionResult {
  success: boolean;
  deleted: string[];
  message: string;
}

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  analyticsEnabled: false,
  personalizedAds: false,
  dataSharing: false,
  marketingEmails: false,
};

export function getUserData(userId: string): UserData {
  return {
    profile: {
      id: userId,
      name: 'User ' + userId,
      email: userId + '@example.com',
      createdAt: new Date().toISOString(),
    },
    preferences: {},
    activity: [],
  };
}

export function getPrivacySettings(): PrivacySettings {
  return { ...DEFAULT_PRIVACY_SETTINGS };
}

export function updatePrivacySettings(
  settings: Partial<PrivacySettings>
): PrivacySettings {
  return { ...DEFAULT_PRIVACY_SETTINGS, ...settings };
}

export function downloadUserData(
  data: UserData,
  options: DownloadOptions = {
    format: 'json',
    includeActivity: true,
    includePreferences: true,
  }
): string {
  const exportData: Record<string, unknown> = {
    profile: data.profile,
  };

  if (options.includePreferences) {
    exportData.preferences = data.preferences;
  }

  if (options.includeActivity) {
    exportData.activity = data.activity;
  }

  if (options.format === 'csv') {
    const rows: string[] = ['field,value'];
    rows.push(`id,${data.profile.id}`);
    rows.push(`name,${data.profile.name}`);
    rows.push(`email,${data.profile.email}`);
    rows.push(`createdAt,${data.profile.createdAt}`);
    return rows.join('\n');
  }

  return JSON.stringify(exportData, null, 2);
}

export function deleteUserData(
  options: DeletionOptions,
  confirmation: string
): DeletionResult {
  const deleted: string[] = [];

  if (confirmation !== 'DELETE') {
    return {
      success: false,
      deleted,
      message: 'Confirmation text must be "DELETE" to proceed.',
    };
  }

  if (!options.deleteProfile && !options.deletePreferences && !options.deleteActivity) {
    return {
      success: false,
      deleted,
      message: 'No data categories selected for deletion.',
    };
  }

  if (options.deleteProfile) deleted.push('profile');
  if (options.deletePreferences) deleted.push('preferences');
  if (options.deleteActivity) deleted.push('activity');

  return {
    success: true,
    deleted,
    message: `Deleted: ${deleted.join(', ')}`,
  };
}
