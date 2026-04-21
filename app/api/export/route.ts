import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

interface TranscriptChunkExport {
  id: string;
  text: string;
  timestamp: string;
}

interface SuggestionExport {
  type: string;
  preview: string;
  detailPrompt: string;
  timestamp: string;
}

interface SuggestionBatchExport {
  id: string;
  timestamp: string;
  transcriptSnapshot: string;
  suggestions: SuggestionExport[];
}

interface ChatMessageExport {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ExportPayload {
  exportedAt: string;
  settings: {
    suggestionModel: string;
    chatModel: string;
    contextWindowChunks: number;
  };
  transcript: TranscriptChunkExport[];
  suggestionBatches: SuggestionBatchExport[];
  chatHistory: ChatMessageExport[];
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const payload = (await request.json()) as ExportPayload;

    if (!payload || typeof payload !== 'object') {
      return NextResponse.json({ error: 'Invalid export payload.' }, { status: 400 });
    }

    // The client handles the JSON download directly; this endpoint exists
    // as a server-side hook for future persistence / analytics.
    return NextResponse.json({ ok: true, exportedAt: payload.exportedAt });
  } catch {
    return NextResponse.json({ error: 'Export failed.' }, { status: 500 });
  }
}
