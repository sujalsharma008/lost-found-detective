import { NextResponse } from 'next/server';
import { GeminiClient } from '@/lib/agents/gemini-client';
import { getStorageBackendLabel } from '@/lib/repositories';

export async function GET() {
  const gemini = new GeminiClient();
  return NextResponse.json({
    status: 'ok',
    service: 'lost-and-found-detective',
    storage: getStorageBackendLabel(),
    geminiConfigured: gemini.isConfigured(),
    model: gemini.getModelName(),
    timestamp: new Date().toISOString(),
  });
}
