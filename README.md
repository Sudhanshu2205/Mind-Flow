# MindFlow — Live Meeting Copilot

A real-time AI meeting copilot built for the TwinMind Live Suggestions Assignment. Listen to a conversation with your mic, get 3 live AI suggestions every ~30 seconds, click any card for a detailed expanded answer, and ask follow-up questions in chat.

## Live Demo
> **URL:** _(paste your Vercel/Netlify URL here after deployment)_

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript (strict mode, zero `any`) |
| State | Zustand |
| AI — Transcription | Groq Whisper Large V3 |
| AI — Suggestions & Chat | Groq `moonshotai/kimi-k2-instruct` (120B) |
| Styling | Tailwind CSS + CSS custom properties |
| Icons | Lucide React |
| Deployment | Vercel / Netlify |

---

## Setup

```bash
# 1. Clone
git clone <your-repo-url>
cd MindFlow

# 2. Install
npm install

# 3. Run dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**You'll need a Groq API key.** Get one free at [console.groq.com](https://console.groq.com).

Paste it in **Settings** (top-right). Your key is stored in memory only — never sent to our servers. All API calls go directly to Groq from your browser.

---

## How It Works

### Audio Pipeline
1. `getUserMedia()` opens the mic stream
2. `MediaRecorder` collects audio chunks (WebM/Opus)
3. Every **30 seconds** the current chunk is stopped, sent to **Whisper Large V3** for transcription, and a new chunk starts immediately (no gap)
4. A **manual refresh button** lets you process the current chunk on demand
5. The transcribed text is appended to the left panel and used as context for suggestions

### Suggestion Generation
- The **N most recent transcript chunks** (default: 4, ~2 minutes) are concatenated and sent to the LLM
- The system prompt instructs the model to output exactly **3 JSON objects**, each with:
  - `type`: `question | talking_point | fact_check | clarification | answer`
  - `preview`: A standalone-useful 1-2 sentence card preview
  - `detailPrompt`: The instruction sent to the chat model when the card is clicked
- The model decides the **mix of types** based on what the conversation needs right now:
  - If a question was just asked → prioritize an `answer`
  - If a debatable claim appeared → add a `fact_check`
  - Exploratory conversation → lean on `question` + `talking_point`

### Chat
- Clicking a suggestion sets `pendingSuggestion` in the Zustand store
- `ChatPanel` watches this field via `useEffect`, sends the `detailPrompt` to the LLM using a **separate, longer-context system prompt** that injects the full transcript
- Manual chat uses the general chat system prompt
- Responses **stream token-by-token** using an `async generator` over the Groq streaming API
- Each message renders with a live blinking cursor while streaming

### Export
The **Export** button generates a JSON file with:
- Full transcript (chunked, with timestamps)
- All suggestion batches (with timestamps and transcript snapshots)
- Full chat history (with timestamps)
- Settings snapshot (API key redacted)

---

## Prompt Strategy

### Why these types?
The 5 suggestion types (`question`, `talking_point`, `fact_check`, `clarification`, `answer`) cover the full utility space of what a meeting copilot should surface. The model is prompted to pick contextually — not randomly.

### Why not static type assignments?
Forcing a fixed type per slot (e.g., "slot 1 is always a question") degrades quality. The model understands conversation context better than a rule engine. We let it decide the optimal mix.

### Context windows
- **Suggestions**: Last 4 chunks (~2 minutes). Fresh enough to be relevant, enough history to understand flow.
- **Expanded answers**: All chunks (full session). When a user clicks, they want depth — short context would miss important background.
- **Chat**: Full transcript injected in system prompt. Every chat message has the full meeting context.

### Latency choices
- Groq is used exclusively — it's 10–50× faster than OpenAI for the same model class
- Suggestions use `response_format` omitted (JSON mode was less reliable than prompt-enforced JSON with this model)
- Chat streaming starts in <500ms typically

---

## Deployment

### Vercel (recommended)
```bash
npm install -g vercel
vercel deploy
```
Or connect your GitHub repo at [vercel.com](https://vercel.com) and it auto-deploys.

### Netlify
```bash
npm run build
netlify deploy --prod --dir=.next
```

### Self-hosted
```bash
npm run build
npm start          # runs on port 3000
```

No environment variables needed — all secrets are entered at runtime by the user.

---

## Project Structure

```
├── app/
│   ├── layout.tsx          # Root layout
│   ├── page.tsx            # Main 3-column layout + export handler
│   ├── globals.css         # Dark theme CSS + animations
│   └── api/export/route.ts # Export API route (server-side hook)
├── components/
│   ├── AudioController.tsx  # Mic start/stop + 30s chunking + countdown
│   ├── TranscriptColumn.tsx # Read-only live transcript with timestamps
│   ├── SuggestionColumn.tsx # Suggestion batch cards with type badges
│   ├── ChatPanel.tsx        # Streaming chat + suggestion click handler
│   └── SettingsModal.tsx    # API key + model + prompt configuration
└── lib/
    ├── store.ts    # Zustand store with all types and default prompts
    ├── groq.ts     # Groq API wrappers (transcribe, suggestions, chat stream)
    └── prompts.ts  # Dynamic system prompt builders
```

---

## Tradeoffs

| Decision | Rationale |
|---|---|
| All client-side API calls | No backend needed, zero cold-start latency, simpler deployment. Risk: key visible in network tab (acceptable since user owns the key) |
| Zustand over React Context | Less boilerplate for cross-component state; `useAppStore.getState()` outside React useful in async callbacks |
| Generator-based streaming | Cleaner than raw `for await` over SDK stream; testable; auto-handles backpressure |
| No JSON mode for suggestions | Kimi K2 follows the JSON prompt reliably with a JSON array example; JSON mode adds a round-trip and sometimes truncates |
| MediaRecorder restart pattern | Stop → onstop → process → restart (vs. requestData) avoids partial-chunk issues with WebM container format |
