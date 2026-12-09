import type {
  AgentLogEntry,
  AppNotification,
  ExtractedAttributes,
  ItemReport,
  ItemStatus,
  ItemType,
  MatchRecord,
  MatchStatus,
  VerificationSession,
} from '@/lib/types/domain';

export interface SeedPayload {
  items: ItemReport[];
  matches: MatchRecord[];
  notifications: AppNotification[];
  logs: AgentLogEntry[];
  verifications?: VerificationSession[];
}

export interface LostFoundRepository {
  // Items
  listItems(filter?: { type?: ItemType; status?: ItemStatus }): Promise<ItemReport[]>;
  getItemById(id: string): Promise<ItemReport | null>;
  saveItem(item: ItemReport): Promise<ItemReport>;
  updateItemStatus(
    id: string,
    status: ItemStatus,
    extras?: { pickupLocation?: string; pickupCode?: string }
  ): Promise<ItemReport | null>;

  // Extraction cache (keyed by SHA-256 content hash)
  getCachedExtraction(contentHash: string): Promise<ExtractedAttributes | null>;
  setCachedExtraction(contentHash: string, attrs: ExtractedAttributes): Promise<void>;

  // Matches
  listMatches(filter?: { itemId?: string; minScore?: number }): Promise<MatchRecord[]>;
  getMatchById(id: string): Promise<MatchRecord | null>;
  getMatchByPair(lostItemId: string, foundItemId: string): Promise<MatchRecord | null>;
  saveMatch(match: MatchRecord): Promise<MatchRecord>;
  updateMatchStatus(id: string, status: MatchStatus): Promise<MatchRecord | null>;

  // Verification sessions
  getVerificationByMatchId(matchId: string): Promise<VerificationSession | null>;
  saveVerification(session: VerificationSession): Promise<VerificationSession>;

  // Notifications
  listNotifications(): Promise<AppNotification[]>;
  saveNotification(notification: AppNotification): Promise<AppNotification>;
  markNotificationRead(id: string): Promise<AppNotification | null>;
  markAllNotificationsRead(): Promise<void>;

  // Agent Activity Logs
  listAgentLogs(): Promise<AgentLogEntry[]>;
  appendAgentLog(entry: AgentLogEntry): Promise<AgentLogEntry>;

  // Demo seeding / lifecycle
  isEmpty(): Promise<boolean>;
  seed(payload: SeedPayload): Promise<void>;
  reset(payload: SeedPayload): Promise<void>;
}
