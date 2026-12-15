# SAYS News Pulse

**SAYS News Pulse** is a live Malaysian newsroom curation tool that brings breaking news and trending stories from English (`EN`), Bahasa Melayu (`BM`), and Chinese (`ZH`) sources into one clean, easy-to-scan English feed.

**[Open the Live App](https://ais-pre-ikkpxcxmscaqm24e3bt5sh-999765003152.asia-southeast1.run.app)**

---

## What You Can Do

- **Browse a Live Malaysian Wire (`All News`)**: Scroll endlessly through real-time stories and trends pulled from across the Malaysian web (including Google Trends Malaysia, Google News EN/BM/ZH, Malay Mail, Free Malaysia Today, SoyaCincau, Amanz, and `r/malaysia`).
- **Read Everything in English**: Non-English stories from `BM` and `ZH` outlets are automatically translated into English so editors can scan every headline at a glance.
- **Filter by Source Language**: Switch between `All`, `EN`, `BM`, and `ZH` tabs anytime—each filter supports endless scrolling.
- **View Quick Summaries & Original Sources**: Click any story to read a 3-bullet English summary, check the original headline, or open the **Original Source** modal to inspect the source dispatch and link out to the live article.
- **Claim Stories for Your Queue**: Writers can claim or unclaim stories under their desk profile (`Senior Writer`, `Mayvin`, or `Wanxiang`) and track active assignments in **Claimed Stories**.

---

## Running Locally

### 1. Install dependencies
```bash
npm install
```

### 2. Optional: Add a Gemini API key
Copy `.env.example` to `.env` if you want Gemini AI to generate enhanced 3-bullet English summaries and translations:
```bash
cp .env.example .env
```
Then set `GEMINI_API_KEY` inside `.env`. *(Without a key, the app still pulls live Malaysian feeds and translates non-English stories automatically.)*

### 3. Start the app
```bash
npm run dev
```
Open `http://localhost:3000` in your browser.

### 4. Production build
```bash
npm run build
npm start
```

---

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS, Lucide Icons
- **Backend**: Express (`server.ts`) serving live Malaysian RSS/Trends aggregation and optional `@google/genai` enrichment
