# CourseRevAI

Course reviews for Woosong University students, plus **Tari**, an AI course buddy that answers from the course catalog and student reviews. Built for the university AI competition festival.

**Tari** = **T**ime + **R**ev**i**ew. Tari character designed by our team (reference art in `design/tari/`, recreated as an animated SVG in `components/tari/Tari.tsx`). Moods: idle, thinking (clock hands spin), happy, worried, relieved, celebrating, proud, sleepy, sad. See them all at `/tari` (hidden page). Add `?away=4` or `?away=8` to any URL to preview the sleepy / sad welcome back.

- **Reviews**: search, filter and sort 207 courses (Spring 2025 timetable), read and write reviews (named or anonymous), AI review summaries, AI moderation, report button.
- **Tari**: chat panel that knows the catalog, reviews, registration notes and your plan. Course mentions are verified against the catalog; it can add sections to My Courses and warns about timetable clashes.
- **My Courses / Calendar**: semester plan, credits counter, week calendar with clash display and preview blocks.
- **Admin dashboard** (`/admin`): charts, needs-attention list, professor table, AI insights, review moderation, CSV export.
- **Credits screenshot**: the "+" in Tari reads a graduation-credits screenshot (Gemini image input), shows an editable table to confirm, then powers the Graduation progress card in My Courses and Tari's advice.
- **/qr**: full-screen QR code of the site for the projector.

### Demo credits screenshot

`public/demo/credits-screenshot.png` is a made-up credits page (no real student data). In Tari, click **+** and then **Try the demo screenshot**, or download it from `/demo/credits-screenshot.png` and upload it with **Choose image**.

> Sample data: every seed review is fictional and marked "Sample review". Course data comes from the Spring 2025 international HUB timetable.

## Agent trace and self-correction

Every Tari reply shows a collapsible list of the real steps that produced it (`lib/agent.ts`): `read_plan`, `get_course_reviews`, `search_courses`, `check_timetable`, `read_registration_notes`, `write_answer` (the LLM draft), `validate_proposals` (code validators in `lib/validators.ts`: clashes, remarks like "Freshman ONLY", the 21 credit limit, days off), `self_correct` (the model gets the validator feedback and rewrites, max 2 retries) and `verify_courses`. A final answer never contains an Add button that fails a validator. Tari's face follows the agent: thinking while tools run, worried when a check fails, relieved then happy when the fix passes, celebrating when a clash-free plan is accepted.

## Points for honest reviews (demo)

Points reward useful information, never a good or bad rating (`lib/pointsStore.ts`, stored per browser for this demo):

- **+10** for a review that passes AI moderation AND covers specifics. The moderation call (`/api/moderate`) also returns a usefulness verdict: which specifics the text describes (workload, exams, teaching style, grading...). Two or more concrete specifics = useful. Max one rewarded review per course; reviews posted while the AI check was unavailable ("pending") earn nothing.
- **+2** per "helpful" vote from another person (a different demo sign-in name than the author, since everything is in one browser).
- **0** for low-effort text.
- Points show in the profile chip; the profile has a "How points work" note. Tari looks proud when points are earned.
- At **30 points** the student can personalize Tari with their surname ("Hyun Tari"), used in the chat header and greetings.

## Languages

Tari replies in English, Korean or Russian. Profile setting: **Auto** (match the student's message), English, 한국어 or Русский. Course names stay as in the catalog and course chips / Add buttons keep working in every language. The UI stays in English.

## Group project scheduler

Ask Tari "Find a meeting time for my team" (also a suggestion chip on My Courses and Calendar). Pick sample teammates (fictional, with real Spring 2025 sections) or paste teammates' share codes (**Share my timetable** on My Courses copies one; the code contains the timetable itself, nothing is uploaded). Common free windows (Mon–Fri 09:00–20:00, at least 60 minutes) are computed in code (`lib/groupSchedule.ts`), ranked, and each has a downloadable `.ics` invite.

## MCP server ("Tari anywhere")

`/api/mcp` is a remote, read-only MCP server (Streamable HTTP, [`mcp-handler`](https://www.npmjs.com/package/mcp-handler) 2.x on MCP SDK v2). Tools: `search_courses`, `get_course_reviews`, `check_timetable`, `plan_semester`, `export_timetable_ics`. Stateless: nothing about the caller is stored; `.ics` files come from `/api/ics?s=course:section,...` (the sections live in the URL). Rate limited to 60 requests per minute per IP (in memory, per instance; demo grade). The `/mcp` page shows the URL to copy and how to connect.

Test locally: `npx @modelcontextprotocol/inspector`, transport Streamable HTTP, URL `http://localhost:3000/api/mcp`. On Vercel, preview deployments are behind Vercel Authentication by default, so AI apps can only reach the MCP server on the production URL or on a preview with Deployment Protection turned off.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

For a realistic speed check use `npm run build && npm start`.

### Environment variables

| Name | What it is |
| --- | --- |
| `GEMINI_API_KEY` | Google AI Studio key (server only) |
| `GEMINI_MODEL` | Main model, e.g. `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODELS` | Comma-separated fallbacks, e.g. `gemini-3.8-flash` |
| `GROQ_API_KEY` | Optional last-resort fallback (OpenAI-compatible) |
| `GROQ_MODEL` | e.g. `openai/gpt-oss-120b` |
| `ADMIN_PASSCODE` | Passcode for `/admin` |

Keys are only read in server code (`lib/llm.ts`, route handlers). All LLM calls go through `lib/llm.ts`: main model, one retry on 503/429, fallback models, then Groq. It uses the Gemini **Interactions API** via `@google/genai`.

## Deploy (Vercel)

1. Import the GitHub repo in Vercel (framework: Next.js, default settings).
2. Add the environment variables above in **Settings → Environment Variables**.
3. Deploy. Every push to `main` redeploys. After changing env vars, redeploy.

## Admin dashboard: demo security only

`/admin` is protected by a single shared passcode (`ADMIN_PASSCODE`), checked on the server and remembered in an httpOnly cookie. **This is for the demo, not real security**: there are no user accounts, roles, rate limiting or audit log. Reviews written by users are stored per browser (localStorage) for this demo, so the dashboard shows the sample reviews plus reviews from the current browser, and Hide/Unhide applies to that browser.

## Project layout

```
app/(main)/        reviews list + course pages, My Courses, Calendar (three-column shell)
app/admin/         admin dashboard (passcode gate)
app/qr/            projector QR page
app/api/           chat (streaming), summarize, moderate, admin login/logout/insights
components/        shell, broddy, course, reviews, calendar, admin, ui
lib/               catalog, llm, broddyPrompt, schedule (clash logic), stores (localStorage)
data/              courses.json (generated by convert_courses.py), reviews.json (scripts/generate-reviews.mjs)
```

Regenerate sample reviews: `npm run gen:reviews`.
