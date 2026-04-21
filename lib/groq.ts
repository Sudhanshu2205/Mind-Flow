/**
 * Provider-agnostic AI client.
 * Auto-detects Groq vs OpenRouter from the API key prefix and routes
 * requests to the correct endpoint.  Both expose an OpenAI-compatible
 * chat-completions API, so the payloads are identical.
 */

import type { ChatMessage } from './store';

// ─── Provider Detection ──────────────────────────────────────────────────────

export type AIProvider = 'groq' | 'openrouter';

export function detectProvider(apiKey: string): AIProvider {
  if (apiKey.startsWith('gsk_')) return 'groq';
  return 'openrouter'; // sk-or-v1-… or any other key format
}

function getBaseUrl(provider: AIProvider): string {
  return provider === 'groq'
    ? 'https://api.groq.com/openai/v1'
    : 'https://openrouter.ai/api/v1';
}

function buildHeaders(apiKey: string, provider: AIProvider): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    headers['X-Title'] = 'MindFlow';
  }
  return headers;
}

// ─── Audio Transcription (Groq Whisper) ──────────────────────────────────────

/**
 * Transcribe an audio Blob using Groq's Whisper API.
 * Only available with Groq keys (gsk_…). Returns transcribed text.
 */
export const transcribeAudio = async (
  apiKey: string,
  audioBlob: Blob,
): Promise<string> => {
  const formData = new FormData();
  // Groq Whisper accepts webm, mp4, wav, mp3, etc.
  formData.append('file', audioBlob, 'audio.webm');
  formData.append('model', 'whisper-large-v3-turbo');
  formData.append('response_format', 'json');
  formData.append('language', 'en');

  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` }, // NO Content-Type — browser sets multipart boundary
    body: formData,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => 'unknown');
    throw new Error(`Whisper ${res.status}: ${errText.slice(0, 200)}`);
  }

  const json = await res.json();
  return (json.text ?? '').trim();
};

// ─── Suggestion Generation ───────────────────────────────────────────────────

export interface RawSuggestion {
  type: string;
  preview: string;
  detailPrompt: string;
}

/**
 * Generate 3 live suggestions based on recent transcript context.
 * Returns parsed suggestion objects or an empty array on failure.
 */
export const generateSuggestions = async (
  apiKey: string,
  model: string,
  systemPrompt: string,
  transcriptContext: string
): Promise<RawSuggestion[]> => {
  const provider = detectProvider(apiKey);
  const baseUrl = getBaseUrl(provider);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(apiKey, provider),
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `Recent conversation transcript:\n\n${transcriptContext}\n\nGenerate exactly 3 suggestions as a JSON array.`,
        },
      ],
      temperature: 0.7,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => 'unknown');
    throw new Error(`AI API error ${res.status}: ${errText}`);
  }

  const json = await res.json();
  const raw: string = json.choices?.[0]?.message?.content ?? '[]';

  try {
    const cleaned = raw.replace(/```json\n?/gi, '').replace(/```\n?/g, '').trim();
    const parsed: unknown = JSON.parse(cleaned);
    if (Array.isArray(parsed)) return parsed as RawSuggestion[];
    if (parsed && typeof parsed === 'object' && 'suggestions' in parsed) {
      return (parsed as { suggestions: RawSuggestion[] }).suggestions;
    }
    return [];
  } catch (err) {
    console.error('Failed to parse suggestions JSON:', err, '\nRaw:', raw);
    return [];
  }
};

// ─── Validate / Test Key ─────────────────────────────────────────────────────

/** Fire a tiny request to verify the key + model work. Returns null on success or an error string. */
export const testApiKey = async (apiKey: string, model: string): Promise<string | null> => {
  try {
    const provider = detectProvider(apiKey);
    const baseUrl = getBaseUrl(provider);

    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: buildHeaders(apiKey, provider),
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'Say "ok".' }],
        max_tokens: 4,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      if (res.status === 401) return 'Invalid API key — check that you copied it correctly.';
      if (res.status === 400) return `Model "${model}" is not valid on ${provider}. Go to Settings → Models and pick a different model.`;
      if (res.status === 404) return `Model "${model}" not found on ${provider}. Try a different model.`;
      if (res.status === 429) return 'Rate limited — wait a moment and try again.';
      return `API returned ${res.status}: ${body.slice(0, 200)}`;
    }
    return null; // success
  } catch (err) {
    return `Network error: ${(err as Error).message}`;
  }
};

// ─── Streaming Chat ──────────────────────────────────────────────────────────

/**
 * Stream a chat response from the model, yielding text tokens.
 * Uses fetch + SSE parsing (works with both Groq and OpenRouter).
 */
export const streamChatResponse = async function* (
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatMessage[],
  userQuery: string
): AsyncGenerator<string> {
  const provider = detectProvider(apiKey);
  const baseUrl = getBaseUrl(provider);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(apiKey, provider),
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: userQuery },
      ],
      stream: true,
      temperature: 0.5,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => 'unknown');
    throw new Error(`AI API error ${res.status}: ${errText}`);
  }

  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data: ')) continue;
      const data = trimmed.slice(6);
      if (data === '[DONE]') return;

      try {
        const parsed = JSON.parse(data);
        const token = parsed.choices?.[0]?.delta?.content;
        if (token) yield token;
      } catch {
        // skip unparseable SSE chunks
      }
    }
  }
};
