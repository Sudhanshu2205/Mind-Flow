import { create } from 'zustand';

// ─── Domain Types ────────────────────────────────────────────────────────────

export type SuggestionType = 'question' | 'talking_point' | 'fact_check' | 'clarification' | 'answer';

export interface Suggestion {
  id: string;
  type: SuggestionType;
  preview: string;
  /** Full prompt sent to chat model when user clicks the card */
  detailPrompt: string;
  timestamp: number;
}

export interface SuggestionBatch {
  id: string;
  suggestions: Suggestion[];
  /** Transcript context used to generate this batch */
  transcriptSnapshot: string;
  timestamp: number;
}

export interface TranscriptChunk {
  id: string;
  text: string;
  timestamp: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface AppSettings {
  apiKey: string;
  /** Model for suggestions (Groq) */
  suggestionModel: string;
  /** Model for chat (Groq) */
  chatModel: string;
  /** System prompt used for generating live suggestions */
  suggestionPrompt: string;
  /** System prompt used for detailed click-through answers */
  expandedAnswerPrompt: string;
  /** System prompt used for general chat */
  chatPrompt: string;
  /** How many recent transcript chunks to include when generating suggestions */
  contextWindowChunks: number;
  /** How many recent transcript chunks to include when generating expanded answers */
  expandedAnswerContextChunks: number;
}

// ─── Default Prompts ─────────────────────────────────────────────────────────

const DEFAULT_SUGGESTION_PROMPT = `You are an intelligent AI meeting copilot. Your role is to surface the most useful real-time suggestions to someone participating in a live conversation.

Analyze the recent transcript below and produce exactly 3 suggestions. Each suggestion should be immediately useful — the preview alone should deliver standalone value. A click should provide even more depth.

Rules for suggestion variety:
- Mix types strategically based on what the conversation needs RIGHT NOW
- "question": A smart follow-up question the user should ask the speaker
- "talking_point": A relevant point, statistic, or angle worth raising
- "fact_check": A claim in the conversation worth verifying or challenging politely
- "clarification": Something ambiguous that needs defining or confirming
- "answer": A direct answer to a question that was just asked in the conversation

Context signals to watch for:
- If someone asked a question → prioritize an "answer" suggestion
- If a debatable claim was made → add a "fact_check"
- If the conversation is exploratory → emphasize "question" and "talking_point"
- If terminology is undefined → add "clarification"

CRITICAL: Return ONLY a valid JSON array with exactly 3 objects. No markdown, no extra text.
Format:
[
  {
    "type": "question",
    "preview": "A clear, useful preview that delivers value on its own (1-2 sentences max)",
    "detailPrompt": "Detailed instruction for the chat AI to expand on this with full context"
  },
  {
    "type": "talking_point",
    "preview": "...",
    "detailPrompt": "..."
  },
  {
    "type": "fact_check",
    "preview": "...",
    "detailPrompt": "..."
  }
]`;

const DEFAULT_EXPANDED_ANSWER_PROMPT = `You are an expert meeting assistant. A user clicked a suggestion card during a live conversation and wants a detailed, actionable response.

Given the full conversation transcript and the specific request, provide:
1. A direct, thorough answer (3-6 paragraphs or a structured list)
2. Specific references to things said in the transcript where relevant
3. Concrete next steps or talking points the user can act on immediately
4. Any important caveats or alternative perspectives

Be precise, substantive, and useful. Avoid filler. Write as if briefing a smart professional before a key moment in a meeting.`;

const DEFAULT_CHAT_PROMPT = `You are an expert AI assistant embedded in a live meeting copilot tool. You have access to the full conversation transcript.

Your job:
- Answer questions directly and thoroughly
- Reference specific parts of the transcript when relevant
- Provide actionable advice, not just information
- Be concise when the question is simple, detailed when it requires depth
- If a fact was claimed in the meeting and you have relevant knowledge, say so clearly

Always ground your responses in what was actually discussed in the transcript.`;

// ─── Store State & Actions ────────────────────────────────────────────────────

interface AppState {
  settings: AppSettings;
  transcript: TranscriptChunk[];
  suggestionBatches: SuggestionBatch[];
  chatHistory: ChatMessage[];
  isRecording: boolean;
  isProcessing: boolean;
  /** Suggestion that was clicked — ChatPanel watches this to auto-trigger */
  pendingSuggestion: Suggestion | null;

  // Actions
  updateSettings: (settings: Partial<AppSettings>) => void;
  addTranscriptChunk: (text: string) => void;
  addSuggestionBatch: (batch: SuggestionBatch) => void;
  addChatMessage: (message: ChatMessage) => void;
  updateLastAssistantMessage: (content: string) => void;
  setRecording: (recording: boolean) => void;
  setProcessing: (processing: boolean) => void;
  setPendingSuggestion: (suggestion: Suggestion | null) => void;
  clearSession: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  settings: {
    // Pre-filled from .env.local if NEXT_PUBLIC_GROQ_API_KEY is set
    apiKey: process.env.NEXT_PUBLIC_GROQ_API_KEY ?? '',
    suggestionModel: process.env.NEXT_PUBLIC_DEFAULT_SUGGESTION_MODEL ?? 'llama-3.3-70b-versatile',
    chatModel: process.env.NEXT_PUBLIC_DEFAULT_CHAT_MODEL ?? 'llama-3.3-70b-versatile',
    suggestionPrompt: DEFAULT_SUGGESTION_PROMPT,
    expandedAnswerPrompt: DEFAULT_EXPANDED_ANSWER_PROMPT,
    chatPrompt: DEFAULT_CHAT_PROMPT,
    contextWindowChunks: 4,
    expandedAnswerContextChunks: 10,
  },
  transcript: [],
  suggestionBatches: [],
  chatHistory: [],
  isRecording: false,
  isProcessing: false,
  pendingSuggestion: null,

  updateSettings: (newSettings) =>
    set((state) => ({ settings: { ...state.settings, ...newSettings } })),

  addTranscriptChunk: (text) =>
    set((state) => ({
      transcript: [
        ...state.transcript,
        { id: `chunk-${Date.now()}`, text, timestamp: Date.now() },
      ],
    })),

  addSuggestionBatch: (batch) =>
    set((state) => ({
      suggestionBatches: [batch, ...state.suggestionBatches],
    })),

  addChatMessage: (message) =>
    set((state) => ({
      chatHistory: [...state.chatHistory, message],
    })),

  updateLastAssistantMessage: (content) =>
    set((state) => {
      const history = [...state.chatHistory];
      const lastIdx = history.length - 1;
      if (lastIdx >= 0 && history[lastIdx].role === 'assistant') {
        history[lastIdx] = { ...history[lastIdx], content };
      }
      return { chatHistory: history };
    }),

  setRecording: (recording) => set({ isRecording: recording }),
  setProcessing: (processing) => set({ isProcessing: processing }),
  setPendingSuggestion: (suggestion) => set({ pendingSuggestion: suggestion }),

  clearSession: () =>
    set({
      transcript: [],
      suggestionBatches: [],
      chatHistory: [],
      isRecording: false,
      isProcessing: false,
      pendingSuggestion: null,
    }),
}));