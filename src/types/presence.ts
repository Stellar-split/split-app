export type InvoiceSectionFocus = 'details' | 'payments' | 'recipients';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface PresenceHeartbeat {
  userId: string;
  displayName: string;
  focusedSection: InvoiceSectionFocus;
  timestamp: number;
}

export interface CursorPosition {
  section: InvoiceSectionFocus;
  field?: string;
  offset?: number;
  line?: number;
  column?: number;
}

export interface EditingFieldInfo {
  section: InvoiceSectionFocus;
  field: string;
  startedAt: number;
}

export interface CoCreatorPresence extends PresenceHeartbeat {
  avatarUrl?: string;
  lastSeen: number;
  connectionStatus?: ConnectionStatus;
  cursor?: CursorPosition;
  editing?: EditingFieldInfo;
}

export interface PresenceRosterUpdate {
  active: CoCreatorPresence[];
  timestamp: number;
  removedUserIds?: string[];
  connectionStatus?: ConnectionStatus;
}

export interface PresenceConflictMetadata {
  field: string;
  section: InvoiceSectionFocus;
  conflictingUserIds: string[];
  detectedAt: number;
  resolution?: 'local-wins' | 'remote-wins' | 'merged' | 'pending';
}

export interface PresenceSyncState {
  localUserId: string;
  connectionStatus: ConnectionStatus;
  lastSyncedAt: number;
  pendingChanges: number;
  conflicts: PresenceConflictMetadata[];
}