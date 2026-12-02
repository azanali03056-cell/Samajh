# Samajh — سمجھ (Urdu Document Action Assistant)

**Central Promise:** آپ کے مشکل دستاویزات، آسان اردو میں۔

Samajh is an accessible, Urdu-first (RTL) web application with an English toggle that helps people in Pakistan understand official notices through plain Urdu explanations, spoken Urdu audio, confidence-verified field extraction, practical action checklists, deadline reminders (browser alerts + Google Calendar sync), and editable Urdu reply drafts.

## Supported Document Categories
Samajh strictly interprets only these four official document types and declines blurry or unrelated documents:
1. **Traffic Challan** (`traffic_challan`)
2. **Bank Notice** (`bank_notice`)
3. **School Fee Notice** (`school_fee`)
4. **Government / Tax Notice** (`government_tax`)

## Server-Side 5-Agent Gemini Pipeline
1. **Reader (`server/agents/readerAgent.ts`)**: Uses `gemini-4-hydrogen` vision to validate readability & category, extract fields, preserve evidence snippets, assign `high | medium | low | missing` confidence, and return `0–1000` normalized bounding boxes for visual inspection. Stops immediately on blurry or unsupported files.
2. **Explainer (`server/agents/explainerAgent.ts`)**: Produces grounded everyday Urdu & English explanations plus a natural `ttsScriptUrdu` and mandatory uncertainty notice (`اس بارے میں مزید تصدیق کے لیے متعلقہ دفتر سے رابطہ کریں۔`) when any field is unclear.
3. **Planner (`server/agents/plannerAgent.ts`)**: Separates explicit document steps from practical suggestions and extracts candidate deadline reminders.
4. **Drafter (`server/agents/drafterAgent.ts`)**: Conditionally runs when a written reply is required (or on user demand), generating an editable Urdu letter with `[ ]` placeholders.
5. **Voice (`server/agents/voiceAgent.ts`)**: Uses `gemini-3.8-flash-lite-tts` to synthesize natural Urdu WAV audio from the actual Urdu explanation.

## Database & Security Structure
- Schema Blueprint: `firebase-blueprint.json`
- Firestore Security Rules: `firestore.rules` (enforces verified Google Auth, strict owner-only access under `/users/{userId}/documents/{docId}` and `/users/{userId}/deadlines/{deadlineId}`, strict key whitelisting, size bounds, and referential integrity).
- Server Auth Middleware: `server/auth.ts` verifies Firebase ID tokens on all `/api/documents/*` routes.

## Environment Setup
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
2. Firebase client configuration is stored in `firebase-applet-config.json`.
3. Install dependencies and start the development server:
   ```bash
   npm install
   npm run dev
   ```

## Tests & Verification
```bash
npx --yes tsx --test shared/validation.test.ts
npx --yes tsx --test server/agents/orchestrator.test.ts
npx --yes tsx --test firestore.rules.test.ts
npx eslint firestore.rules
npm run lint
npm run build
```
