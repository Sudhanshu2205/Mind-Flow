'use client';
import { useEffect, useRef } from 'react';
import { useAppStore } from '../lib/store';
import { FileText } from 'lucide-react';

export default function TranscriptColumn() {
  const { transcript, isRecording } = useAppStore();
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new chunks arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      {/* Column header */}
      <div
        className="flex items-center justify-between px-4 py-3 shrink-0"
        style={{ borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <FileText size={14} style={{ color: 'var(--accent-blue-light)' }} />
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            Transcript
          </span>
        </div>
        <span
          className="text-xs px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}
        >
          {transcript.length} {transcript.length === 1 ? 'chunk' : 'chunks'}
        </span>
      </div>

      {/* Transcript list */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {transcript.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center"
              style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)' }}
            >
              <FileText size={22} style={{ color: 'var(--accent-blue-light)', opacity: 0.6 }} />
            </div>
            <p className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              {isRecording
                ? 'Listening… transcript will appear every ~30s'
                : 'Start the mic to begin transcribing'}
            </p>
          </div>
        ) : (
          transcript.map((chunk, idx) => (
            <div
              key={chunk.id}
              className="animate-fade-slide-in"
              style={{ animationDelay: `${Math.min(idx * 20, 200)}ms` }}
            >
              <div
                className="text-xs mb-1"
                style={{ color: 'var(--text-muted)' }}
              >
                {new Date(chunk.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
              <div
                className="rounded-xl px-3 py-2.5 text-sm leading-relaxed"
                style={{
                  background: idx === transcript.length - 1
                    ? 'rgba(59,130,246,0.08)'
                    : 'rgba(255,255,255,0.03)',
                  border: idx === transcript.length - 1
                    ? '1px solid rgba(59,130,246,0.2)'
                    : '1px solid var(--border)',
                  color: idx === transcript.length - 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {chunk.text}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
