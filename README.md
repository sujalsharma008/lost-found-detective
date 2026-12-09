# Lost & Found Detective

An AI-powered campus **Lost & Found** platform built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Google Gemini** (`@google/genai`).

## How It Solves the Problem

Campus lost-and-found desks rely on manual spreadsheets and generic descriptions, leading to missed matches and disputes over item ownership. **Lost & Found Detective** automates the entire recovery lifecycle through four specialized agents:

1. **Extraction Agent (`lib/agents/extraction-agent.ts`)**: Inspects uploaded photos and descriptions using Gemini multimodal structured output (`responseSchema`) to extract `{ category, colour, brand, uniqueMarks, summary, hiddenDetails }`. Results are SHA-256 content-hash cached so duplicate payloads never trigger redundant Gemini calls.
2. **Matching Agent (`lib/agents/matching-agent.ts`)**: Compares a newly reported item against active opposite-type items (`lost` vs. `found`) in a single batched Gemini call, then combines Gemini's semantic/visual similarity (`65%`) with deterministic campus spatial proximity (`20%`) and temporal gap compatibility (`15%`). Only pairs scoring **above 60** are surfaced as qualifying matches, with an explainable reason.
3. **Verification Agent (`lib/agents/verification-agent.ts`)**: Generates **3 non-leading ownership questions** from the **found** item's private/hidden details (expected criteria are strictly kept server-side and never exposed to claimants). Gemini evaluates the claimant's answers (`verified`, `confidence`, `reasoning`) and issues a pickup desk location and unique pickup code (`LFD-...`) upon verification.
4. **Notification Agent & Status Tracker**: Dispatches in-app alerts (match found, verification result, pickup details) with an accessible `aria-live="polite"` region and tracks every item through 5 stages:
   `Reported` → `Matched` → `Verification Pending` → `Verified` → `Recovered`.

An **Agent Activity Log** (`/activity`) records every agent step, cache hit, model name, and latency.

---

## Architecture

```text
app/
  page.tsx                  # Dashboard & 5-stage item tracker (6 lost + 6 found demo items)
  report/page.tsx           # Report Lost / Report Found form with client-side image resizing
  matches/page.tsx          # Qualifying matches (> 60) & 3-question ownership verification
  activity/page.tsx         # Real-time Agent Activity Log
  api/                      # Rate-limited, Zod-validated REST endpoints
lib/
  agents/                   # GeminiClient (@google/genai), Extraction, Matching, Verification
  services/                 # Campus location graph, deterministic scoring, seed data, LostFoundService
  repositories/             # LostFoundRepository interface + MemoryRepository + optional FirestoreRepository
  validation/               # Zod schemas & image MIME/size enforcement
  security/                 # Sliding-window IP rate limiter & response sanitization
tests/                      # Vitest suite (scoring, validation, mocked Gemini verification & caching)
```

---

## Local Setup

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env.local` and add your Gemini API key:
```bash
cp .env.example .env.local
```
Set `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-2.5-flash`) in `.env.local`.
*(If `GEMINI_API_KEY` is omitted, the app safely falls back to local deterministic heuristics and logs `fallback` in the Agent Activity Log so you can still explore the UI.)*

### 3. Run locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Run tests
```bash
npm test
```

---

## Optional Google Cloud Persistence & Cloud Run Deployment

### Optional Firestore
Set these environment variables to persist data in Google Cloud Firestore instead of the default in-memory store:
- `USE_FIRESTORE=true`
- `FIRESTORE_PROJECT_ID=<your-gcp-project-id>`

### Deploy to Cloud Run
The included multi-stage `Dockerfile` builds Next.js `output: 'standalone'`, runs as a non-root user, and listens on `PORT=8080`:
```bash
gcloud run deploy lost-and-found-detective \
  --source . \
  --port 8080 \
  --set-env-vars GEMINI_MODEL=gemini-2.5-flash \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest \
  --allow-unauthenticated
```

---

## Security, Accessibility & Efficiency Highlights

- **Security**: No hardcoded secrets; Zod validation on all inputs and AI JSON outputs; JPEG/PNG/WebP/GIF-only image uploads capped under 1 MB; sliding-window API rate limiting (`429`); strict CSP and security headers in `next.config.ts`; server-side stripping of `hiddenDetails` and `expectedCriteria`.
- **Accessibility**: Skip link, semantic landmarks, `<label htmlFor>` on all inputs, `aria-live="polite"` notifications, keyboard `Escape` modal/drawer dismissal, high-contrast UI, descriptive `alt` text.
- **Efficiency**: Client-side `<canvas>` resizing & iterative compression to under 1 MB, 30s visibility-aware notification polling with ETag/`304 Not Modified`, SHA-256 extraction cache, pair-level match cache, and batched candidate scoring in a single Gemini call.
