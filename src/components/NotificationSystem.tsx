import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  duration?: number;
  dismissible?: boolean;
  createdAt: number;
}

export interface NotificationOptions {
  type?: NotificationType;
  title: string;
  message?: string;
  duration?: number;
  dismissible?: boolean;
}

export interface NotificationContextValue {
  notifications: Notification[];
  notify: (options: NotificationOptions) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
  queue: Notification[];
}

const DEFAULT_DURATION = 5000;
const MAX_VISIBLE = 3;

const NotificationContext = createContext<NotificationContextValue | null>(null);

let idCounter = 0;
const nextId = () => `notification-${Date.now()}-${idCounter++}`;

export const NotificationProvider: React.FC<{ children: React.ReactNode; maxVisible?: number }> = ({
  children,
  maxVisible = MAX_VISIBLE,
}) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const clearTimer = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: string) => {
      clearTimer(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    },
    [clearTimer]
  );

  const dismissAll = useCallback(() => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    setNotifications([]);
  }, []);

  const notify = useCallback(
    (options: NotificationOptions) => {
      const id = nextId();
      const notification: Notification = {
        id,
        type: options.type ?? 'info',
        title: options.title,
        message: options.message,
        duration: options.duration ?? DEFAULT_DURATION,
        dismissible: options.dismissible ?? true,
        createdAt: Date.now(),
      };
      setNotifications((prev) => [...prev, notification]);
      return id;
    },
    []
  );

  // Auto-dismiss timers for visible notifications
  useEffect(() => {
    const visible = notifications.slice(0, maxVisible);
    visible.forEach((n) => {
      if (n.duration && n.duration > 0 && !timers.current.has(n.id)) {
        const timer = setTimeout(() => {
          timers.current.delete(n.id);
          setNotifications((prev) => prev.filter((item) => item.id !== n.id));
        }, n.duration);
        timers.current.set(n.id, timer);
      }
    });
  }, [notifications, maxVisible]);

  useEffect(() => {
    const currentTimers = timers.current;
    return () => {
      currentTimers.forEach((timer) => clearTimeout(timer));
      currentTimers.clear();
    };
  }, []);

  const value = useMemo<NotificationContextValue>(() => {
    const visible = notifications.slice(0, maxVisible);
    const queue = notifications.slice(maxVisible);
    return { notifications: visible, notify, dismiss, dismissAll, queue };
  }, [notifications, maxVisible, notify, dismiss, dismissAll]);

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
};

export const useNotifications = (): NotificationContextValue => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
};

const TYPE_STYLES: Record<NotificationType, { bg: string; border: string; icon: string }> = {
  info: { bg: '#e8f1fb', border: '#3b82f6', icon: 'ℹ' },
  success: { bg: '#e7f7ed', border: '#22c55e', icon: '✓' },
  warning: { bg: '#fdf5e6', border: '#f59e0b', icon: '⚠' },
  error: { bg: '#fdeaea', border: '#ef4444', icon: '✕' },
};

export const NotificationItem: React.FC<{
  notification: Notification;
  onDismiss: (id: string) => void;
}> = ({ notification, onDismiss }) => {
  const style = TYPE_STYLES[notification.type];
  return (
    <div
      role="alert"
      data-testid={`notification-${notification.type}`}
      style={{
        background: style.bg,
        borderLeft: `4px solid ${style.border}`,
        padding: '12px 16px',
        marginBottom: 8,
        borderRadius: 4,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 12,
      }}
    >
      <span aria-hidden="true" style={{ color: style.border, fontWeight: 700 }}>
        {style.icon}
      </span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600 }}>{notification.title}</div>
        {notification.message && <div style={{ fontSize: 13 }}>{notification.message}</div>}
      </div>
      {notification.dismissible !== false && (
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(notification.id)}
          style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16 }}
        >
          ×
        </button>
      )}
    </div>
  );
};

export const NotificationContainer: React.FC = () => {
  const { notifications, dismiss, dismissAll } = useNotifications();
  if (notifications.length === 0) return null;
  return (
    <div
      data-testid="notification-container"
      style={{ position: 'fixed', top: 16, right: 16, width: 320, zIndex: 1000 }}
    >
      {notifications.map((n) => (
        <NotificationItem key={n.id} notification={n} onDismiss={dismiss} />
      ))}
      {notifications.length > 1 && (
        <button type="button" onClick={dismissAll} style={{ fontSize: 12, cursor: 'pointer' }}>
          Dismiss all
        </button>
      )}
    </div>
  );
};

export default NotificationContainer;
