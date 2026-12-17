import React, { useState } from 'react';

export type NotificationFrequency = 'instant' | 'daily' | 'weekly' | 'never';
export type NotificationChannel = 'email' | 'sms' | 'push' | 'inApp';

export interface NotificationPreferences {
  enabled: boolean;
  frequency: NotificationFrequency;
  channels: NotificationChannel[];
  mentions: boolean;
  comments: boolean;
  assignments: boolean;
  marketing: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  frequency: 'instant',
  channels: ['email', 'inApp'],
  mentions: true,
  comments: true,
  assignments: true,
  marketing: false,
};

const FREQUENCY_OPTIONS: { value: NotificationFrequency; label: string }[] = [
  { value: 'instant', label: 'Instant' },
  { value: 'daily', label: 'Daily digest' },
  { value: 'weekly', label: 'Weekly digest' },
  { value: 'never', label: 'Never' },
];

const CHANNEL_OPTIONS: { value: NotificationChannel; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'push', label: 'Push' },
  { value: 'inApp', label: 'In-app' },
];

const TOGGLE_OPTIONS: { key: keyof Pick<NotificationPreferences, 'mentions' | 'comments' | 'assignments' | 'marketing'>; label: string }[] = [
  { key: 'mentions', label: 'Mentions' },
  { key: 'comments', label: 'Comments' },
  { key: 'assignments', label: 'Assignments' },
  { key: 'marketing', label: 'Marketing updates' },
];

export interface NotificationPreferencesProps {
  initialPreferences?: Partial<NotificationPreferences>;
  onChange?: (preferences: NotificationPreferences) => void;
}

export const NotificationPreferences: React.FC<NotificationPreferencesProps> = ({
  initialPreferences,
  onChange,
}) => {
  const [preferences, setPreferences] = useState<NotificationPreferences>({
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...initialPreferences,
  });

  const updatePreferences = (next: NotificationPreferences) => {
    setPreferences(next);
    onChange?.(next);
  };

  const handleToggle = (key: keyof NotificationPreferences) => {
    updatePreferences({ ...preferences, [key]: !preferences[key] });
  };

  const handleFrequencyChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    updatePreferences({
      ...preferences,
      frequency: event.target.value as NotificationFrequency,
    });
  };

  const handleChannelToggle = (channel: NotificationChannel) => {
    const channels = preferences.channels.includes(channel)
      ? preferences.channels.filter((c) => c !== channel)
      : [...preferences.channels, channel];
    updatePreferences({ ...preferences, channels });
  };

  return (
    <div className="notification-preferences">
      <h2>Notification Preferences</h2>

      <div className="notification-preferences__section">
        <label className="notification-preferences__toggle">
          <input
            type="checkbox"
            checked={preferences.enabled}
            onChange={() => handleToggle('enabled')}
            aria-label="Enable notifications"
          />
          <span>Enable notifications</span>
        </label>
      </div>

      <div className="notification-preferences__section">
        <h3>Notification types</h3>
        {TOGGLE_OPTIONS.map(({ key, label }) => (
          <label key={key} className="notification-preferences__toggle">
            <input
              type="checkbox"
              checked={preferences[key]}
              onChange={() => handleToggle(key)}
              aria-label={label}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>

      <div className="notification-preferences__section">
        <label htmlFor="notification-frequency">Frequency</label>
        <select
          id="notification-frequency"
          value={preferences.frequency}
          onChange={handleFrequencyChange}
          aria-label="Notification frequency"
        >
          {FREQUENCY_OPTIONS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="notification-preferences__section">
        <h3>Channels</h3>
        {CHANNEL_OPTIONS.map(({ value, label }) => (
          <label key={value} className="notification-preferences__channel">
            <input
              type="checkbox"
              checked={preferences.channels.includes(value)}
              onChange={() => handleChannelToggle(value)}
              aria-label={label}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </div>
  );
};

export default NotificationPreferences;
