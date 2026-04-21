/**
 * Prompt-building utilities.
 * Default prompts are defined in store.ts as part of AppSettings defaults.
 * This module provides helpers for dynamic prompt construction.
 */

/**
 * Builds the system prompt for generating detailed expanded answers when a suggestion is clicked.
 * Injects the full transcript so the model has maximum context.
 */
export function buildExpandedAnswerSystemPrompt(
  basePrompt: string,
  transcriptText: string
): string {
  return `${basePrompt}\n\n--- FULL CONVERSATION TRANSCRIPT ---\n${transcriptText || 'No transcript available yet.'}\n--- END TRANSCRIPT ---`;
}

/**
 * Builds the system prompt for the general chat panel.
 * Injects the full transcript as context.
 */
export function buildChatSystemPrompt(
  basePrompt: string,
  transcriptText: string
): string {
  return `${basePrompt}\n\n--- CONVERSATION TRANSCRIPT ---\n${transcriptText || 'No transcript available yet.'}\n--- END TRANSCRIPT ---`;
}
