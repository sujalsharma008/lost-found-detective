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
import type { LostFoundRepository, SeedPayload } from '@/lib/repositories/types';

export class MemoryRepository implements LostFoundRepository {
  private items = new Map<string, ItemReport>();
  private extractionCache = new Map<string, ExtractedAttributes>();
  private matches = new Map<string, MatchRecord>();
  private verifications = new Map<string, VerificationSession>();
  private notifications = new Map<string, AppNotification>();
  private logs: AgentLogEntry[] = [];

  async listItems(filter?: { type?: ItemType; status?: ItemStatus }): Promise<ItemReport[]> {
    let result = Array.from(this.items.values());
    if (filter?.type) {
      result = result.filter((item) => item.type === filter.type);
    }
    if (filter?.status) {
      result = result.filter((item) => item.status === filter.status);
    }
    return result.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async getItemById(id: string): Promise<ItemReport | null> {
    return this.items.get(id) ?? null;
  }

  async saveItem(item: ItemReport): Promise<ItemReport> {
    this.items.set(item.id, structuredClone(item));
    return structuredClone(item);
  }

  async updateItemStatus(
    id: string,
    status: ItemStatus,
    extras?: { pickupLocation?: string; pickupCode?: string }
  ): Promise<ItemReport | null> {
    const existing = this.items.get(id);
    if (!existing) return null;
    const updated: ItemReport = {
      ...existing,
      status,
      ...(extras?.pickupLocation !== undefined ? { pickupLocation: extras.pickupLocation } : {}),
      ...(extras?.pickupCode !== undefined ? { pickupCode: extras.pickupCode } : {}),
    };
    this.items.set(id, updated);
    return structuredClone(updated);
  }

  async getCachedExtraction(contentHash: string): Promise<ExtractedAttributes | null> {
    const cached = this.extractionCache.get(contentHash);
    return cached ? structuredClone(cached) : null;
  }

  async setCachedExtraction(contentHash: string, attrs: ExtractedAttributes): Promise<void> {
    this.extractionCache.set(contentHash, structuredClone(attrs));
  }

  async listMatches(filter?: { itemId?: string; minScore?: number }): Promise<MatchRecord[]> {
    let result = Array.from(this.matches.values());
    if (filter?.itemId) {
      result = result.filter(
        (m) => m.lostItemId === filter.itemId || m.foundItemId === filter.itemId
      );
    }
    if (filter?.minScore !== undefined) {
      result = result.filter((m) => m.totalScore > filter.minScore!);
    }
    return result.sort((a, b) => b.totalScore - a.totalScore);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    const match = this.matches.get(id);
    return match ? structuredClone(match) : null;
  }

  async getMatchByPair(lostItemId: string, foundItemId: string): Promise<MatchRecord | null> {
    for (const match of this.matches.values()) {
      if (match.lostItemId === lostItemId && match.foundItemId === foundItemId) {
        return structuredClone(match);
      }
    }
    return null;
  }

  async saveMatch(match: MatchRecord): Promise<MatchRecord> {
    this.matches.set(match.id, structuredClone(match));
    return structuredClone(match);
  }

  async updateMatchStatus(id: string, status: MatchStatus): Promise<MatchRecord | null> {
    const existing = this.matches.get(id);
    if (!existing) return null;
    const updated: MatchRecord = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    };
    this.matches.set(id, updated);
    return structuredClone(updated);
  }

  async getVerificationByMatchId(matchId: string): Promise<VerificationSession | null> {
    for (const session of this.verifications.values()) {
      if (session.matchId === matchId) {
        return structuredClone(session);
      }
    }
    return null;
  }

  async saveVerification(session: VerificationSession): Promise<VerificationSession> {
    this.verifications.set(session.id, structuredClone(session));
    return structuredClone(session);
  }

  async listNotifications(): Promise<AppNotification[]> {
    return Array.from(this.notifications.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }

  async saveNotification(notification: AppNotification): Promise<AppNotification> {
    this.notifications.set(notification.id, structuredClone(notification));
    return structuredClone(notification);
  }

  async markNotificationRead(id: string): Promise<AppNotification | null> {
    const existing = this.notifications.get(id);
    if (!existing) return null;
    const updated = { ...existing, read: true };
    this.notifications.set(id, updated);
    return structuredClone(updated);
  }

  async markAllNotificationsRead(): Promise<void> {
    for (const [id, notif] of this.notifications.entries()) {
      if (!notif.read) {
        this.notifications.set(id, { ...notif, read: true });
      }
    }
  }

  async listAgentLogs(): Promise<AgentLogEntry[]> {
    return [...this.logs].sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  async appendAgentLog(entry: AgentLogEntry): Promise<AgentLogEntry> {
    const copy = structuredClone(entry);
    this.logs.push(copy);
    return structuredClone(copy);
  }

  async isEmpty(): Promise<boolean> {
    return this.items.size === 0;
  }

  async seed(payload: SeedPayload): Promise<void> {
    for (const item of payload.items) {
      this.items.set(item.id, structuredClone(item));
      this.extractionCache.set(item.contentHash, structuredClone(item.extracted));
    }
    for (const match of payload.matches) {
      this.matches.set(match.id, structuredClone(match));
    }
    for (const notif of payload.notifications) {
      this.notifications.set(notif.id, structuredClone(notif));
    }
    for (const log of payload.logs) {
      this.logs.push(structuredClone(log));
    }
    for (const ver of payload.verifications ?? []) {
      this.verifications.set(ver.id, structuredClone(ver));
    }
  }

  async reset(payload: SeedPayload): Promise<void> {
    this.items.clear();
    this.extractionCache.clear();
    this.matches.clear();
    this.verifications.clear();
    this.notifications.clear();
    this.logs = [];
    await this.seed(payload);
  }
}
