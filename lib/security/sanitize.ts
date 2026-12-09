import type { ItemReport, PublicItemReport, PublicVerificationSession, VerificationSession } from '@/lib/types/domain';

export function toPublicItem(item: ItemReport): PublicItemReport {
  const { hiddenNotes, extracted, ...rest } = item;
  void hiddenNotes;
  const { hiddenDetails, ...publicExtracted } = extracted;
  return {
    ...rest,
    extracted: {
      ...publicExtracted,
      hiddenDetailsCount: hiddenDetails.length,
    },
  };
}

export function toPublicVerificationSession(
  session: VerificationSession
): PublicVerificationSession {
  const { expectedCriteria, ...safeSession } = session;
  void expectedCriteria;
  return safeSession;
}

export function normalizeText(input: string): string {
  return input.replace(/[\u0000-\u001F\u007F]/g, '').trim();
}
