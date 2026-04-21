/**
 * All domain types and prompt constants live in `../lib/store`.
 * This file re-exports them for any legacy imports.
 * @deprecated Import directly from `@/lib/store` instead.
 */
export type { Suggestion, SuggestionType, SuggestionBatch, TranscriptChunk, ChatMessage, AppSettings } from './store';
