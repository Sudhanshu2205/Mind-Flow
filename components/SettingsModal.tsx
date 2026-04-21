'use client';
import { useState, useEffect } from 'react';
import { useAppStore } from '../lib/store';
import { testApiKey, detectProvider } from '../lib/groq';
import {
  Settings, X, Eye, EyeOff, Key, Cpu, SlidersHorizontal,
  FileText, CheckCircle2, AlertCircle, ExternalLink, Copy, Check, Loader2
} from 'lucide-react';
import type { AppSettings } from '../lib/store';

// ─── Available Models (per provider) ──────────────────────────────────────────

interface ModelInfo {
  id: string; name: string; badge: string; badgeColor: string;
  description: string; speed: number; quality: number;
}

const OPENROUTER_MODELS: ModelInfo[] = [
  { id: 'meta-llama/llama-3.3-70b-instruct', name: 'Llama 3.3', badge: '70B', badgeColor: '#a855f7', description: 'Best reasoning & quality. Recommended.', speed: 4, quality: 5 },
  { id: 'meta-llama/llama-3.1-70b-instruct', name: 'Llama 3.1', badge: '70B', badgeColor: '#3b82f6', description: 'Fast & balanced. Great all-rounder.', speed: 4, quality: 4 },
  { id: 'mistralai/mixtral-8x7b-instruct', name: 'Mixtral', badge: '8×7B', badgeColor: '#f59e0b', description: 'Large context window. Fast.', speed: 5, quality: 3 },
  { id: 'google/gemini-2.0-flash-001', name: 'Gemini Flash', badge: 'Fast', badgeColor: '#14b8a6', description: 'Google Gemini. Very fast responses.', speed: 5, quality: 4 },
  { id: 'deepseek/deepseek-r1:free', name: 'DeepSeek R1', badge: 'Free', badgeColor: '#22c55e', description: 'Free tier. Great for testing.', speed: 3, quality: 4 },
];

const GROQ_MODELS: ModelInfo[] = [
  { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3', badge: '70B', badgeColor: '#a855f7', description: 'Best quality & reasoning. Recommended.', speed: 4, quality: 5 },
  { id: 'llama-3.1-8b-instant', name: 'Llama 3.1', badge: '8B', badgeColor: '#3b82f6', description: 'Ultra-fast. Great for low latency.', speed: 5, quality: 3 },
  { id: 'llama-4-scout-17b-16e-instruct', name: 'Llama 4 Scout', badge: '17B', badgeColor: '#14b8a6', description: 'Newer architecture. High throughput.', speed: 5, quality: 4 },
  { id: 'mixtral-8x7b-32768', name: 'Mixtral', badge: '8×7B', badgeColor: '#f59e0b', description: 'Largest context window (32k). Fast.', speed: 5, quality: 3 },
];

function getModels(apiKey: string): ModelInfo[] {
  return detectProvider(apiKey) === 'groq' ? GROQ_MODELS : OPENROUTER_MODELS;
}

// ─── Tab definition ───────────────────────────────────────────────────────────

type Tab = 'api' | 'models' | 'context' | 'prompts';

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'api',     label: 'API Key',  icon: <Key size={13} /> },
  { id: 'models',  label: 'Models',   icon: <Cpu size={13} /> },
  { id: 'context', label: 'Context',  icon: <SlidersHorizontal size={13} /> },
  { id: 'prompts', label: 'Prompts',  icon: <FileText size={13} /> },
];

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SettingsModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('api');
  const { settings, updateSettings } = useAppStore();
  const [local, setLocal] = useState<AppSettings>({ ...settings });

  // Show a pulsing badge on the header button when no API key is set
  const hasKey = Boolean(settings.apiKey.trim());

  const openModal = () => {
    setLocal({ ...settings });
    setActiveTab('api');
    setIsOpen(true);
  };

  const handleSave = () => {
    updateSettings(local);
    setIsOpen(false);
  };

  const handleCancel = () => {
    setLocal({ ...settings });
    setIsOpen(false);
  };

  // Keyboard: Escape to close
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') handleCancel(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  return (
    <>
      {/* ── Header trigger button ── */}
      <button
        onClick={openModal}
        className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
        style={{
          background: hasKey ? 'rgba(255,255,255,0.06)' : 'rgba(245,158,11,0.12)',
          border: hasKey ? '1px solid var(--border)' : '1px solid rgba(245,158,11,0.35)',
          color: hasKey ? 'var(--text-secondary)' : 'var(--accent-amber)',
        }}
        title={hasKey ? 'Settings' : 'Add your Groq API key to get started'}
      >
        <Settings size={13} />
        Settings
        {!hasKey && (
          <span
            className="absolute -top-1 -right-1 w-2 h-2 rounded-full animate-pulse"
            style={{ background: 'var(--accent-amber)' }}
          />
        )}
      </button>

      {/* ── Modal ── */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center"
          style={{ background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)', padding: '32px 16px 16px' }}
          onClick={(e) => { if (e.target === e.currentTarget) handleCancel(); }}
        >
          <div
            className="w-full flex flex-col"
            style={{
              maxWidth: '680px',
              maxHeight: 'calc(100vh - 48px)',
              background: 'rgba(10,16,28,0.98)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '20px',
              boxShadow: '0 32px 64px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.04)',
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* ── Modal header ── */}
            <div
              className="flex items-center justify-between px-6 py-4 shrink-0"
              style={{ borderBottom: '1px solid var(--border)' }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, rgba(59,130,246,0.3), rgba(168,85,247,0.3))', border: '1px solid rgba(99,102,241,0.3)' }}
                >
                  <Settings size={15} style={{ color: 'var(--accent-blue-light)' }} />
                </div>
                <div>
                  <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Settings</h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Configure MindFlow for your session</p>
                </div>
              </div>
              <button
                onClick={handleCancel}
                className="w-8 h-8 rounded-xl flex items-center justify-center transition-all hover:opacity-80"
                style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
              >
                <X size={15} />
              </button>
            </div>

            {/* ── Tab bar ── */}
            <div
              className="flex gap-0.5 px-4 pt-3 shrink-0"
              style={{ borderBottom: '1px solid var(--border)' }}
            >
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium transition-all relative"
                  style={{
                    background: activeTab === tab.id ? 'rgba(59,130,246,0.12)' : 'transparent',
                    color: activeTab === tab.id ? 'var(--accent-blue-light)' : 'var(--text-muted)',
                    borderRadius: '8px 8px 0 0',
                    borderBottom: activeTab === tab.id ? '2px solid #3b82f6' : '2px solid transparent',
                    paddingBottom: '10px',
                  }}
                >
                  {tab.icon}
                  {tab.label}
                  {tab.id === 'api' && !hasKey && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 ml-0.5 shrink-0" />
                  )}
                </button>
              ))}
            </div>

            {/* ── Tab content (scrollable) ── */}
            <div className="flex-1 overflow-y-auto">
              <div className="px-6 py-5">
                {activeTab === 'api'     && <ApiKeyTab     local={local} setLocal={setLocal} />}
                {activeTab === 'models'  && <ModelsTab     local={local} setLocal={setLocal} />}
                {activeTab === 'context' && <ContextTab    local={local} setLocal={setLocal} />}
                {activeTab === 'prompts' && <PromptsTab    local={local} setLocal={setLocal} />}
              </div>
            </div>

            {/* ── Footer ── */}
            <div
              className="flex items-center justify-between px-6 py-4 shrink-0"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Key is stored in memory only · never sent to our servers
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCancel}
                  className="px-4 py-2 rounded-xl text-xs font-medium transition-all hover:opacity-80"
                  style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  className="px-5 py-2 rounded-xl text-xs font-semibold transition-all hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, #3b82f6, #6366f1)', color: '#fff', boxShadow: '0 4px 12px rgba(59,130,246,0.35)' }}
                >
                  Save & Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ─── Tab: API Key ─────────────────────────────────────────────────────────────

function ApiKeyTab({ local, setLocal }: TabProps) {
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const hasKey = Boolean(local.apiKey.trim());
  const provider = hasKey ? detectProvider(local.apiKey) : null;

  const copyKey = () => {
    navigator.clipboard.writeText(local.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // When the key changes provider, auto-switch models to sensible defaults
  const handleKeyChange = (newKey: string) => {
    setTestResult(null);
    const newProvider = newKey.trim() ? detectProvider(newKey) : null;
    const prevProvider = local.apiKey.trim() ? detectProvider(local.apiKey) : null;
    if (newProvider && newProvider !== prevProvider) {
      const defaults = newProvider === 'groq'
        ? { suggestionModel: 'llama-3.3-70b-versatile', chatModel: 'llama-3.3-70b-versatile' }
        : { suggestionModel: 'meta-llama/llama-3.3-70b-instruct', chatModel: 'meta-llama/llama-3.3-70b-instruct' };
      setLocal({ ...local, apiKey: newKey, ...defaults });
    } else {
      setLocal({ ...local, apiKey: newKey });
    }
  };

  const handleTest = async () => {
    if (!hasKey) return;
    setTesting(true);
    setTestResult(null);
    const models = getModels(local.apiKey);
    const model = local.suggestionModel || models[0]?.id || 'meta-llama/llama-3.1-70b-instruct';
    const err = await testApiKey(local.apiKey, model);
    setTestResult(err ? { ok: false, msg: err } : { ok: true, msg: `Key works! Connected to ${provider === 'groq' ? 'Groq' : 'OpenRouter'}.` });
    setTesting(false);
  };

  return (
    <div className="space-y-6">
      {/* Status banner */}
      <div
        className="flex items-center gap-3 rounded-xl p-4"
        style={
          hasKey
            ? { background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }
            : { background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.2)' }
        }
      >
        {hasKey
          ? <CheckCircle2 size={18} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
          : <AlertCircle  size={18} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />}
        <div>
          <p className="text-xs font-semibold" style={{ color: hasKey ? 'var(--accent-green)' : 'var(--accent-amber)' }}>
            {hasKey ? 'API key is set — ready to go' : 'No API key — paste yours below to get started'}
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {hasKey
              ? `Provider: ${provider === 'groq' ? 'Groq' : 'OpenRouter'}  ·  Key: ${local.apiKey.slice(0, 7)}…${local.apiKey.slice(-4)}`
              : 'Supports both Groq (gsk_…) and OpenRouter (sk-or-…) keys.'}
          </p>
        </div>
      </div>

      {/* Key input */}
      <div>
        <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
          API Key <span style={{ color: 'var(--accent-rose)' }}>*</span>
        </label>
        <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
          Get a key from{' '}
          <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5" style={{ color: 'var(--accent-blue-light)' }}>Groq <ExternalLink size={11} /></a>
          {' '}or{' '}
          <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5" style={{ color: 'var(--accent-blue-light)' }}>OpenRouter <ExternalLink size={11} /></a>
        </p>
        <div className="relative">
          <input
            type={showKey ? 'text' : 'password'}
            value={local.apiKey}
            onChange={(e) => handleKeyChange(e.target.value)}
            placeholder="gsk_… or sk-or-v1-…"
            className="w-full pl-4 pr-20 py-3 rounded-xl text-sm font-mono"
            style={fieldStyle}
            autoComplete="off"
            spellCheck={false}
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {hasKey && (
              <button type="button" onClick={copyKey} className="p-1.5 rounded-lg transition-all" style={{ color: copied ? 'var(--accent-green)' : 'var(--text-muted)', background: 'rgba(255,255,255,0.06)' }} title="Copy key">
                {copied ? <Check size={13} /> : <Copy size={13} />}
              </button>
            )}
            <button type="button" onClick={() => setShowKey((v) => !v)} className="p-1.5 rounded-lg transition-all" style={{ color: 'var(--text-muted)', background: 'rgba(255,255,255,0.06)' }} title={showKey ? 'Hide key' : 'Show key'}>
              {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
          </div>
        </div>
      </div>

      {/* Test Key button */}
      {hasKey && (
        <div className="space-y-2">
          <button
            onClick={handleTest}
            disabled={testing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-60"
            style={{ background: 'rgba(59,130,246,0.15)', border: '1px solid rgba(59,130,246,0.3)', color: 'var(--accent-blue-light)' }}
          >
            {testing ? <Loader2 size={13} className="animate-spin" /> : <Key size={13} />}
            {testing ? 'Testing…' : 'Test API Key'}
          </button>
          {testResult && (
            <div
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
              style={testResult.ok
                ? { background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)', color: 'var(--accent-green)' }
                : { background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.25)', color: 'var(--accent-rose)' }
              }
            >
              {testResult.ok ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
              {testResult.msg}
            </div>
          )}
        </div>
      )}

      {/* Env hint */}
      <div className="rounded-xl p-4 text-xs space-y-2" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)' }}>
        <p className="font-semibold" style={{ color: 'var(--text-secondary)' }}>💡 Tip — skip typing every time</p>
        <p style={{ color: 'var(--text-muted)' }}>
          Add your key to <code className="px-1 py-0.5 rounded text-xs" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--accent-blue-light)' }}>.env.local</code> in the project root:
        </p>
        <pre className="rounded-lg px-3 py-2 text-xs overflow-x-auto" style={{ background: 'rgba(0,0,0,0.4)', color: '#98d6b0', border: '1px solid rgba(255,255,255,0.07)' }}>{`NEXT_PUBLIC_GROQ_API_KEY=gsk_… or sk-or-v1-…`}</pre>
        <p style={{ color: 'var(--text-muted)' }}>Restart the dev server after saving the file.</p>
      </div>
    </div>
  );
}

// ─── Tab: Models ──────────────────────────────────────────────────────────────

function ModelsTab({ local, setLocal }: TabProps) {
  const models = getModels(local.apiKey);
  const provider = detectProvider(local.apiKey);
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.15)' }}>
        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Showing models for</span>
        <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: 'rgba(59,130,246,0.2)', color: 'var(--accent-blue-light)' }}>{provider === 'groq' ? 'Groq' : 'OpenRouter'}</span>
      </div>
      <ModelSelector
        label="Suggestion Model"
        hint="Used every ~30s to generate the 3 live suggestion cards from your transcript"
        value={local.suggestionModel}
        onChange={(v) => setLocal({ ...local, suggestionModel: v })}
        models={models}
      />
      <div style={{ height: '1px', background: 'var(--border)' }} />
      <ModelSelector
        label="Chat Model"
        hint="Used for expanded card answers and typed chat messages"
        value={local.chatModel}
        onChange={(v) => setLocal({ ...local, chatModel: v })}
        models={models}
      />

      {/* Custom model input */}
      <div>
        <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>Custom model ID</p>
        <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
          Selecting a card above auto-fills both fields. You can also type any {provider === 'groq' ? 'Groq' : 'OpenRouter'} model ID directly.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Suggestion</p>
            <input
              value={local.suggestionModel}
              onChange={(e) => setLocal({ ...local, suggestionModel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs font-mono"
              style={fieldStyle}
              placeholder="e.g. meta-llama/llama-3.1-70b-instruct"
            />
          </div>
          <div>
            <p className="text-xs mb-1" style={{ color: 'var(--text-muted)' }}>Chat</p>
            <input
              value={local.chatModel}
              onChange={(e) => setLocal({ ...local, chatModel: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs font-mono"
              style={fieldStyle}
              placeholder="e.g. meta-llama/llama-3.1-70b-instruct"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ModelSelector({
  label, hint, value, onChange, models
}: {
  label: string; hint: string; value: string; onChange: (v: string) => void; models: ModelInfo[];
}) {
  return (
    <div>
      <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--text-secondary)' }}>{label}</p>
      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>{hint}</p>
      <div className="grid grid-cols-2 gap-2">
        {models.map((m) => {
          const isSelected = value === m.id;
          return (
            <button
              key={m.id}
              onClick={() => onChange(m.id)}
              className="text-left rounded-xl p-3 transition-all"
              style={{
                background: isSelected ? `rgba(${hexToRgb(m.badgeColor)},0.12)` : 'rgba(255,255,255,0.03)',
                border: isSelected ? `1px solid ${m.badgeColor}55` : '1px solid var(--border)',
                outline: isSelected ? `1px solid ${m.badgeColor}33` : 'none',
              }}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold" style={{ color: isSelected ? m.badgeColor : 'var(--text-primary)' }}>
                  {m.name}
                </span>
                <span
                  className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                  style={{ background: `${m.badgeColor}22`, color: m.badgeColor, border: `1px solid ${m.badgeColor}44` }}
                >
                  {m.badge}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{m.description}</p>
              <div className="flex items-center gap-3 mt-2">
                <StarRow label="Speed"   value={m.speed}   color={m.badgeColor} />
                <StarRow label="Quality" value={m.quality} color={m.badgeColor} />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StarRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-1">
      <span className="text-[9px]" style={{ color: 'var(--text-muted)' }}>{label}</span>
      {[1,2,3,4,5].map((i) => (
        <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i <= value ? color : 'rgba(255,255,255,0.1)' }} />
      ))}
    </div>
  );
}

// ─── Tab: Context ─────────────────────────────────────────────────────────────

function ContextTab({ local, setLocal }: TabProps) {
  return (
    <div className="space-y-5">
      <SliderField
        label="Suggestion Context"
        hint="Number of recent transcript chunks (~30s each) fed to the suggestions model. More chunks = better context, slightly slower."
        value={local.contextWindowChunks}
        min={1} max={15}
        onChange={(v) => setLocal({ ...local, contextWindowChunks: v })}
        accentColor="#a855f7"
        suffix="chunks"
        derivedLabel={`~${local.contextWindowChunks * 30}s of conversation`}
      />
      <div style={{ height: '1px', background: 'var(--border)' }} />
      <SliderField
        label="Expanded Answer Context"
        hint="Number of transcript chunks injected when you click a suggestion card. More = richer answers. Uses full session if higher than total chunks."
        value={local.expandedAnswerContextChunks}
        min={1} max={30}
        onChange={(v) => setLocal({ ...local, expandedAnswerContextChunks: v })}
        accentColor="#3b82f6"
        suffix="chunks"
        derivedLabel={`~${local.expandedAnswerContextChunks * 30}s of conversation`}
      />
    </div>
  );
}

function SliderField({
  label, hint, value, min, max, onChange, accentColor, suffix, derivedLabel
}: {
  label: string; hint: string; value: number; min: number; max: number;
  onChange: (v: number) => void; accentColor: string; suffix: string; derivedLabel: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>{label}</p>
        <div className="flex items-center gap-2">
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{derivedLabel}</span>
          <span
            className="text-xs font-bold px-2 py-0.5 rounded-lg"
            style={{ background: `${accentColor}20`, color: accentColor, border: `1px solid ${accentColor}30` }}
          >
            {value} {suffix}
          </span>
        </div>
      </div>
      <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>{hint}</p>
      <div className="relative flex items-center">
        <input
          type="range"
          min={min} max={max} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to right, ${accentColor} ${pct}%, rgba(255,255,255,0.1) ${pct}%)`,
            accentColor,
          }}
        />
      </div>
      <div className="flex justify-between mt-1">
        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{min}</span>
        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{max}</span>
      </div>
    </div>
  );
}

// ─── Tab: Prompts ─────────────────────────────────────────────────────────────

function PromptsTab({ local, setLocal }: TabProps) {
  return (
    <div className="space-y-5">
      <PromptField
        label="Live Suggestions Prompt"
        hint="System prompt for the 3 suggestion cards generated every ~30s"
        value={local.suggestionPrompt}
        rows={7}
        onChange={(v) => setLocal({ ...local, suggestionPrompt: v })}
        accentColor="#a855f7"
      />
      <div style={{ height: '1px', background: 'var(--border)' }} />
      <PromptField
        label="Expanded Answer Prompt"
        hint="System prompt used when a suggestion card is clicked (full transcript is injected automatically)"
        value={local.expandedAnswerPrompt}
        rows={5}
        onChange={(v) => setLocal({ ...local, expandedAnswerPrompt: v })}
        accentColor="#3b82f6"
      />
      <div style={{ height: '1px', background: 'var(--border)' }} />
      <PromptField
        label="Chat System Prompt"
        hint="System prompt for manually typed chat messages"
        value={local.chatPrompt}
        rows={4}
        onChange={(v) => setLocal({ ...local, chatPrompt: v })}
        accentColor="#14b8a6"
      />
    </div>
  );
}

function PromptField({
  label, hint, value, rows, onChange, accentColor
}: {
  label: string; hint: string; value: string; rows: number;
  onChange: (v: string) => void; accentColor: string;
}) {
  const charCount = value.length;
  return (
    <div>
      <div className="flex items-center justify-between mb-0.5">
        <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>{label}</p>
        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{charCount} chars</span>
      </div>
      <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>{hint}</p>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="w-full px-4 py-3 rounded-xl text-xs font-mono resize-y leading-relaxed"
        style={{
          ...fieldStyle,
          borderColor: `${accentColor}30`,
        }}
        onFocus={(e) => { e.target.style.borderColor = `${accentColor}60`; e.target.style.boxShadow = `0 0 0 2px ${accentColor}15`; }}
        onBlur={(e) => { e.target.style.borderColor = `${accentColor}30`; e.target.style.boxShadow = 'none'; }}
      />
    </div>
  );
}

// ─── Shared types & helpers ───────────────────────────────────────────────────

interface TabProps {
  local: AppSettings;
  setLocal: (s: AppSettings) => void;
}

const fieldStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: 'var(--text-primary)',
  outline: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
};

/** Convert a 6-char hex color to "r,g,b" for rgba() usage */
function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r},${g},${b}`;
}