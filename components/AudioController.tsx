'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useAppStore } from '../lib/store';
import { generateSuggestions, transcribeAudio, detectProvider } from '../lib/groq';
import { Mic, Square, RefreshCw, Loader2, AlertTriangle, Zap, Waves } from 'lucide-react';
import type { SuggestionType } from '../lib/store';

/**
 * Transcription strategy:
 *  • Groq key  → MediaRecorder captures 15-second audio segments → Groq Whisper API
 *                Web Speech API runs in parallel for a live text preview (best-effort, errors silently ignored)
 *  • OR key    → Web Speech API only (accumulate finals, flush every 30 s)
 *
 * Suggestions are generated every ~30 s from the accumulated transcript.
 */

const SEGMENT_MS   = 15_000;  // How often we send audio to Whisper
const SUGGEST_EVERY = 2;      // Generate suggestions every N Whisper segments (= 30 s)
const SUGGEST_MS   = 30_000;  // Suggestion interval for Web-Speech-only mode

export default function AudioController() {
  /* ── Keep a stable ref to the latest store values ── */
  const store = useAppStore();
  const storeRef = useRef(store);
  useEffect(() => { storeRef.current = store; });

  /* ── Refs that live across renders ── */
  const streamRef         = useRef<MediaStream | null>(null);
  const mediaRecorderRef  = useRef<MediaRecorder | null>(null);
  const recognitionRef    = useRef<any>(null);                  // eslint-disable-line
  const segmentTimerRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  const suggTimerRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef      = useRef(SEGMENT_MS / 1000);
  const segmentCountRef   = useRef(0);
  const accumulatedRef    = useRef('');   // text buffered between suggestion cycles
  const processingRef     = useRef(false);
  const isStoppingRef     = useRef(false);

  /* ── UI state ── */
  const [liveText,  setLiveText]  = useState('');
  const [countdown, setCountdown] = useState(SEGMENT_MS / 1000);
  const [error,     setError]     = useState<string | null>(null);
  const [mode,      setMode]      = useState<'whisper' | 'webspeech' | null>(null);

  /* ─────────────────────────────────────────────────────────────────────────
   * SHARED: run suggestions from accumulated text
   * ───────────────────────────────────────────────────────────────────────── */
  const runSuggestions = useCallback(async (isLast = false) => {
    if (processingRef.current) return;
    const text = accumulatedRef.current.trim();
    if (!text) return;

    const { settings, addTranscriptChunk, addSuggestionBatch, setProcessing } = storeRef.current;
    if (!settings.apiKey) return;

    processingRef.current = true;
    setProcessing(true);
    accumulatedRef.current = '';

    try {
      addTranscriptChunk(text);
      const latestTranscript = useAppStore.getState().transcript;
      const recentChunks = latestTranscript.slice(-settings.contextWindowChunks);
      const context = recentChunks.map((c) => c.text).join('\n\n');

      const rawSuggestions = await generateSuggestions(
        settings.apiKey,
        settings.suggestionModel,
        settings.suggestionPrompt,
        context,
      );

      if (rawSuggestions.length > 0) {
        const now = Date.now();
        addSuggestionBatch({
          id: `batch-${now}`,
          suggestions: rawSuggestions.slice(0, 3).map((s, i) => ({
            id: `sug-${now}-${i}`,
            type: (s.type as SuggestionType) || 'question',
            preview: s.preview,
            detailPrompt: s.detailPrompt || s.preview,
            timestamp: now,
          })),
          transcriptSnapshot: context,
          timestamp: now,
        });
      }
    } catch (err) {
      console.error('Suggestion error:', err);
      setError(`AI error: ${(err as Error).message.slice(0, 120)}`);
      setTimeout(() => setError(null), 6000);
    } finally {
      processingRef.current = false;
      storeRef.current.setProcessing(false);
    }
  }, []);

  /* ─────────────────────────────────────────────────────────────────────────
   * WHISPER MODE — process a MediaRecorder audio blob
   * ───────────────────────────────────────────────────────────────────────── */
  const processAudioBlob = useCallback(async (blob: Blob, isLast = false) => {
    if (blob.size < 500) return;
    const { settings } = storeRef.current;
    if (!settings.apiKey || detectProvider(settings.apiKey) !== 'groq') return;

    try {
      const text = await transcribeAudio(settings.apiKey, blob);
      if (!text) return;

      // Append to live display briefly
      setLiveText(text);
      setTimeout(() => setLiveText(''), 3000);

      accumulatedRef.current += (accumulatedRef.current ? ' ' : '') + text;
      segmentCountRef.current += 1;

      const shouldSuggest = isLast || segmentCountRef.current % SUGGEST_EVERY === 0;
      if (shouldSuggest) await runSuggestions(isLast);
    } catch (err) {
      console.error('Whisper error:', err);
      setError(`Transcription error: ${(err as Error).message.slice(0, 120)}`);
      setTimeout(() => setError(null), 6000);
    }
  }, [runSuggestions]);

  /* ─────────────────────────────────────────────────────────────────────────
   * WHISPER MODE — start a fresh 15-second MediaRecorder segment
   * ───────────────────────────────────────────────────────────────────────── */
  const startSegment = useCallback((stream: MediaStream) => {
    const chunks: Blob[] = [];
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : MediaRecorder.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : '';
    const mr = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

    mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
      const stopping = isStoppingRef.current;
      processAudioBlob(blob, stopping);
      // Auto-chain next segment while still recording
      if (!stopping && useAppStore.getState().isRecording && streamRef.current) {
        startSegment(streamRef.current);
      }
    };

    mr.start();
    mediaRecorderRef.current = mr;
  }, [processAudioBlob]);

  /* ─────────────────────────────────────────────────────────────────────────
   * WEB SPEECH MODE — live speech recognition (also used as preview in Whisper mode)
   * ───────────────────────────────────────────────────────────────────────── */
  const startSpeechRecognition = useCallback((
    onFinal?: (text: string) => void,
    silentErrors = false
  ) => {
    const SRClass = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!SRClass) return;

    const recognition = new SRClass();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const t = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          if (onFinal) onFinal(t);
        } else {
          interim += t;
        }
      }
      if (interim) setLiveText(interim);
    };

    recognition.onerror = (event: any) => {
      if (silentErrors) return;  // In Whisper mode, ignore all SR errors
      if (event.error === 'network') {
        setError('Speech recognition requires internet (Google servers). Your Groq key also works — restart to retry.');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setError(`Speech recognition: ${event.error}`);
        setTimeout(() => setError(null), 5000);
      }
    };

    recognition.onend = () => {
      if (useAppStore.getState().isRecording && recognitionRef.current) {
        try { recognitionRef.current.start(); } catch { /* already running */ }
      }
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
    } catch { /* ignore */ }
  }, []);

  /* ─────────────────────────────────────────────────────────────────────────
   * START RECORDING
   * ───────────────────────────────────────────────────────────────────────── */
  const startRecording = useCallback(async () => {
    const { settings, setRecording } = storeRef.current;

    if (!settings.apiKey) {
      alert('Please add your API key in Settings before recording.');
      return;
    }

    setError(null);
    isStoppingRef.current = false;
    segmentCountRef.current = 0;
    accumulatedRef.current = '';

    const isGroq = detectProvider(settings.apiKey) === 'groq';

    if (isGroq) {
      /* ── Whisper Mode ── */
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        streamRef.current = stream;
        setMode('whisper');
        setRecording(true);

        // Start MediaRecorder segments
        startSegment(stream);

        // Start Web Speech API silently for live preview
        startSpeechRecognition(undefined, true /* silentErrors */);

        // Countdown timer (for UI only — segment cycling handled by mr.onstop chain)
        countdownRef.current = SEGMENT_MS / 1000;
        setCountdown(SEGMENT_MS / 1000);
        segmentTimerRef.current = setInterval(() => {
          countdownRef.current -= 1;
          setCountdown(countdownRef.current);
          if (countdownRef.current <= 0) {
            countdownRef.current = SEGMENT_MS / 1000;
            setCountdown(SEGMENT_MS / 1000);
            // Stop current segment → onstop auto-chains next
            if (mediaRecorderRef.current?.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
          }
        }, 1000);
      } catch (err) {
        const msg = (err as Error).message;
        setError(msg.includes('denied') ? 'Microphone access denied — allow mic and try again.' : `Mic error: ${msg}`);
      }
    } else {
      /* ── Web Speech Only Mode (OpenRouter) ── */
      setMode('webspeech');
      setRecording(true);

      startSpeechRecognition((finalText) => {
        accumulatedRef.current += (accumulatedRef.current ? ' ' : '') + finalText.trim();
        setLiveText(accumulatedRef.current);
      });

      // 30-second suggestion cycle
      countdownRef.current = SUGGEST_MS / 1000;
      setCountdown(SUGGEST_MS / 1000);
      suggTimerRef.current = setInterval(() => {
        countdownRef.current -= 1;
        setCountdown(countdownRef.current);
        if (countdownRef.current <= 0) {
          countdownRef.current = SUGGEST_MS / 1000;
          setCountdown(SUGGEST_MS / 1000);
          runSuggestions();
        }
      }, 1000);
    }
  }, [startSegment, startSpeechRecognition, runSuggestions]);

  /* ─────────────────────────────────────────────────────────────────────────
   * STOP RECORDING
   * ───────────────────────────────────────────────────────────────────────── */
  const stopRecording = useCallback(() => {
    isStoppingRef.current = true;

    // Clear timers
    if (segmentTimerRef.current) { clearInterval(segmentTimerRef.current); segmentTimerRef.current = null; }
    if (suggTimerRef.current)    { clearInterval(suggTimerRef.current);    suggTimerRef.current    = null; }

    // Stop Web Speech API
    if (recognitionRef.current) {
      recognitionRef.current.onend = null;
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    storeRef.current.setRecording(false);

    if (mode === 'whisper') {
      // Stop MediaRecorder → onstop will call processAudioBlob(blob, true) as last segment
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      // Stop mic tracks
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    } else {
      // Web Speech mode — run suggestions on remaining text
      runSuggestions(true);
    }

    setLiveText('');
  }, [mode, runSuggestions]);

  /* ── Manual refresh (process now, don't wait for timer) ── */
  const handleManualRefresh = useCallback(() => {
    if (!useAppStore.getState().isRecording) return;
    if (mode === 'whisper') {
      countdownRef.current = SEGMENT_MS / 1000;
      setCountdown(SEGMENT_MS / 1000);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop(); // triggers onstop → processAudioBlob
      }
    } else {
      countdownRef.current = SUGGEST_MS / 1000;
      setCountdown(SUGGEST_MS / 1000);
      runSuggestions();
    }
  }, [mode, runSuggestions]);

  /* ── Cleanup on unmount ── */
  useEffect(() => {
    return () => {
      if (segmentTimerRef.current) clearInterval(segmentTimerRef.current);
      if (suggTimerRef.current)    clearInterval(suggTimerRef.current);
      if (recognitionRef.current) { recognitionRef.current.onend = null; recognitionRef.current.stop(); }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const { isRecording, isProcessing, transcript } = store;
  const intervalLabel = mode === 'whisper' ? `${SEGMENT_MS / 1000}s` : `${SUGGEST_MS / 1000}s`;

  return (
    <div className="flex flex-col shrink-0" style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="flex items-center justify-between px-4 py-3">

        {/* Left: status dot + label */}
        <div className="flex items-center gap-2">
          <div className="relative w-4 h-4 flex items-center justify-center">
            {isRecording && (
              <span
                className="absolute inset-0 rounded-full opacity-40"
                style={{ background: 'var(--accent-rose)', animation: 'pulse-ring 1.5s ease-out infinite' }}
              />
            )}
            <span
              className="w-2.5 h-2.5 rounded-full block"
              style={{ background: isRecording ? 'var(--accent-rose)' : 'var(--text-muted)', transition: 'background 0.3s' }}
            />
          </div>
          <span className="text-xs font-medium" style={{ color: isRecording ? 'var(--accent-rose)' : 'var(--text-muted)' }}>
            {isProcessing ? 'Processing…' : isRecording ? `Listening · ${countdown}s` : 'Mic off'}
          </span>
          {isProcessing && <Loader2 size={12} className="animate-spin" style={{ color: 'var(--accent-blue-light)' }} />}
          {isRecording && mode === 'whisper' && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold"
              style={{ background: 'rgba(168,85,247,0.15)', color: '#c084fc', border: '1px solid rgba(168,85,247,0.3)' }}>
              Whisper
            </span>
          )}
        </div>

        {/* Right: chunk badge + refresh + mic toggle */}
        <div className="flex items-center gap-2">
          <span className="text-xs px-2 py-0.5 rounded-full flex items-center gap-1"
            style={{
              background: transcript.length > 0 ? 'rgba(59,130,246,0.12)' : 'rgba(255,255,255,0.05)',
              color: transcript.length > 0 ? 'var(--accent-blue-light)' : 'var(--text-muted)',
              border: '1px solid var(--border)',
            }}>
            <Zap size={9} />
            {transcript.length} chunk{transcript.length !== 1 ? 's' : ''}
          </span>

          {isRecording && (
            <button onClick={handleManualRefresh} disabled={isProcessing}
              title="Process now — don't wait for next interval"
              className="p-1.5 rounded-lg transition-all disabled:opacity-40"
              style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.2)', color: 'var(--accent-blue-light)' }}>
              <RefreshCw size={14} />
            </button>
          )}

          <button
            onClick={isRecording ? stopRecording : startRecording}
            disabled={isProcessing && !isRecording}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:opacity-50"
            style={isRecording
              ? { background: 'rgba(244,63,94,0.15)', border: '1px solid rgba(244,63,94,0.35)', color: 'var(--accent-rose)' }
              : { background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.35)', color: 'var(--accent-blue-light)' }
            }>
            {isRecording ? <Square size={13} /> : <Mic size={13} />}
            {isRecording ? 'Stop' : 'Start'}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="mx-4 mb-2 px-3 py-2 rounded-lg text-xs flex items-center gap-2"
          style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.25)', color: 'var(--accent-rose)' }}>
          <AlertTriangle size={12} className="shrink-0" />
          {error}
        </div>
      )}

      {/* Live transcript preview */}
      {isRecording && liveText && (
        <div className="px-4 pb-3 -mt-1">
          <div className="text-xs leading-relaxed rounded-lg px-3 py-2 max-h-20 overflow-y-auto"
            style={{ background: 'rgba(59,130,246,0.06)', border: '1px solid rgba(59,130,246,0.12)', color: 'var(--text-secondary)' }}>
            <Waves size={10} className="inline mr-1.5 opacity-60" />
            {liveText.slice(-300)}
          </div>
        </div>
      )}

      {/* Idle hint when recording but nothing heard yet */}
      {isRecording && !liveText && !error && (
        <div className="px-4 pb-3 -mt-1">
          <div className="text-xs rounded-lg px-3 py-2 text-center"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', color: 'var(--text-muted)' }}>
            🎙 Listening… speak clearly. Transcript saved every {intervalLabel}.
          </div>
        </div>
      )}
    </div>
  );
}