import type { Firestore } from '@google-cloud/firestore';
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

/**
 * Optional Google Cloud Firestore implementation of LostFoundRepository.
 * Activated when USE_FIRESTORE=true and FIRESTORE_PROJECT_ID (or GOOGLE_CLOUD_PROJECT) is set.
 */
export class FirestoreRepository implements LostFoundRepository {
  private dbPromise: Promise<Firestore> | null = null;

  constructor(private readonly projectId?: string) {}

  private async getDb(): Promise<Firestore> {
    if (!this.dbPromise) {
      this.dbPromise = import('@google-cloud/firestore').then(({ Firestore }) => {
        return new Firestore({
          ...(this.projectId ? { projectId: this.projectId } : {}),
          ignoreUndefinedProperties: true,
        });
      });
    }
    return this.dbPromise;
  }

  async listItems(filter?: { type?: ItemType; status?: ItemStatus }): Promise<ItemReport[]> {
    const db = await this.getDb();
    let query: FirebaseFirestore.Query = db.collection('lfd_items');
    if (filter?.type) query = query.where('type', '==', filter.type);
    if (filter?.status) query = query.where('status', '==', filter.status);
    const snap = await query.get();
    return snap.docs
      .map((d) => d.data() as ItemReport)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async getItemById(id: string): Promise<ItemReport | null> {
    const db = await this.getDb();
    const doc = await db.collection('lfd_items').doc(id).get();
    return doc.exists ? (doc.data() as ItemReport) : null;
  }

  async saveItem(item: ItemReport): Promise<ItemReport> {
    const db = await this.getDb();
    await db.collection('lfd_items').doc(item.id).set(item);
    return item;
  }

  async updateItemStatus(
    id: string,
    status: ItemStatus,
    extras?: { pickupLocation?: string; pickupCode?: string }
  ): Promise<ItemReport | null> {
    const db = await this.getDb();
    const ref = db.collection('lfd_items').doc(id);
    const snap = await ref.get();
    if (!snap.exists) return null;
    const patch: Partial<ItemReport> = {
      status,
      ...(extras?.pickupLocation !== undefined ? { pickupLocation: extras.pickupLocation } : {}),
      ...(extras?.pickupCode !== undefined ? { pickupCode: extras.pickupCode } : {}),
    };
    await ref.update(patch);
    const updated = await ref.get();
    return updated.data() as ItemReport;
  }

  async getCachedExtraction(contentHash: string): Promise<ExtractedAttributes | null> {
    const db = await this.getDb();
    const doc = await db.collection('lfd_extraction_cache').doc(contentHash).get();
    return doc.exists ? (doc.data() as ExtractedAttributes) : null;
  }

  async setCachedExtraction(contentHash: string, attrs: ExtractedAttributes): Promise<void> {
    const db = await this.getDb();
    await db.collection('lfd_extraction_cache').doc(contentHash).set(attrs);
  }

  async listMatches(filter?: { itemId?: string; minScore?: number }): Promise<MatchRecord[]> {
    const db = await this.getDb();
    const snap = await db.collection('lfd_matches').get();
    let result = snap.docs.map((d) => d.data() as MatchRecord);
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
    const db = await this.getDb();
    const doc = await db.collection('lfd_matches').doc(id).get();
    return doc.exists ? (doc.data() as MatchRecord) : null;
  }

  async getMatchByPair(lostItemId: string, foundItemId: string): Promise<MatchRecord | null> {
    const db = await this.getDb();
    const snap = await db
      .collection('lfd_matches')
      .where('lostItemId', '==', lostItemId)
      .where('foundItemId', '==', foundItemId)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0].data() as MatchRecord);
  }

  async saveMatch(match: MatchRecord): Promise<MatchRecord> {
    const db = await this.getDb();
    await db.collection('lfd_matches').doc(match.id).set(match);
    return match;
  }

  async updateMatchStatus(id: string, status: MatchStatus): Promise<MatchRecord | null> {
    const db = await this.getDb();
    const ref = db.collection('lfd_matches').doc(id);
    const doc = await ref.get();
    if (!doc.exists) return null;
    await ref.update({ status, updatedAt: new Date().toISOString() });
    const updated = await ref.get();
    return updated.data() as MatchRecord;
  }

  async getVerificationByMatchId(matchId: string): Promise<VerificationSession | null> {
    const db = await this.getDb();
    const snap = await db
      .collection('lfd_verifications')
      .where('matchId', '==', matchId)
      .limit(1)
      .get();
    return snap.empty ? null : (snap.docs[0].data() as VerificationSession);
  }

  async saveVerification(session: VerificationSession): Promise<VerificationSession> {
    const db = await this.getDb();
    await db.collection('lfd_verifications').doc(session.id).set(session);
    return session;
  }

  async listNotifications(): Promise<AppNotification[]> {
    const db = await this.getDb();
    const snap = await db.collection('lfd_notifications').get();
    return snap.docs
      .map((d) => d.data() as AppNotification)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async saveNotification(notification: AppNotification): Promise<AppNotification> {
    const db = await this.getDb();
    await db.collection('lfd_notifications').doc(notification.id).set(notification);
    return notification;
  }

  async markNotificationRead(id: string): Promise<AppNotification | null> {
    const db = await this.getDb();
    const ref = db.collection('lfd_notifications').doc(id);
    const doc = await ref.get();
    if (!doc.exists) return null;
    await ref.update({ read: true });
    const updated = await ref.get();
    return updated.data() as AppNotification;
  }

  async markAllNotificationsRead(): Promise<void> {
    const db = await this.getDb();
    const snap = await db.collection('lfd_notifications').where('read', '==', false).get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.docs.forEach((d) => batch.update(d.ref, { read: true }));
    await batch.commit();
  }

  async listAgentLogs(): Promise<AgentLogEntry[]> {
    const db = await this.getDb();
    const snap = await db.collection('lfd_agent_logs').get();
    return snap.docs
      .map((d) => d.data() as AgentLogEntry)
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  }

  async appendAgentLog(entry: AgentLogEntry): Promise<AgentLogEntry> {
    const db = await this.getDb();
    await db.collection('lfd_agent_logs').doc(entry.id).set(entry);
    return entry;
  }

  async isEmpty(): Promise<boolean> {
    const db = await this.getDb();
    const snap = await db.collection('lfd_items').limit(1).get();
    return snap.empty;
  }

  async seed(payload: SeedPayload): Promise<void> {
    const db = await this.getDb();
    const batch = db.batch();
    for (const item of payload.items) {
      batch.set(db.collection('lfd_items').doc(item.id), item);
      batch.set(db.collection('lfd_extraction_cache').doc(item.contentHash), item.extracted);
    }
    for (const match of payload.matches) {
      batch.set(db.collection('lfd_matches').doc(match.id), match);
    }
    for (const notif of payload.notifications) {
      batch.set(db.collection('lfd_notifications').doc(notif.id), notif);
    }
    for (const log of payload.logs) {
      batch.set(db.collection('lfd_agent_logs').doc(log.id), log);
    }
    for (const ver of payload.verifications ?? []) {
      batch.set(db.collection('lfd_verifications').doc(ver.id), ver);
    }
    await batch.commit();
  }

  async reset(payload: SeedPayload): Promise<void> {
    const db = await this.getDb();
    const collections = [
      'lfd_items',
      'lfd_extraction_cache',
      'lfd_matches',
      'lfd_verifications',
      'lfd_notifications',
      'lfd_agent_logs',
    ];
    for (const col of collections) {
      const snap = await db.collection(col).get();
      if (!snap.empty) {
        const batch = db.batch();
        snap.docs.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
    }
    await this.seed(payload);
  }
}
