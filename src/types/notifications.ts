export type NotificationChannel = 'email' | 'sms' | 'push' | 'inApp';

export type NotificationFrequency = 'instant' | 'daily' | 'weekly' | 'never';

export interface NotificationPreference {
  id: string;
  label: string;
  description?: string;
  enabled: boolean;
  channels: NotificationChannel[];
  frequency: NotificationFrequency;
}

export interface NotificationPreferences {
  preferences: NotificationPreference[];
  updatedAt?: string;
}

export const NOTIFICATION_CHANNELS: NotificationChannel[] = [
  'email',
  'sms',
  'push',
  'inApp',
];

export const NOTIFICATION_FREQUENCIES: NotificationFrequency[] = [
  'instant',
  'daily',
  'weekly',
  'never',
];

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreference[] = [
  {
    id: 'mentions',
    label: 'Mentions',
    description: 'Notify me when someone mentions me',
    enabled: true,
    channels: ['email', 'inApp'],
    frequency: 'instant',
  },
  {
    id: 'comments',
    label: 'Comments',
    description: 'Notify me about new comments on my items',
    enabled: true,
    channels: ['inApp'],
    frequency: 'daily',
  },
  {
    id: 'updates',
    label: 'Product updates',
    description: 'News and announcements about the product',
    enabled: false,
    channels: ['email'],
    frequency: 'weekly',
  },
];
