export type NotificationType = 'info' | 'success' | 'warning' | 'error';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message?: string;
  createdAt: number;
  autoDismissMs?: number;
  dismissible: boolean;
}

export interface NotificationOptions {
  type?: NotificationType;
  title: string;
  message?: string;
  autoDismissMs?: number;
  dismissible?: boolean;
}

type Listener = (notifications: Notification[]) => void;

const MAX_QUEUE_SIZE = 50;
const DEFAULT_AUTO_DISMISS_MS = 5000;

class NotificationQueue {
  private queue: Notification[] = [];
  private listeners = new Set<Listener>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  private counter = 0;

  private emit(): void {
    const snapshot = [...this.queue];
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private scheduleAutoDismiss(notification: Notification): void {
    if (notification.autoDismissMs === undefined || notification.autoDismissMs <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      this.dismiss(notification.id);
    }, notification.autoDismissMs);
    this.timers.set(notification.id, timer);
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener([...this.queue]);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getNotifications(): Notification[] {
    return [...this.queue];
  }

  notify(options: NotificationOptions): Notification {
    const notification: Notification = {
      id: `notification-${Date.now()}-${this.counter++}`,
      type: options.type ?? 'info',
      title: options.title,
      message: options.message,
      createdAt: Date.now(),
      autoDismissMs:
        options.autoDismissMs !== undefined
          ? options.autoDismissMs
          : DEFAULT_AUTO_DISMISS_MS,
      dismissible: options.dismissible ?? true,
    };

    this.queue.push(notification);

    while (this.queue.length > MAX_QUEUE_SIZE) {
      const removed = this.queue.shift();
      if (removed) {
        this.clearTimer(removed.id);
      }
    }

    this.scheduleAutoDismiss(notification);
    this.emit();
    return notification;
  }

  dismiss(id: string): boolean {
    const index = this.queue.findIndex((n) => n.id === id);
    if (index === -1) {
      return false;
    }
    const [removed] = this.queue.splice(index, 1);
    this.clearTimer(removed.id);
    this.emit();
    return true;
  }

  dismissAll(): void {
    this.queue.forEach((n) => this.clearTimer(n.id));
    this.queue = [];
    this.emit();
  }

  clear(): void {
    this.dismissAll();
  }
}

export const notificationQueue = new NotificationQueue();

export function notify(options: NotificationOptions): Notification {
  return notificationQueue.notify(options);
}

export function dismissNotification(id: string): boolean {
  return notificationQueue.dismiss(id);
}

export function dismissAllNotifications(): void {
  notificationQueue.dismissAll();
}

export function subscribeToNotifications(listener: Listener): () => void {
  return notificationQueue.subscribe(listener);
}

export function getNotifications(): Notification[] {
  return notificationQueue.getNotifications();
}

export async function notifyBackupFailure(data: any): Promise<void> {
  const detail =
    data && typeof data === 'object' && 'message' in data && data.message
      ? String(data.message)
      : undefined;
  notify({
    type: 'error',
    title: 'Backup failed',
    message: detail,
    dismissible: true,
  });
}
