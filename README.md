# ULTRON — Personal AI Voice Assistant

ULTRON is a React + TypeScript + Tailwind CSS personal AI voice assistant powered by a secure Express backend for Gemini AI reasoning/web-grounding and ElevenLabs voice synthesis, with Browser Web Speech API wake-word (`"Hey Ultron"`), Push-to-Talk, Firebase Google Sign-In, Cloud Firestore sync, Dark/Light/System themes, and a full drag-and-drop Manual Schedule Builder.

## Features

- **Holographic AI Core**: Interactive 60fps canvas & HUD orb responding to `Idle`, `Listening`, `Thinking`, `Speaking`, and `Error` states in both Dark and Light themes.
- **Voice Wake Word & Push-to-Talk**: Continuous `"Hey Ultron"` detection with immediate or two-step command capture, plus Push-to-Talk and text chat fallbacks.
- **Gemini AI Brain**: Single-call structured command extraction & conversational reasoning (`gemini-3.5-flash-lite` with `gemini-3-flash-preview` fallback), optional AI schedule suggestions, and Google Search web grounding with compact source cards.
- **ElevenLabs Voice Output**: Server-side text-to-speech (`audio/mpeg`) played via `HTMLAudioElement` with automatic markdown/URL/code sanitization, Voice On/Off toggle, Volume slider, **Test Voice**, **Stop Voice**, and Replay controls.
- **Manual Schedule Builder (`Today's Plan`)**: Visual 6:00 AM–11:00 PM timeline and weekly calendar with drag-and-drop moving, edge resizing, overlap prevention, repeat rules, and optional non-destructive `"AI Suggested"` task scheduling.
- **Firebase Auth & Firestore Sync**: Startup Google Sign-In (popup with redirect fallback), per-user Firestore storage (`users/{uid}`, `tasks`, `scheduleBlocks`, `preferences`, `conversations`) with `localStorage` offline caching.

## Startup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure `.env`**:
   Copy `.env.example` to `.env` in the project root (`ultron/.env`) and add your Firebase and AI keys:
   ```env
   # Frontend Firebase Variables (Vite)
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=

   # Server-Only Variables (Express Backend — never prefix with VITE_)
   GEMINI_API_KEY=
   ELEVENLABS_API_KEY=
   ELEVENLABS_VOICE_ID=JBFqnCBsd6RMkjVDRZzb
   PORT=3001

   # Google Cloud Integrations (Server-Only)
   GOOGLE_OAUTH_CLIENT_ID=
   GOOGLE_OAUTH_CLIENT_SECRET=
   GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3001/api/google/oauth/callback
   YOUTUBE_API_KEY=
   GOOGLE_MAPS_API_KEY=
   INTEGRATION_TOKEN_ENCRYPTION_KEY=
   ```
3. **Run in development** (starts both Express API on `:3001` and Vite frontend on `:5173` / `:5174`):
   ```bash
   npm run dev
   ```
4. **Build and run in production**:
   ```bash
   npm run build
   npm start
   ```

## Firebase & Firestore Setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/) and register a Web App.
2. Under **Authentication → Sign-in method**, enable **Google** and verify `localhost` is listed under **Authorized domains**.
3. Create a **Firestore Database** and configure user-scoped security rules:
   ```javascript
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == userId;
       }
     }
   }
   ```

## Google Cloud & Workspace Integrations Setup

Follow these steps to connect **Google Calendar**, **Gmail**, **YouTube**, and **Google Maps** inside **ULTRON → Google Apps**:

1. **Use the same Google Cloud project** connected to your Firebase app in the [Google Cloud Console](https://console.cloud.google.com/).
2. **Enable the required APIs** under **APIs & Services → Library**:
   - **Google Calendar API**
   - **Gmail API**
   - **YouTube Data API v3**
   - **Places API (New)**
3. **Configure the OAuth consent screen** (**APIs & Services → OAuth consent screen**):
   - Choose **External** (for personal Gmail testing), enter your app name (`ULTRON`), support email, and developer contact email.
   - Add scopes:
     - `https://www.googleapis.com/auth/calendar.events`
     - `https://www.googleapis.com/auth/gmail.readonly`
     - `https://www.googleapis.com/auth/gmail.send`
4. **Add your Gmail account as a Test User** under **OAuth consent screen → Test users** while the app is in Testing status.
5. **Create a Web Application OAuth Client ID** under **APIs & Services → Credentials → Create Credentials → OAuth client ID → Web application**.
6. **Add the local development redirect URI** to Authorized redirect URIs:
   ```text
   http://localhost:3001/api/google/oauth/callback
   ```
7. **Add the required server-only environment variables** to `.env` (generate a strong random string of 32+ characters for `INTEGRATION_TOKEN_ENCRYPTION_KEY`):
   ```env
   GOOGLE_OAUTH_CLIENT_ID=
   GOOGLE_OAUTH_CLIENT_SECRET=
   GOOGLE_OAUTH_REDIRECT_URI=http://localhost:3001/api/google/oauth/callback
   YOUTUBE_API_KEY=
   GOOGLE_MAPS_API_KEY=
   INTEGRATION_TOKEN_ENCRYPTION_KEY=
   ```
8. **Google Maps / Places Billing Note**: **Places API (New)** may require an active Cloud Billing account on your Google Cloud project even within the free monthly credit tier.
9. **Gmail "Unverified App" Notice**: Because `gmail.readonly` and `gmail.send` are restricted/sensitive scopes, Google will show an **"App isn't verified"** warning screen during testing—click **Advanced → Go to ULTRON (unsafe)** when signing in with your listed Test User account.

## Troubleshooting

- **Checking backend health**:
  - `GET /api/health` returns configuration status (`geminiConfigured`, `elevenLabsConfigured`, `serverHealthy`) without exposing secrets.
  - Use **Settings → AI Services → Retry Connection** (`POST /api/health/verify`) to actively verify Gemini and ElevenLabs reachability.
- **Gemini errors in development**:
  - `401`: `GEMINI_API_KEY` is missing, malformed, or unread. Ensure `.env` is in the project root and restart `npm run dev`.
  - `403`: Key restrictions or project permissions denied access in Google AI Studio / Cloud Console.
  - `404`: Configured Gemini model unavailable (`server/geminiService.ts` uses `gemini-3.5-flash-lite` with `gemini-3-flash-preview` fallback).
  - `429`: Rate limit or free-tier quota exceeded; wait briefly or check AI Studio billing/rate limits.
- **ElevenLabs voice is silent or fails**:
  - Use **Settings → Voice → Test Voice** to test `"ULTRON online. Voice systems operational."` directly on a user click.
  - Ensure **Voice Output** is `ON` and **Voice Volume** is above `0%`.
  - If `/api/speak` returns `401`, check `ELEVENLABS_API_KEY`; if `404`, verify `ELEVENLABS_VOICE_ID`.
- **Frontend port 5173 vs 5174**:
  - Vite automatically falls back to `:5174` if `:5173` is occupied; backend CORS and Vite `/api` proxy support both ports.
