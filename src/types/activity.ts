export type ActivityType =
  | 'login'
  | 'logout'
  | 'profile_update'
  | 'password_change'
  | 'settings_change'
  | 'export'
  | 'other';

export interface ActivityEntry {
  id: string;
  type: ActivityType;
  description: string;
  timestamp: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

export interface ActivityFilters {
  type?: ActivityType | 'all';
  search?: string;
  startDate?: string;
  endDate?: string;
}
