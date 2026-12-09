import { FirestoreRepository } from '@/lib/repositories/firestore-repository';
import { MemoryRepository } from '@/lib/repositories/memory-repository';
import type { LostFoundRepository } from '@/lib/repositories/types';
import { createSeedPayload } from '@/lib/services/seed-data';

const globalForRepo = globalThis as unknown as {
  __lfdRepository?: LostFoundRepository;
  __lfdSeedPromise?: Promise<void>;
};

export function createRepository(): LostFoundRepository {
  const useFirestore =
    process.env.USE_FIRESTORE === 'true' &&
    Boolean(process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT);

  if (useFirestore) {
    const projectId = process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT;
    return new FirestoreRepository(projectId);
  }

  return new MemoryRepository();
}

export async function getRepository(): Promise<LostFoundRepository> {
  if (!globalForRepo.__lfdRepository) {
    globalForRepo.__lfdRepository = createRepository();
  }
  if (!globalForRepo.__lfdSeedPromise) {
    globalForRepo.__lfdSeedPromise = (async () => {
      const repo = globalForRepo.__lfdRepository!;
      if (await repo.isEmpty()) {
        await repo.seed(createSeedPayload());
      }
    })();
  }
  await globalForRepo.__lfdSeedPromise;
  return globalForRepo.__lfdRepository;
}

export function getStorageBackendLabel(): 'firestore' | 'memory' {
  const useFirestore =
    process.env.USE_FIRESTORE === 'true' &&
    Boolean(process.env.FIRESTORE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT);
  return useFirestore ? 'firestore' : 'memory';
}
