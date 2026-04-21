'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useAppStore } from '../lib/store';
import { streamChatResponse } from '../lib/groq';
import { buildChatSystemPrompt, buildExpandedAnswerSystemPrompt } from '../lib/prompts';
import { Send, MessageSquare, Loader2 } from 'lucide-react';
import type { ChatMessage } from '../lib/store';

export default function ChatPanel() {
  const {
    settings,
    chatHistory,
    transcript,
    addChatMessage,
    updateLastAssistantMessage,
    pendingSuggestion,
    setPendingSuggestion,
  } = useAppStore();

  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  const fullTranscriptText = transcript.map((c) => c.text).join('\n\n');

  /** Core send logic used by both typed messages and suggestion clicks */
  const sendMessage = useCallback(
    async (userQuery: string, isExpandedAnswer = false) => {
      if (!userQuery.trim() || !settings.apiKey || isStreaming) return;

      const userMsg: ChatMessage = { role: 'user', content: userQuery, timestamp: Date.now() };
      addChatMessage(userMsg);
      setIsStreaming(true);

      // Choose system prompt: expanded answers use more context chunks
      const systemPrompt = isExpandedAnswer
        ? buildExpandedAnswerSystemPrompt(settings.expandedAnswerPrompt, fullTranscriptText)
        : buildChatSystemPrompt(settings.chatPrompt, fullTranscriptText);

      // Add empty assistant message that we'll stream into
      const placeholderTs = Date.now();
      addChatMessage({ role: 'assistant', content: '', timestamp: placeholderTs });

      try {
        let accumulated = '';
        // Get the history *before* the assistant placeholder
        const historyForContext = useAppStore.getState().chatHistory.slice(0, -1);

        for await (const token of streamChatResponse(
          settings.apiKey,
          settings.chatModel,
          systemPrompt,
          historyForContext,
          userQuery
        )) {
          accumulated += token;
          updateLastAssistantMessage(accumulated);
        }
      } catch (err) {
        console.error('Chat error:', err);
        updateLastAssistantMessage('Sorry, something went wrong. Please check your API key and try again.');
      } finally {
        setIsStreaming(false);
      }
    },
    [
      settings.apiKey,
      settings.chatModel,
      settings.expandedAnswerPrompt,
      settings.chatPrompt,
      fullTranscriptText,
      isStreaming,
      addChatMessage,
      updateLastAssistantMessage,
    ]
  );

  // Watch for suggestion clicks from the store
  useEffect(() => {
    if (!pendingSuggestion) return;
    const query = pendingSuggestion.detailPrompt;
    setPendingSuggestion(null);
    sendMessage(query, true);
  }, [pendingSuggestion, setPendingSuggestion, sendMessage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    sendMessage(text, false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <MessageSquare size={14} style={{ color: 'var(--accent-teal)' }} />
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Chat
          </span>
        </div>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Session only · no persistence
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {chatHistory.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(20,184,166,0.1)', border: '1px solid rgba(20,184,166,0.2)' }}
            >
              <MessageSquare size={22} style={{ color: 'var(--accent-teal)', opacity: 0.6 }} />
            </div>
            <p className="text-sm text-center max-w-[240px]" style={{ color: 'var(--text-muted)' }}>
              Click a suggestion card to get a detailed answer, or type a question below
            </p>
          </div>
        )}

        {chatHistory.map((msg: ChatMessage, idx: number) => (
          <MessageBubble key={`${msg.timestamp}-${idx}`} message={msg} isStreaming={isStreaming && idx === chatHistory.length - 1} />
        ))}

        <div ref={bottomRef} />
      </div>

      {/* No API key warning */}
      {!settings.apiKey && (
        <div
          className="mx-4 mb-2 px-3 py-2 rounded-lg text-xs text-center"
          style={{
            background: 'rgba(245,158,11,0.1)',
            border: '1px solid rgba(245,158,11,0.25)',
            color: 'var(--accent-amber)',
          }}
        >
          Set your API key in Settings to enable chat
        </div>
      )}

      {/* Input */}
      <div
        className="px-4 py-3 shrink-0"
        style={{ borderTop: '1px solid var(--border)' }}
      >
        <form onSubmit={handleSubmit} className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything… (Enter to send, Shift+Enter for newline)"
            disabled={isStreaming || !settings.apiKey}
            rows={1}
            className="flex-1 rounded-xl px-3 py-2.5 text-sm resize-none leading-relaxed"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              maxHeight: '120px',
              transition: 'border-color 0.2s',
            }}
            onFocus={(e) => { e.target.style.borderColor = 'rgba(59,130,246,0.4)'; }}
            onBlur={(e) => { e.target.style.borderColor = 'var(--border)'; }}
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim() || !settings.apiKey}
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-all disabled:opacity-40"
            style={{
              background: 'rgba(59,130,246,0.8)',
              color: '#fff',
            }}
          >
            {isStreaming ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message, isStreaming }: { message: ChatMessage; isStreaming: boolean }) {
  const isUser = message.role === 'user';
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
        style={{
          background: isUser
            ? 'linear-gradient(135deg, #3b82f6, #8b5cf6)'
            : 'rgba(20,184,166,0.2)',
          border: isUser ? 'none' : '1px solid rgba(20,184,166,0.3)',
          color: isUser ? '#fff' : 'var(--accent-teal)',
        }}
      >
        {isUser ? 'U' : 'AI'}
      </div>

      {/* Bubble */}
      <div
        className="max-w-[82%] rounded-xl px-3 py-2.5 text-sm leading-relaxed"
        style={
          isUser
            ? {
                background: 'rgba(59,130,246,0.15)',
                border: '1px solid rgba(59,130,246,0.2)',
                color: 'var(--text-primary)',
              }
            : {
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid var(--border)',
                color: 'var(--text-primary)',
              }
        }
      >
        {message.content
          ? message.content.split('\n').map((line, i) => (
              <span key={i}>
                {line}
                {i < message.content.split('\n').length - 1 && <br />}
              </span>
            ))
          : isStreaming
          ? <span className="cursor-blink">▋</span>
          : null}
      </div>
    </div>
  );
}