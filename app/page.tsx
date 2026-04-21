'use client';
import { useCallback } from 'react';
import { useAppStore } from '../lib/store';
import AudioController from '../components/AudioController';
import TranscriptColumn from '../components/TranscriptColumn';
import SuggestionColumn from '../components/SuggestionColumn';
import ChatPanel from '../components/ChatPanel';
import SettingsModal from '../components/SettingsModal';
import { Download, Trash2, KeyRound } from 'lucide-react';
import type { Suggestion } from '../lib/store';

export default function Home() {
  const {
    suggestionBatches, chatHistory, transcript,
    settings, clearSession, setPendingSuggestion,
  } = useAppStore();

  const hasApiKey = Boolean(settings.apiKey.trim());

  /** When a suggestion card is clicked, store it so ChatPanel picks it up */
  const handleSuggestionClick = useCallback(
    (suggestion: Suggestion) => {
      if (!hasApiKey) return; // button is disabled anyway when no key
      setPendingSuggestion(suggestion);
    },
    [hasApiKey, setPendingSuggestion]
  );

  const handleExport = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: { ...settings, apiKey: '[REDACTED]' },
      transcript: transcript.map((c) => ({
        id: c.id,
        text: c.text,
        timestamp: new Date(c.timestamp).toISOString(),
      })),
      suggestionBatches: suggestionBatches.map((batch) => ({
        id: batch.id,
        timestamp: new Date(batch.timestamp).toISOString(),
        transcriptSnapshot: batch.transcriptSnapshot,
        suggestions: batch.suggestions.map((s) => ({
          type: s.type,
          preview: s.preview,
          detailPrompt: s.detailPrompt,
          timestamp: new Date(s.timestamp).toISOString(),
        })),
      })),
      chatHistory: chatHistory.map((m) => ({
        role: m.role,
        content: m.content,
        timestamp: new Date(m.timestamp).toISOString(),
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindflow-session-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [settings, transcript, suggestionBatches, chatHistory]);

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Header ── */}
      <header
        className="flex items-center justify-between px-5 shrink-0"
        style={{
          height: '52px',
          borderBottom: '1px solid var(--border)',
          background: 'rgba(7,16,29,0.97)',
          backdropFilter: 'blur(16px)',
        }}
      >
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0"
            style={{ background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)' }}
          >
            M
          </div>
          <span className="font-semibold text-sm" style={{ color: 'var(--text-primary)' }}>
            MindFlow
          </span>
          <span
            className="text-xs px-2 py-0.5 rounded-full hidden sm:inline"
            style={{
              background: 'rgba(59,130,246,0.12)',
              color: 'var(--accent-blue-light)',
              border: '1px solid rgba(59,130,246,0.22)',
            }}
          >
            Live Copilot
          </span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            disabled={transcript.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)',
            }}
            title="Export full session as JSON"
          >
            <Download size={13} />
            Export
          </button>

          <button
            onClick={clearSession}
            disabled={transcript.length === 0 && chatHistory.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: 'rgba(244,63,94,0.08)',
              border: '1px solid rgba(244,63,94,0.18)',
              color: 'var(--accent-rose)',
            }}
            title="Clear session"
          >
            <Trash2 size={13} />
            Reset
          </button>

          <SettingsModal />
        </div>
      </header>

      {/* ── No-API-key onboarding banner ── */}
      {!hasApiKey && (
        <div
          className="flex items-center gap-3 px-5 py-2.5 shrink-0 animate-fade-in-up"
          style={{
            background: 'linear-gradient(90deg, rgba(245,158,11,0.08) 0%, rgba(239,68,68,0.05) 100%)',
            borderBottom: '1px solid rgba(245,158,11,0.18)',
          }}
        >
          <KeyRound size={14} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span className="font-semibold" style={{ color: 'var(--accent-amber)' }}>No API key set.</span>
            {' '}Open{' '}
            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>Settings → API Key</span>
            {' '}and paste your{' '}
            <a
              href="https://openrouter.ai/keys"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
              style={{ color: 'var(--accent-blue-light)' }}
            >
              OpenRouter
            </a>{' '}or{' '}
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
              style={{ color: 'var(--accent-blue-light)' }}
            >
              Groq
            </a>{' '}
            key to start. All requests go directly from your browser — your key stays local.
          </p>
        </div>
      )}

      {/* ── Three-column layout ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: Mic + Transcript */}
        <div
          className="flex flex-col"
          style={{ width: '30%', minWidth: '260px', borderRight: '1px solid var(--border)' }}
        >
          <AudioController />
          <TranscriptColumn />
        </div>

        {/* Middle: Live Suggestions */}
        <div style={{ width: '35%', minWidth: '290px', borderRight: '1px solid var(--border)' }}>
          <SuggestionColumn onSuggestionClick={handleSuggestionClick} />
        </div>

        {/* Right: Chat */}
        <div className="flex-1" style={{ minWidth: '280px' }}>
          <ChatPanel />
        </div>
      </div>
    </div>
  );
}