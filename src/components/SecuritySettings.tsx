import React, { useCallback, useEffect, useState } from 'react';
import {
  authenticateWithBiometrics,
  disableBiometrics,
  enableBiometrics,
  getBiometricAvailability,
  type BiometricAvailability,
} from '../lib/biometricAuth';

export interface SecuritySettingsProps {
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void> | void;
  onToggle2FA?: (enabled: boolean) => Promise<void> | void;
  onRevokeSession?: (sessionId: string) => Promise<void> | void;
  onRemoveDevice?: (deviceId: string) => Promise<void> | void;
  onToggleBiometrics?: (enabled: boolean) => Promise<void> | void;
  initialTwoFactorEnabled?: boolean;
  initialBiometricsEnabled?: boolean;
  initialSessions?: SessionInfo[];
  initialDevices?: DeviceInfo[];
}

export interface SessionInfo {
  id: string;
  device: string;
  location?: string;
  lastActive: string;
  current?: boolean;
}

export interface DeviceInfo {
  id: string;
  name: string;
  type?: string;
  lastSeen?: string;
  trusted?: boolean;
}

const DEFAULT_SESSIONS: SessionInfo[] = [];
const DEFAULT_DEVICES: DeviceInfo[] = [];

export const SecuritySettings: React.FC<SecuritySettingsProps> = ({
  onChangePassword,
  onToggle2FA,
  onRevokeSession,
  onRemoveDevice,
  onToggleBiometrics,
  initialTwoFactorEnabled = false,
  initialBiometricsEnabled = false,
  initialSessions = DEFAULT_SESSIONS,
  initialDevices = DEFAULT_DEVICES,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);

  const [twoFactorEnabled, setTwoFactorEnabled] = useState(initialTwoFactorEnabled);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  const [sessions, setSessions] = useState<SessionInfo[]>(initialSessions);
  const [devices, setDevices] = useState<DeviceInfo[]>(initialDevices);

  const [biometricsEnabled, setBiometricsEnabled] = useState(initialBiometricsEnabled);
  const [biometricAvailability, setBiometricAvailability] = useState<BiometricAvailability | null>(null);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<string | null>(null);
  const [biometricBusy, setBiometricBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      try {
        const availability = await getBiometricAvailability();
        if (!cancelled) {
          setBiometricAvailability(availability);
        }
      } catch {
        if (!cancelled) {
          setBiometricAvailability({
            available: false,
            fingerprint: false,
            face: false,
            reason: 'Unable to determine biometric support on this device.',
          });
        }
      }
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleBiometrics = useCallback(async () => {
    setBiometricError(null);
    setBiometricStatus(null);

    if (!biometricAvailability?.available) {
      setBiometricError(
        biometricAvailability?.reason ?? 'Biometric authentication is not available on this device.',
      );
      return;
    }

    const next = !biometricsEnabled;
    setBiometricBusy(true);
    try {
      if (next) {
        const result = await authenticateWithBiometrics();
        if (!result.success) {
          setBiometricError(result.error ?? 'Biometric verification failed.');
          return;
        }
        await enableBiometrics();
      } else {
        await disableBiometrics();
      }
      await onToggleBiometrics?.(next);
      setBiometricsEnabled(next);
      setBiometricStatus(
        next ? 'Biometric unlock enabled.' : 'Biometric unlock disabled.',
      );
    } catch (err) {
      setBiometricError(
        err instanceof Error ? err.message : 'Failed to update biometric authentication.',
      );
    } finally {
      setBiometricBusy(false);
    }
  }, [biometricAvailability, biometricsEnabled, onToggleBiometrics]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (!currentPassword || !newPassword) {
      setPasswordError('Please fill in all password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters.');
      return;
    }

    try {
      await onChangePassword?.(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(true);
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleToggle2FA = async () => {
    setTwoFactorError(null);
    const next = !twoFactorEnabled;
    try {
      await onToggle2FA?.(next);
      setTwoFactorEnabled(next);
    } catch (err) {
      setTwoFactorError(err instanceof Error ? err.message : 'Failed to update 2FA.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await onRevokeSession?.(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      // keep session on failure
    }
  };

  const handleRemoveDevice = async (deviceId: string) => {
    try {
      await onRemoveDevice?.(deviceId);
      setDevices((prev) => prev.filter((d) => d.id !== deviceId));
    } catch {
      // keep device on failure
    }
  };

  return (
    <div className="security-settings">
      <section aria-labelledby="password-heading">
        <h2 id="password-heading">Password</h2>
        <form onSubmit={handlePasswordSubmit}>
          <label>
            Current password
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
          <label>
            New password
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </label>
          {passwordError && <p role="alert">{passwordError}</p>}
          {passwordSuccess && <p role="status">Password updated successfully.</p>}
          <button type="submit">Update password</button>
        </form>
      </section>

      <section aria-labelledby="two-factor-heading">
        <h2 id="two-factor-heading">Two-factor authentication</h2>
        <p>
          Two-factor authentication is currently{' '}
          <strong>{twoFactorEnabled ? 'enabled' : 'disabled'}</strong>.
        </p>
        {twoFactorError && <p role="alert">{twoFactorError}</p>}
        <button type="button" onClick={handleToggle2FA}>
          {twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
        </button>
      </section>

      <section aria-labelledby="biometric-heading">
        <h2 id="biometric-heading">Biometric authentication</h2>
        {biometricAvailability === null ? (
          <p>Checking biometric support…</p>
        ) : biometricAvailability.available ? (
          <>
            <p>
              Biometric unlock is currently{' '}
              <strong>{biometricsEnabled ? 'enabled' : 'disabled'}</strong>.
            </p>
            <ul>
              <li>Fingerprint: {biometricAvailability.fingerprint ? 'available' : 'unavailable'}</li>
              <li>Face recognition: {biometricAvailability.face ? 'available' : 'unavailable'}</li>
            </ul>
          </>
        ) : (
          <p>
            Biometric authentication is not available on this device.
            {biometricAvailability.reason ? ` ${biometricAvailability.reason}` : ''}
          </p>
        )}
        {biometricError && <p role="alert">{biometricError}</p>}
        {biometricStatus && <p role="status">{biometricStatus}</p>}
        <button
          type="button"
          onClick={handleToggleBiometrics}
          disabled={biometricBusy || !biometricAvailability?.available}
        >
          {biometricsEnabled ? 'Disable biometric unlock' : 'Enable biometric unlock'}
        </button>
        <p>
          If biometric verification is unavailable, you can still sign in using your password or
          device PIN as a fallback.
        </p>
      </section>

      <section aria-labelledby="sessions-heading">
        <h2 id="sessions-heading">Active sessions</h2>
        {sessions.length === 0 ? (
          <p>No active sessions.</p>
        ) : (
          <ul>
            {sessions.map((session) => (
              <li key={session.id}>
                <span>{session.device}</span>
                {session.location && <span> — {session.location}</span>}
                <span> — last active {session.lastActive}</span>
                {session.current ? (
                  <span> (current)</span>
                ) : (
                  <button type="button" onClick={() => handleRevokeSession(session.id)}>
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="devices-heading">
        <h2 id="devices-heading">Devices</h2>
        {devices.length === 0 ? (
          <p>No devices registered.</p>
        ) : (
          <ul>
            {devices.map((device) => (
              <li key={device.id}>
                <span>{device.name}</span>
                {device.type && <span> ({device.type})</span>}
                {device.lastSeen && <span> — last seen {device.lastSeen}</span>}
                {device.trusted && <span> — trusted</span>}
                <button type="button" onClick={() => handleRemoveDevice(device.id)}>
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
