"use client";

import React, { useState } from "react";
import { Settings, Shield, Bell, Sliders, CheckCircle2, AlertCircle } from "lucide-react";
import Button from "@/components/Button";

export type SettingsTab = "overview" | "preferences" | "security" | "notifications";

export interface AccountPreferences {
  currency: "USD" | "EUR" | "GBP" | "BRL";
  language: "en" | "es" | "fr" | "pt";
  theme: "system" | "dark" | "light";
  compactView: boolean;
}

export interface SecuritySettingsState {
  twoFactorEnabled: boolean;
  sessionTimeoutMinutes: number;
  loginAlerts: boolean;
}

export interface NotificationSettingsState {
  emailNotifications: boolean;
  pushNotifications: boolean;
  paymentAlerts: boolean;
  weeklyDigest: boolean;
}

export interface AccountSettingsData {
  email: string;
  accountName: string;
  preferences: AccountPreferences;
  security: SecuritySettingsState;
  notifications: NotificationSettingsState;
}

export interface AccountSettingsProps {
  initialData?: Partial<AccountSettingsData>;
  initialTab?: SettingsTab;
  onSavePreferences?: (prefs: AccountPreferences) => Promise<void> | void;
  onSaveSecurity?: (security: SecuritySettingsState) => Promise<void> | void;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void> | void;
  onSaveNotifications?: (notifications: NotificationSettingsState) => Promise<void> | void;
}

const DEFAULT_DATA: AccountSettingsData = {
  email: "user@stellarsplit.app",
  accountName: "Stellar User",
  preferences: {
    currency: "USD",
    language: "en",
    theme: "dark",
    compactView: false,
  },
  security: {
    twoFactorEnabled: false,
    sessionTimeoutMinutes: 30,
    loginAlerts: true,
  },
  notifications: {
    emailNotifications: true,
    pushNotifications: true,
    paymentAlerts: true,
    weeklyDigest: false,
  },
};

export default function AccountSettings({
  initialData,
  initialTab = "overview",
  onSavePreferences,
  onSaveSecurity,
  onChangePassword,
  onSaveNotifications,
}: AccountSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [preferences, setPreferences] = useState<AccountPreferences>({
    ...DEFAULT_DATA.preferences,
    ...initialData?.preferences,
  });
  const [security, setSecurity] = useState<SecuritySettingsState>({
    ...DEFAULT_DATA.security,
    ...initialData?.security,
  });
  const [notifications, setNotifications] = useState<NotificationSettingsState>({
    ...DEFAULT_DATA.notifications,
    ...initialData?.notifications,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accountName = initialData?.accountName ?? DEFAULT_DATA.accountName;
  const email = initialData?.email ?? DEFAULT_DATA.email;

  const switchTab = (tab: SettingsTab) => {
    setError(null);
    setStatusMessage(null);
    setActiveTab(tab);
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await onSavePreferences?.(preferences);
      setStatusMessage("Preferences saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await onSaveSecurity?.(security);
      setStatusMessage("Security settings updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update security settings.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!currentPassword) {
      setError("Current password is required.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      await onChangePassword?.(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setStatusMessage("Password updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);
    setSaving(true);
    try {
      await onSaveNotifications?.(notifications);
      setStatusMessage("Notification preferences saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save notification preferences.");
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
    { id: "overview", label: "Overview", icon: <Settings className="w-4 h-4" /> },
    { id: "preferences", label: "Preferences", icon: <Sliders className="w-4 h-4" /> },
    { id: "security", label: "Security", icon: <Shield className="w-4 h-4" /> },
    { id: "notifications", label: "Notifications", icon: <Bell className="w-4 h-4" /> },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto rounded-2xl border border-gray-800 bg-gray-900/90 p-6 sm:p-8 text-gray-100 shadow-xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Account Settings</h1>
        <p className="text-sm text-gray-400 mt-1">Manage your account preferences, security, and notifications</p>
      </div>

      <div role="tablist" aria-label="Account settings sections" className="flex flex-wrap gap-2 border-b border-gray-800 pb-4 mb-6">
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={selected}
              onClick={() => switchTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                selected
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-800/70 text-gray-300 hover:bg-gray-800 hover:text-white"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm text-red-300"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2.5 text-sm text-emerald-300"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {activeTab === "overview" && (
        <section aria-label="Account overview" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-gray-800 bg-gray-800/50 p-4">
              <p className="text-xs uppercase tracking-wide text-gray-400">Account Name</p>
              <p className="mt-1 text-base font-semibold text-white">{accountName}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-800/50 p-4">
              <p className="text-xs uppercase tracking-wide text-gray-400">Email Address</p>
              <p className="mt-1 text-base font-semibold text-white">{email}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-800/50 p-4">
              <p className="text-xs uppercase tracking-wide text-gray-400">Display Currency</p>
              <p className="mt-1 text-base font-semibold text-white">{preferences.currency}</p>
            </div>
            <div className="rounded-xl border border-gray-800 bg-gray-800/50 p-4">
              <p className="text-xs uppercase tracking-wide text-gray-400">Two-Factor Authentication</p>
              <p className="mt-1 text-base font-semibold text-white">
                {security.twoFactorEnabled ? "Enabled" : "Disabled"}
              </p>
            </div>
          </div>
        </section>
      )}

      {activeTab === "preferences" && (
        <form onSubmit={handleSavePreferences} aria-label="Preferences form" className="space-y-4">
          <div>
            <label htmlFor="pref-currency" className="block text-sm font-medium text-gray-300 mb-1">
              Display Currency
            </label>
            <select
              id="pref-currency"
              value={preferences.currency}
              onChange={(e) =>
                setPreferences({ ...preferences, currency: e.target.value as AccountPreferences["currency"] })
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="BRL">BRL</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-language" className="block text-sm font-medium text-gray-300 mb-1">
              Language
            </label>
            <select
              id="pref-language"
              value={preferences.language}
              onChange={(e) =>
                setPreferences({ ...preferences, language: e.target.value as AccountPreferences["language"] })
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="en">English</option>
              <option value="es">Spanish</option>
              <option value="fr">French</option>
              <option value="pt">Portuguese</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-theme" className="block text-sm font-medium text-gray-300 mb-1">
              Theme
            </label>
            <select
              id="pref-theme"
              value={preferences.theme}
              onChange={(e) =>
                setPreferences({ ...preferences, theme: e.target.value as AccountPreferences["theme"] })
              }
              className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="system">System</option>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={preferences.compactView}
              onChange={(e) => setPreferences({ ...preferences, compactView: e.target.checked })}
              className="rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
            Enable compact dashboard view
          </label>

          <div className="pt-2">
            <Button type="submit" loading={saving}>
              Save Preferences
            </Button>
          </div>
        </form>
      )}

      {activeTab === "security" && (
        <div className="space-y-8">
          <form onSubmit={handleSaveSecurity} aria-label="Security options form" className="space-y-4">
            <h2 className="text-lg font-semibold text-white">Security Options</h2>
            <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-white">Two-Factor Authentication</span>
                <span className="block text-xs text-gray-400">Require a 6-digit code when signing in</span>
              </div>
              <input
                type="checkbox"
                aria-label="Two-Factor Authentication"
                checked={security.twoFactorEnabled}
                onChange={(e) => setSecurity({ ...security, twoFactorEnabled: e.target.checked })}
                className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-white">Login Alerts</span>
                <span className="block text-xs text-gray-400">Notify me on unrecognized sign-in attempts</span>
              </div>
              <input
                type="checkbox"
                aria-label="Login Alerts"
                checked={security.loginAlerts}
                onChange={(e) => setSecurity({ ...security, loginAlerts: e.target.checked })}
                className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
              />
            </label>

            <div>
              <label htmlFor="session-timeout" className="block text-sm font-medium text-gray-300 mb-1">
                Session Timeout (minutes)
              </label>
              <select
                id="session-timeout"
                value={security.sessionTimeoutMinutes}
                onChange={(e) =>
                  setSecurity({ ...security, sessionTimeoutMinutes: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>

            <Button type="submit" loading={saving}>
              Save Security Settings
            </Button>
          </form>

          <form onSubmit={handlePasswordSubmit} aria-label="Change password form" className="space-y-4 border-t border-gray-800 pt-6">
            <h2 className="text-lg font-semibold text-white">Change Password</h2>
            <div>
              <label htmlFor="current-password" className="block text-sm font-medium text-gray-300 mb-1">
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-gray-300 mb-1">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label htmlFor="confirm-new-password" className="block text-sm font-medium text-gray-300 mb-1">
                Confirm New Password
              </label>
              <input
                id="confirm-new-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <Button type="submit" variant="secondary" loading={saving}>
              Update Password
            </Button>
          </form>
        </div>
      )}

      {activeTab === "notifications" && (
        <form onSubmit={handleSaveNotifications} aria-label="Notifications form" className="space-y-4">
          <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
            <div>
              <span className="block text-sm font-medium text-white">Email Notifications</span>
              <span className="block text-xs text-gray-400">Receive updates and receipts via email</span>
            </div>
            <input
              type="checkbox"
              aria-label="Email Notifications"
              checked={notifications.emailNotifications}
              onChange={(e) =>
                setNotifications({ ...notifications, emailNotifications: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
            <div>
              <span className="block text-sm font-medium text-white">Push Notifications</span>
              <span className="block text-xs text-gray-400">Receive browser push alerts</span>
            </div>
            <input
              type="checkbox"
              aria-label="Push Notifications"
              checked={notifications.pushNotifications}
              onChange={(e) =>
                setNotifications({ ...notifications, pushNotifications: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
            <div>
              <span className="block text-sm font-medium text-white">Payment Alerts</span>
              <span className="block text-xs text-gray-400">Immediate alerts when an invoice is paid</span>
            </div>
            <input
              type="checkbox"
              aria-label="Payment Alerts"
              checked={notifications.paymentAlerts}
              onChange={(e) =>
                setNotifications({ ...notifications, paymentAlerts: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-800/50 p-4 cursor-pointer">
            <div>
              <span className="block text-sm font-medium text-white">Weekly Digest</span>
              <span className="block text-xs text-gray-400">Summary of weekly split activity</span>
            </div>
            <input
              type="checkbox"
              aria-label="Weekly Digest"
              checked={notifications.weeklyDigest}
              onChange={(e) =>
                setNotifications({ ...notifications, weeklyDigest: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-600 bg-gray-800 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          <div className="pt-2">
            <Button type="submit" loading={saving}>
              Save Notifications
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
