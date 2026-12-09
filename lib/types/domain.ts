export type ItemType = 'lost' | 'found';

export const ITEM_STATUSES = [
  'Reported',
  'Matched',
  'Verification Pending',
  'Verified',
  'Recovered',
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

export type CampusLocationId =
  | 'main-library'
  | 'student-union'
  | 'engineering-hall'
  | 'science-complex'
  | 'sports-center'
  | 'north-quad'
  | 'campus-cafe'
  | 'parking-deck'
  | 'auditorium'
  | 'transit-hub';

export interface ExtractedAttributes {
  category: string;
  colour: string;
  brand: string;
  uniqueMarks: string[];
  summary: string;
  hiddenDetails: string[];
}

export interface ItemReport {
  id: string;
  type: ItemType;
  title: string;
  description: string;
  location: CampusLocationId;
  occurredAt: string;
  createdAt: string;
  status: ItemStatus;
  reporterName: string;
  imageDataUrl?: string;
  imageMimeType?: string;
  contentHash: string;
  extracted: ExtractedAttributes;
  hiddenNotes?: string;
  pickupLocation?: string;
  pickupCode?: string;
}

/** Public-safe view of an item: hides private verification clues on found items. */
export interface PublicItemReport extends Omit<ItemReport, 'hiddenNotes' | 'extracted'> {
  extracted: Omit<ExtractedAttributes, 'hiddenDetails'> & {
    hiddenDetailsCount: number;
  };
}

export type MatchStatus =
  | 'Matched'
  | 'Verification Pending'
  | 'Verified'
  | 'Rejected'
  | 'Recovered';

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  geminiScore: number;
  locationScore: number;
  timeScore: number;
  totalScore: number;
  reason: string;
  status: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationQuestion {
  id: string;
  prompt: string;
}

export interface PickupDetails {
  desk: string;
  hours: string;
  code: string;
  instructions: string;
}

export interface VerificationSession {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  questions: VerificationQuestion[];
  /** Server-only verification rubric; never serialized to claimants. */
  expectedCriteria: string[];
  claimantAnswers?: Array<{
    questionId: string;
    answer: string;
  }>;
  verified?: boolean;
  confidence?: number;
  judgementReason?: string;
  pickupDetails?: PickupDetails;
  createdAt: string;
  completedAt?: string;
}

export type PublicVerificationSession = Omit<VerificationSession, 'expectedCriteria'>;

export type NotificationType = 'match' | 'verification' | 'pickup' | 'system';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  itemId?: string;
  matchId?: string;
  read: boolean;
  createdAt: string;
}

export type AgentName =
  | 'Extraction Agent'
  | 'Matching Agent'
  | 'Verification Agent'
  | 'Notification Agent';

export type AgentStepStatus = 'success' | 'cached' | 'skipped' | 'fallback' | 'error';

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  agent: AgentName;
  action: string;
  status: AgentStepStatus;
  model: string;
  latencyMs: number;
  itemId?: string;
  matchId?: string;
  summary: string;
  metadata?: Record<string, string | number | boolean>;
}
