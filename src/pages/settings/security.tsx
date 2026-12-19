import React, { useCallback, useEffect, useMemo, useState } from 'react';

export interface SecuritySession {
  id: string;
  device: string;
  location: string;
  ipAddress: string;
  lastActive: string;
  current: boolean;
}

export interface SecurityDevice {
  id: string;
  name: string;
  type: 'desktop' | 'mobile' | 'tablet' | 'other';
  lastSeen: string;
  trusted: boolean;
}

export interface SecuritySettingsProps {
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void> | void;
  onToggleTwoFactor?: (enabled: boolean) => Promise<void> | void;
  onRevokeSession?: (sessionId: string) => Promise<void> | void;
  onRevokeAllSessions?: () => Promise<void> | void;
  onRemoveDevice?: (deviceId: string) => Promise<void> | void;
  onToggleTrustDevice?: (deviceId: string, trusted: boolean) => Promise<void> | void;
  initialSessions?: SecuritySession[];
  initialDevices?: SecurityDevice[];
  twoFactorEnabled?: boolean;
}

const DEFAULT_SESSIONS: SecuritySession[] = [];
const DEFAULT_DEVICES: SecurityDevice[] = [];

export const SecuritySettings: React.FC<SecuritySettingsProps> = ({
  onChangePassword,
  onToggleTwoFactor,
  onRevokeSession,
  onRevokeAllSessions,
  onRemoveDevice,
  onToggleTrustDevice,
  initialSessions = DEFAULT_SESSIONS,
  initialDevices = DEFAULT_DEVICES,
  twoFactorEnabled = false,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const [isTwoFactorEnabled, setIsTwoFactorEnabled] = useState(twoFactorEnabled);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [isUpdatingTwoFactor, setIsUpdatingTwoFactor] = useState(false);

  const [sessions, setSessions] = useState<SecuritySession[]>(initialSessions);
  const [devices, setDevices] = useState<SecurityDevice[]>(initialDevices);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [deviceError, setDeviceError] = useState<string | null>(null);

  useEffect(() => {
    setSessions(initialSessions);
  }, [initialSessions]);

  useEffect(() => {
    setDevices(initialDevices);
  }, [initialDevices]);

  useEffect(() => {
    setIsTwoFactorEnabled(twoFactorEnabled);
  }, [twoFactorEnabled]);

  const passwordValidationError = useMemo(() => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return 'Please fill in all password fields.';
    }
    if (newPassword.length < 8) {
      return 'New password must be at least 8 characters.';
    }
    if (newPassword !== confirmPassword) {
      return 'New passwords do not match.';
    }
    return null;
  }, [currentPassword, newPassword, confirmPassword]);

  const handlePasswordSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setPasswordSuccess(false);
      const validationError = passwordValidationError;
      if (validationError) {
        setPasswordError(validationError);
        return;
      }
      setPasswordError(null);
      setIsSavingPassword(true);
      try {
        await onChangePassword?.(currentPassword, newPassword);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPasswordSuccess(true);
      } catch (error) {
        setPasswordError(
          error instanceof Error ? error.message : 'Failed to update password.'
        );
      } finally {
        setIsSavingPassword(false);
      }
    },
    [currentPassword, newPassword, passwordValidationError, onChangePassword]
  );

  const handleToggleTwoFactor = useCallback(async () => {
    const nextValue = !isTwoFactorEnabled;
    setTwoFactorError(null);
    setIsUpdatingTwoFactor(true);
    try {
      await onToggleTwoFactor?.(nextValue);
      setIsTwoFactorEnabled(nextValue);
    } catch (error) {
      setTwoFactorError(
        error instanceof Error ? error.message : 'Failed to update two-factor authentication.'
      );
    } finally {
      setIsUpdatingTwoFactor(false);
    }
  }, [isTwoFactorEnabled, onToggleTwoFactor]);

  const handleRevokeSession = useCallback(
    async (sessionId: string) => {
      setSessionError(null);
      try {
        await onRevokeSession?.(sessionId);
        setSessions((prev) => prev.filter((session) => session.id !== sessionId));
      } catch (error) {
        setSessionError(
          error instanceof Error ? error.message : 'Failed to revoke session.'
        );
      }
    },
    [onRevokeSession]
  );

  const handleRevokeAllSessions = useCallback(async () => {
    setSessionError(null);
    try {
      await onRevokeAllSessions?.();
      setSessions((prev) => prev.filter((session) => session.current));
    } catch (error) {
      setSessionError(
        error instanceof Error ? error.message : 'Failed to revoke sessions.'
      );
    }
  }, [onRevokeAllSessions]);

  const handleRemoveDevice = useCallback(
    async (deviceId: string) => {
      setDeviceError(null);
      try {
        await onRemoveDevice?.(deviceId);
        setDevices((prev) => prev.filter((device) => device.id !== deviceId));
      } catch (error) {
        setDeviceError(
          error instanceof Error ? error.message : 'Failed to remove device.'
        );
      }
    },
    [onRemoveDevice]
  );

  const handleToggleTrustDevice = useCallback(
    async (deviceId: string, trusted: boolean) => {
      setDeviceError(null);
      try {
        await onToggleTrustDevice?.(deviceId, trusted);
        setDevices((prev) =>
          prev.map((device) =>
            device.id === deviceId ? { ...device, trusted } : device
          )
        );
      } catch (error) {
        setDeviceError(
          error instanceof Error ? error.message : 'Failed to update device.'
        );
      }
    },
    [onToggleTrustDevice]
  );

  return (
    <div className="security-settings">
      <section aria-labelledby="password-heading">
        <h2 id="password-heading">Password</h2>
        <form onSubmit={handlePasswordSubmit} noValidate>
          <label htmlFor="current-password">Current password</label>
          <input
            id="current-password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
          <label htmlFor="confirm-password">Confirm new password</label>
          <input
            id="confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
          {passwordError && (
            <p role="alert" className="error">
              {passwordError}
            </p>
          )}
          {passwordSuccess && (
            <p role="status" className="success">
              Password updated successfully.
            </p>
          )}
          <button type="submit" disabled={isSavingPassword}>
            {isSavingPassword ? 'Updating...' : 'Update password'}
          </button>
        </form>
      </section>

      <section aria-labelledby="two-factor-heading">
        <h2 id="two-factor-heading">Two-factor authentication</h2>
        <p>
          {isTwoFactorEnabled
            ? 'Two-factor authentication is enabled.'
            : 'Two-factor authentication is disabled.'}
        </p>
        {twoFactorError && (
          <p role="alert" className="error">
            {twoFactorError}
          </p>
        )}
        <button
          type="button"
          onClick={handleToggleTwoFactor}
          disabled={isUpdatingTwoFactor}
        >
          {isTwoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
        </button>
      </section>

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">Active sessions</h2>
        {sessionError && (
          <p role="alert" className="error">
            {sessionError}
          </p>
        )}
        {sessions.length === 0 ? (
          <p>No active sessions.</p>
        ) : (
          <ul>
            {sessions.map((session) => (
              <li key={session.id}>
                <span>{session.device}</span>
                <span>{session.location}</span>
                <span>{session.ipAddress}</span>
                <span>{session.lastActive}</span>
                {session.current ? (
                  <span>Current session</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(session.id)}
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={handleRevokeAllSessions}>
          Revoke all other sessions
        </button>
      </section>

      <section aria-labelledby="devices-heading">
        <h2 id="devices-heading">Devices</h2>
        {deviceError && (
          <p role="alert" className="error">
            {deviceError}
          </p>
        )}
        {devices.length === 0 ? (
          <p>No devices.</p>
        ) : (
          <ul>
            {devices.map((device) => (
              <li key={device.id}>
                <span>{device.name}</span>
                <span>{device.type}</span>
                <span>{device.lastSeen}</span>
                <label>
                  <input
                    type="checkbox"
                    checked={device.trusted}
                    onChange={(e) =>
                      handleToggleTrustDevice(device.id, e.target.checked)
                    }
                  />
                  Trusted
                </label>
                <button
                  type="button"
                  onClick={() => handleRemoveDevice(device.id)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default SecuritySettings;
