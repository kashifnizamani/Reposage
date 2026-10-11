# RepoSage

**AI-powered code health analysis for GitHub repositories — built to help students understand and fix their code.**

RepoSage clones a GitHub repository, runs five static-analysis tools, turns the findings into a single
**health score**, tracks how that score changes over time, and explains every problem in plain language.
Students can open any issue and get a **step-by-step AI fix with before/after code**, read an
AI summary of what to fix first, or **chat with their analysis**.

---

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Health score](#health-score)
- [AI features](#ai-features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Testing](#testing)
- [Security](#security)
- [API overview](#api-overview)
- [Project structure](#project-structure)
- [Limitations](#limitations)

---

## Features

| Area | What it does |
|---|---|
| **Multi-tool analysis** | ESLint (JavaScript/TypeScript quality), **Ruff (Python quality)**, Semgrep OWASP Top 10 (security), Gitleaks (leaked secrets), JSCPD (duplicated code) — run in parallel |
| **Health score** | One score (0–100) and grade (A–F) based on how serious, what kind, and how dense the problems are; critical issues and leaked secrets cap the grade |
| **AI fix suggestions** | "Show me the fix" on any issue: simple explanation, why it matters, numbered steps, and **before/after code** with the changes highlighted |
| **AI summary** | Student-friendly overview, top priorities and quick wins |
| **AI chat** | Ask questions about your repository; answers are grounded in your latest analysis |
| **AI verification** | Gemini checks the most severe issues and marks likely false alarms; an **adjusted score** ignores them |
| **History & diff** | Every analysis is stored; issues are matched across runs by a code fingerprint, so you see exactly what is **new** and what was **resolved** |
| **Issue triage** | Mark issues *acknowledged / won't fix / fixed*; decisions carry over to the next analysis |
| **Scan evidence** | Exact commit analyzed, tool versions, rule sets, languages checked, known limitations, and **links to the exact line on GitHub** |
| **Honest results** | If a scanner fails, the analysis still completes and is clearly marked **incomplete**; languages without a code-quality checker are listed |
| **Reliable jobs** | Analyses are stored in the database: they survive a server restart and show their progress again after a page reload |
| **Guest mode** | Analyze any public repository from its URL without signing in |
| **Export** | Download a full analysis report as JSON |

---

## How it works

```mermaid
flowchart LR
    U[Browser<br/>React + MUI] -->|/api| N[Vite proxy / nginx]
    N --> API[NestJS API]
    API -->|OAuth| GH[GitHub]
    API --> Q[(Job queue<br/>in PostgreSQL)]
    Q --> W[Analysis worker]
    W -->|git clone --depth 1| TMP[(Temporary clone)]
    W --> T1[ESLint]
    W --> T2[Ruff]
    W --> T3[Semgrep]
    W --> T4[Gitleaks]
    W --> T5[JSCPD]
    API --> DB[(PostgreSQL + pgvector)]
    API -->|summary · chat · fixes · verification| G[Gemini 2.5 Flash]
```

**Analysis pipeline**

1. A job is stored in PostgreSQL and its id returned immediately; the UI polls its progress.
2. The repository is checked (public, under the size limit) and shallow-cloned into a temporary folder.
3. RepoSage detects the languages present. ESLint, Semgrep, Gitleaks and JSCPD always run; **Ruff runs when the repository contains Python**.
4. Findings are normalized into one issue format, sorted, fingerprinted, and scored.
5. Report, issues (code snippets included) and health score are saved in **one database transaction**.
6. The clone is deleted.
7. On request: AI summary + chat index (background queue), AI fix suggestions, AI verification.

Limits: one active analysis per repository, up to 3 analyses at a time, 10 minutes per tool,
100 MB maximum repository size (all configurable).

---

## Health score

```
impact  = Σ severityWeight × categoryWeight        (over all issues)
density = impact / max(KLOC, 1)                    (weighted issues per 1,000 lines)
score   = 100 × e^(−density / 20)
```

| Severity | Weight | | Category | Weight |
|---|---|---|---|---|
| critical | 10 | | security | 1.0 |
| high | 7 | | secrets | 0.9 |
| medium | 4 | | duplication | 0.6 |
| low | 1 | | code quality | 0.4 |

**Caps:** any critical issue → max 59 (D) · any leaked secret → max 69 (C)
**Grades:** A ≥ 90 · B ≥ 75 · C ≥ 60 · D ≥ 40 · F < 40

The score uses **all** issues; the 300 most severe are stored for browsing, comparison and chat.

---

## AI features

All AI features use Google Gemini and are written for **students**: simple words, the reason behind
each problem, and concrete steps.

- **Fix suggestions** — the "before" code is always taken from the repository by RepoSage (never written
  by the AI); the AI rewrites only that block. Suggestions are saved, so opening one again is instant and
  uses no AI quota. For leaked secrets, the AI never invents the value: it moves it to an environment
  variable and tells the student to change (rotate) the key.
- **Summary** — overall health, top priorities and quick wins in plain language.
- **Chat** — retrieval-augmented generation: combines keyword and vector search (pgvector) over the
  **latest** analysis only; refuses instructions hidden inside repository content.
- **Verification** — classifies issues as real / likely false alarm / uncertain, with a reason.
- **Rate limits handled** — temporary Gemini errors are retried automatically; otherwise users see a
  clear message ("wait about 30 seconds", "daily free limit reached") with a **Try again** button.
- **Privacy** — secret values are masked (`<masked len=… entropy=…>`) before anything is stored or
  sent to the AI.

---

## Tech stack

- **Backend:** NestJS 11, TypeScript, Prisma 7, PostgreSQL 16 + pgvector, Passport (GitHub OAuth + JWT), Swagger
- **Frontend:** React 18, Vite, MUI 5, MUI X Data Grid, TanStack Query, Recharts, Framer Motion
- **AI:** Google Gemini (`gemini-2.5-flash`, `gemini-embedding-001`)
- **Analysis tools:** ESLint, Ruff, Semgrep, Gitleaks, JSCPD
- **Testing & CI:** Jest, Supertest, GitHub Actions
- **Deployment:** Docker, Docker Compose, nginx

---

## Getting started

### Option A — Docker (recommended)

```bash
# folder layout: reposage/{docker-compose.yml, backend/, frontend/}
cd reposage
docker compose up --build
```

- App: http://localhost:5173
- API docs (Swagger): http://localhost:3000/api
- Health check: http://localhost:3000/health

Create `backend/.env` first (see [Environment variables](#environment-variables)). All analysis tools
are installed in the image and migrations run automatically.

### Option B — Local development

Prerequisites: Node.js 22+, PostgreSQL 16 with **pgvector**, `git`, and the analysis tools on your `PATH`:

```bash
# Debian / Ubuntu / Parrot OS
sudo apt install pipx && pipx ensurepath      # then open a new terminal
pipx install semgrep
pipx install ruff
# Gitleaks: download the binary from https://github.com/gitleaks/gitleaks/releases
```

```bash
# Backend
cd backend
npm install
npx prisma migrate deploy
npx prisma generate
npm run start:dev          # http://localhost:3000

# Frontend (new terminal)
cd frontend
npm install
npm run dev                # http://localhost:5173
```

### GitHub OAuth app

GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**

| Field | Local development | Deployed |
|---|---|---|
| Homepage URL | `http://localhost:5173` | `https://your-domain` |
| Authorization callback URL | `http://localhost:3000/auth/github/callback` | your backend's public URL + `/auth/github/callback` |

The callback URL must match `GITHUB_CALLBACK_URL`. Users never need their own OAuth app — they just
click **Login with GitHub**. RepoSage only requests read-only access to the user's profile.

---

## Environment variables

`backend/.env`

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string (database needs pgvector) |
| `JWT_SECRET` | ✅ | Secret used to sign login tokens (long random text) |
| `GITHUB_CLIENT_ID` | ✅ | GitHub OAuth app client ID |
| `GITHUB_CLIENT_SECRET` | ✅ | GitHub OAuth app client secret |
| `GITHUB_CALLBACK_URL` | ✅ | e.g. `http://localhost:3000/auth/github/callback` |
| `GEMINI_API_KEY` | ✅ | Google AI Studio API key |
| `PORT` | | API port (default `3000`) |
| `FRONTEND_URL` | | Frontend URL for the login redirect and CORS (default `http://localhost:5173`) |
| `MAX_CONCURRENT_ANALYSES` | | Analyses allowed at the same time (default `3`) |
| `MAX_STORED_ISSUES` | | Issues stored per report, most severe first (default `300`) |
| `MAX_REPOSITORY_SIZE_KB` | | Largest repository accepted (default `100000` ≈ 100 MB) |
| `FIX_MODEL` | | Gemini model for fix suggestions (default `gemini-2.5-flash`) |
| `TRIAGE_MODEL` | | Gemini model for AI verification (default `gemini-2.5-flash`) |
| `TRIAGE_MAX_ISSUES` | | Issues verified per report (default `50`) |
| `TRIAGE_BATCH_SIZE` | | Issues per Gemini request (default `10`) |
| `TRIAGE_MIN_INTERVAL_MS` | | Pause between verification requests (default `7000`, free tier) |
| `TRIAGE_FP_THRESHOLD` | | Confidence needed to drop an issue from the adjusted score (default `0.7`) |
| `GEMINI_BASE_URL` | | Optional proxy URL for Gemini |

Never commit `.env`.

---

## Testing

```bash
cd backend
npm test                 # 223 unit tests (one uses the real Ruff, skipped if Ruff is not installed)
npm run test:e2e         # 15 end-to-end tests — boots the real app, no database needed
npm run test:cov         # coverage report in ./coverage
npm run test:integration # 2 tests against a real, disposable PostgreSQL database (see below)
```

Integration tests run only when `REPOSAGE_TEST_DATABASE_URL` points to a **separate, migrated test
database**, so they can never touch real data:

```bash
DATABASE_URL=<test-db-url> npx prisma migrate deploy
REPOSAGE_TEST_DATABASE_URL=<test-db-url> npm run test:integration
```

**What is covered:** the health score, URL parsing, all five tool runners (ESLint, JSCPD and Ruff run
for real), fingerprints and the diff, the durable job queue (restart and two-worker safety on a real
database), access control, the OAuth state check, request limits, one-time login codes, the RAG chat,
AI fix suggestions, AI verification, Gemini error handling, and secret masking. Security regression tests include *"a
malicious repository cannot execute a fake tool"* and *"GET /users never returns GitHub tokens"*.

**Continuous integration:** `.github/workflows` builds both apps and runs the unit, end-to-end and
integration tests (on PostgreSQL + pgvector) on every push and pull request.

---

## Security

- Every private endpoint requires a JWT **and** checks that the user owns the repository, report, issue or chat.
- GitHub login uses an OAuth **state** check against login-CSRF and requests **read-only** profile access.
- The GitHub access token is used once at login and **never stored**.
- The JWT is delivered through a **one-time, 60-second code**, never placed in a URL.
- Analysis tools run from RepoSage's own folder with a **minimal environment** — no API keys, JWT secret or
  database URL — and never from inside the cloned (untrusted) repository; the repository's own tool
  configuration is ignored.
- Each tool run has a time limit; analyses and AI requests have **per-user and per-guest rate limits**.
- Secret values are masked before storage or AI use, and Gitleaks output is redacted.
- Request bodies are validated (whitelist mode); CORS is restricted to `FRONTEND_URL`.

---

## API overview

Interactive documentation: **`/api`** (Swagger).

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | | API + database status |
| GET | `/auth/github` | | Start GitHub login |
| POST | `/auth/exchange` | | Exchange the one-time login code for a JWT |
| GET | `/users/me` | ✅ | Current user |
| POST | `/analysis/public` | | Guest analysis from a GitHub URL |
| POST | `/analysis/run` | ✅ | Analyze one of your repositories |
| GET | `/analysis/jobs/:jobId` | ✅* | Job progress and result |
| GET | `/analysis/active/:repositoryId` | ✅ | Running analysis of a repository (resume after reload) |
| POST | `/analysis/summarize/:reportId` | ✅ | Generate the AI summary + chat index |
| POST | `/analysis/triage/:reportId` | ✅ | AI verification of issues |
| GET | `/repositories/dashboard-stats` | ✅ | Dashboard numbers |
| GET | `/repositories/user/:userId` | ✅ | Your repositories |
| POST | `/repositories/external` | ✅ | Add + analyze any public repository |
| GET | `/repositories/:repoId` | ✅ | Repository + latest report |
| GET | `/repositories/:repoId/history` | ✅ | Score history |
| GET | `/repositories/:repoId/diff` | ✅ | New / resolved issues vs. previous analysis |
| GET | `/repositories/:repoId/reports/:reportId/export` | ✅ | Full report (JSON) |
| GET | `/repositories/issues/global` | ✅ | All your issues (filter + paginate) |
| PATCH | `/repositories/issues/:issueId/status` | ✅ | Triage an issue |
| POST | `/repositories/issues/:issueId/fix` | ✅ | AI fix suggestion (`{ "refresh": true }` for a new one) |
| POST | `/chat/:repositoryId` | ✅ | Ask the chat assistant |
| GET | `/chat/:repositoryId/sessions` | ✅ | Your chat sessions |
| GET | `/chat/sessions/:sessionId/messages` | ✅ | Messages of a session |

\* Guest jobs can be polled without signing in; jobs of saved repositories only by their owner.

---

## Command-line analyzer

Analyze a local folder without the web app (after `npm run build`):

```bash
node dist/cli/analyze.js <repository-directory> <report.json>
```

---

## Project structure

```
backend/
├── prisma/                  # schema + migrations
├── src/
│   ├── analysis/            # job queue, git, runners (eslint/ruff/semgrep/gitleaks/jscpd), scoring, fingerprints
│   ├── ai/                  # summary, embeddings, fix suggestions, verification, Gemini error handling
│   ├── chat/                # RAG chat
│   ├── auth/                # GitHub OAuth (state check), JWT, one-time login codes
│   ├── repositories/        # repositories, history, diff, issues, export
│   ├── cli/                 # standalone analyzer
│   ├── common/  users/  github/  prisma/
│   └── main.ts
└── test/                    # end-to-end + integration tests
frontend/
└── src/
    ├── pages/               # Landing, Dashboard, Repositories, Issues, Analyze, repo tabs
    ├── components/          # analysis (issue table, drawer, fix panel, scan evidence…), layout, common
    ├── api/  hooks/  context/  theme/  types/  utils/
```

---

## Limitations

- Public GitHub repositories only.
- Code-quality checks cover JavaScript/TypeScript (ESLint) and Python (Ruff); other languages get
  security, secret and duplication checks, and the analysis states which languages were not checked.
- AI explanations and fixes can be wrong — they are clearly marked as AI-generated and should be reviewed.
- The Gemini free tier limits requests per minute and per day.
- The health score weights are heuristic choices and have not yet been validated against expert ratings.
