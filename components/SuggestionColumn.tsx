'use client';
import { useAppStore } from '../lib/store';
import { Sparkles, RefreshCw, Loader2, ChevronRight } from 'lucide-react';
import type { Suggestion, SuggestionBatch, SuggestionType } from '../lib/store';

interface Props {
  onSuggestionClick: (suggestion: Suggestion) => void;
}

const TYPE_META: Record<SuggestionType, { label: string; emoji: string }> = {
  question:      { label: 'Question',      emoji: '❓' },
  talking_point: { label: 'Talking Point', emoji: '💡' },
  fact_check:    { label: 'Fact Check',    emoji: '🔍' },
  clarification: { label: 'Clarification', emoji: '📌' },
  answer:        { label: 'Answer',        emoji: '✅' },
};

function SuggestionCard({
  suggestion,
  onClick,
  isRecent,
}: {
  suggestion: Suggestion;
  onClick: () => void;
  isRecent: boolean;
}) {
  const meta = TYPE_META[suggestion.type] ?? { label: suggestion.type, emoji: '💬' };

  return (
    <button
      onClick={onClick}
      className={`w-full text-left rounded-xl p-3 transition-all group ${isRecent ? 'animate-fade-slide-in' : ''}`}
      style={{
        background: 'rgba(255,255,255,0.035)',
        border: '1px solid var(--border)',
        cursor: 'pointer',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.06)';
        (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(255,255,255,0.14)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = 'rgba(255,255,255,0.035)';
        (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border)';
      }}
    >
      {/* Type badge */}
      <div className="flex items-center justify-between mb-2">
        <span
          className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border type-badge-${suggestion.type}`}
        >
          <span>{meta.emoji}</span>
          {meta.label}
        </span>
        <ChevronRight
          size={12}
          className="opacity-0 group-hover:opacity-60 transition-opacity"
          style={{ color: 'var(--text-secondary)' }}
        />
      </div>

      {/* Preview text */}
      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
        {suggestion.preview}
      </p>

      <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>
        Click for detailed answer →
      </p>
    </button>
  );
}

export default function SuggestionColumn({ onSuggestionClick }: Props) {
  const { suggestionBatches, isProcessing, isRecording } = useAppStore();

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <Sparkles size={14} style={{ color: 'var(--accent-purple)' }} />
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Live Suggestions
          </span>
        </div>
        <div className="flex items-center gap-2">
          {isProcessing && (
            <Loader2 size={12} className="animate-spin" style={{ color: 'var(--accent-blue-light)' }} />
          )}
          <span
            className="text-xs px-2 py-0.5 rounded-full"
            style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
          >
            {suggestionBatches.length} {suggestionBatches.length === 1 ? 'batch' : 'batches'}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {suggestionBatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(168,85,247,0.1)', border: '1px solid rgba(168,85,247,0.2)' }}
            >
              <Sparkles size={22} style={{ color: 'var(--accent-purple)', opacity: 0.6 }} />
            </div>
            <p className="text-sm text-center max-w-[220px]" style={{ color: 'var(--text-muted)' }}>
              {isRecording
                ? 'Suggestions will appear after the first transcript chunk (~30s)'
                : 'Start the mic to get live AI suggestions'}
            </p>
          </div>
        ) : (
          suggestionBatches.map((batch: SuggestionBatch, batchIdx: number) => (
            <div key={batch.id} className="space-y-2.5">
              {/* Batch timestamp header */}
              <div className="flex items-center gap-2">
                <RefreshCw size={10} style={{ color: 'var(--text-muted)' }} />
                <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {new Date(batch.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  {batchIdx === 0 && (
                    <span
                      className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase"
                      style={{ background: 'rgba(59,130,246,0.15)', color: 'var(--accent-blue-light)' }}
                    >
                      Latest
                    </span>
                  )}
                </span>
              </div>

              {/* Suggestion cards */}
              {batch.suggestions.map((sug: Suggestion) => (
                <SuggestionCard
                  key={sug.id}
                  suggestion={sug}
                  onClick={() => onSuggestionClick(sug)}
                  isRecent={batchIdx === 0}
                />
              ))}
            </div>
          ))
        )}
      </div>
    </div>
  );
}