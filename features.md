# AspireX — Features

AspireX is an **AI career operating system**: an AI coach, ATS résumé analysis, JD-driven mock
interviews, and a single **Offer-Readiness Score** that always points at your next move.

**Stack:** Vite + React + TypeScript + Tailwind + shadcn/ui, on **Supabase** (Postgres + RLS, Auth,
Storage, Deno Edge Functions). **AI:** the **Google Gemini API**, called directly via its
OpenAI-compatible endpoint (`GEMINI_API_KEY`); models are centralized in
`supabase/functions/_shared/ai.ts` (`gemini-flash-latest` for chat & analysis, swappable to
`gemini-2.5-pro` with paid quota). Data caching via **TanStack Query**.

---

## Design & navigation — "Midnight Atlas"
- A distinctive dark theme: deep cool-slate canvas, **lime/citrus** primary + **electric sky-blue**
  accent (lime→teal→blue spectrum), **Bricolage Grotesque** display + **Hanken Grotesk** body
  (deliberately not Inter/Space Grotesk). Atmosphere from gradient mesh, a faded grid, and grain.
  Tokens live in `src/index.css` + `tailwind.config.ts`.
- **Editorial landing** — masthead-free hero with oversized mixed fill/outline type, an editorial
  stat band, and features as a numbered **index list** (no generic "floating product card").
- **Collapsible ClickUp-style sidebar** (`AppSidebar.tsx`, shadcn sidebar) replaces the navbar for
  signed-in users — icon-rail ⇄ expanded, mono nav labels, lime active highlight, Settings + sign-out
  pinned at the bottom. `Layout.tsx` switches chrome by context: sidebar (app), slim public header
  (landing), bare (`/auth`). Two-panel auth page; AspireX favicon + document title (no Lovable branding).

## Dashboard (`/home`)
- Unified **Offer-Readiness** hero: animated gradient ring + status + "next best move" CTA.
- Weighted score: **Profile 20% · Skills 20% · Résumé 40% · Interview 20%** — pure, unit-tested logic
  in `src/lib/readiness.ts`; the "next best move" deep-links to the weakest dimension.
- Hairline-grid sub-score breakdown + quick-action tiles (the Résumé card opens the analysis page).

## AI Career Coach (`/chat`)
- Streaming chat, **grounded in your Career Graph + latest résumé analysis** (personalized, not a
  generic bot). Career-only scope via system prompt. JWT-authenticated + rate-limited.

## Résumé (`/profile`) + Analysis (`/resume/:id`)
- Upload PDF/DOC to private Storage; list links into a **dedicated analysis page**.
- **ATS analysis** (`analyze-resume`): PDF text extraction → ATS score (0–100), section breakdown,
  strengths/gaps, **keyword coverage**, and line-level **rewrite suggestions** (copyable).
- **Tailor to a job** — paste a JD for a JD-targeted score + matched/missing keywords.
- **Cover-letter generator** (`generate-cover-letter`) — tailored to your résumé + optional JD.
- **Auto-skills** — analysis extracts skills and merges them into your Career Graph (fills "Skills").

## AI Mock Interview (`/interview`)
- Setup collects **role, company, job description, focus, and length** — questions are drawn
  **directly from the JD**.
- **All questions generated up front** in one call (no waiting between questions); you answer
  back-to-back, then a **single analysis pass** scores everything → report with per-question STAR
  feedback, model answers, and an overall score that feeds the dashboard's Interview sub-score.
- **Interview history** — every completed interview is persisted (`interview_sessions` +
  `interview_turns`); the setup screen lists past interviews (role · date · score) and any can be
  reopened to re-read its full report (questions, scores, STAR feedback, model answers).
- **Voice** (progressive enhancement, browser Web Speech API): read questions aloud + dictate answers.

## Learning Roadmaps (`/roadmap`)
- Generates a **sequenced, milestone-by-milestone plan** to reach your target role (`generate-roadmap`),
  grounded in your skills + the gaps from your résumé analysis. Check milestones off (progress bar);
  regenerate any time. Each milestone has a description, a resource link, and an hours estimate.

## Job Application Tracker (`/jobs`)
- Save roles (title, company, location, link, JD) and **score how well each fits you** vs your Career
  Graph (`match-job` → match %, matched/missing skills, rationale). A **Kanban board** moves each
  application through Saved → Applied → Interviewing → Offer → Rejected.

## Settings (`/settings`)
- One hub to edit **profile** (name/bio), **skills & target role**, and **goals** (add / check off /
  delete). Saves invalidate the cached dashboard so it updates immediately.

## Onboarding (`/onboarding`)
- 5-step flow (goal → role/stage → skills → **résumé upload** → review) that builds the Career Graph;
  on finish it auto-analyzes the résumé to pre-fill skills + ATS. Also reusable as the editor.

## Security & infrastructure
- All edge functions verify the user (`auth.getUser` + `verify_jwt`); **per-user rate limiting**
  (`rate_limits` + `check_rate_limit` RPC); CORS allowlist; `chat_messages` DELETE RLS policy.
- The client sends the user's session token (not the public anon key). `.env` gitignored + `.env.example`.

## Performance — caching
- **TanStack Query** caches the basic reads via hooks in `src/hooks/useAppData.ts`
  (`useCareerProfile`, `useResumes`, `useResume`, `useBestInterviewScore`, `useGoals`, `useProfileRow`).
  Defaults: `staleTime` 5 min, **`refetchOnWindowFocus: false`** (no refetch storm on tab focus).
  Mutations invalidate via `useInvalidate()`, so navigating between Dashboard / Résumé / Interview /
  Settings no longer refetches each time.
- Auth state keeps a **stable `user` reference** across token refreshes (no per-tab-focus refetch).

---

## Data model (Postgres, RLS on everything)
`profiles` · `user_roles` (admin/user via `has_role`) · `career_profile` (goals, role, skills jsonb,
onboarded) · `resumes` (insights jsonb, ats_score, analyzed_at) · `chat_messages` · `goals` ·
`roadmaps` + `roadmap_milestones` · `interview_sessions` + `interview_turns` · `applications` · `rate_limits`.
Migrations in `supabase/migrations/`.

## Edge functions (`supabase/functions/`)
`career-chat` (streaming, grounded) · `analyze-resume` (ATS + skills extraction) ·
`generate-cover-letter` · `mock-interview` (`questions` + `scoreAll` batch actions) ·
`generate-roadmap` · `match-job` · shared `_shared/ai.ts` (models/endpoint) + `_shared/cors.ts`.

## Deploy notes
Frontend = `vite build`. Backend:
```bash
supabase db push
supabase functions deploy career-chat analyze-resume mock-interview generate-cover-letter generate-roadmap match-job
supabase secrets set GEMINI_API_KEY=<your_key>   # required by all AI functions
```
