# RepoSage

**AI-powered code health analysis for GitHub repositories.**

RepoSage clones a GitHub repository, runs four static-analysis tools in parallel, turns
the findings into a single **health score**, tracks how that score changes over time, and
lets you **chat with your analysis** through a Retrieval-Augmented Generation (RAG) assistant.

---

## Features

| Area                    | What it does                                                                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Multi-tool analysis** | ESLint (code quality), Semgrep OWASP Top 10 (security), Gitleaks (leaked secrets), JSCPD (duplication), run in parallel                                 |
| **Health score**        | Density-based score (weighted issues per 1,000 lines of code) with a grade A–F; critical issues and leaked secrets cap the grade                        |
| **History & diff**      | Every analysis is stored; issues are matched across runs by a **fingerprint** (rule + file + normalized code line), so moved code isn't reported as new |
| **Issue triage**        | Mark issues _acknowledged / won't fix / fixed_; decisions carry over to the next analysis                                                               |
| **AI summary**          | Gemini produces an executive summary, top priorities and quick wins                                                                                     |
| **RAG chat**            | Ask questions about your repo; answers are grounded in the latest analysis using pgvector similarity search                                             |
| **Guest mode**          | Analyze any public repo from its URL without signing in (results are not saved)                                                                         |
| **GitHub login**        | OAuth sign-in and automatic repository sync                                                                                                             |

---

## Architecture

```mermaid
flowchart LR
    U[Browser<br/>React + MUI] -->|/api| N[Vite proxy / nginx]
    N --> API[NestJS API]
    API -->|OAuth| GH[GitHub]
    API --> J[Job store<br/>background analysis]
    J -->|git clone --depth 1| TMP[(Temp clone)]
    J --> T1[ESLint]
    J --> T2[Semgrep]
    J --> T3[Gitleaks]
    J --> T4[JSCPD]
    API --> DB[(PostgreSQL<br/>+ pgvector)]
    API -->|summary + embeddings + chat| G[Gemini 2.5 Flash]
```

**Analysis pipeline**

1. `POST /analysis/run` creates a job and returns a `jobId` immediately; the UI polls `GET /analysis/jobs/:jobId`.
2. The repo is shallow-cloned into a temporary folder.
3. ESLint, Semgrep, Gitleaks, JSCPD and a lines-of-code counter run **in parallel**.
4. Issues are normalized, sorted, fingerprinted and scored.
5. Report, issues and health score are saved in **one database transaction**.
6. The clone is deleted.
7. On request, Gemini writes an AI summary and the report is embedded (768-dimensional vectors) for chat.

---

## Tech stack

- **Backend:** NestJS 11, TypeScript, Prisma 7, PostgreSQL 16 + pgvector, Passport (GitHub OAuth + JWT), Swagger
- **Frontend:** React 18, Vite, MUI 5, MUI X Data Grid, TanStack Query, Recharts, Framer Motion
- **AI:** Google Gemini (`gemini-2.5-flash`, `gemini-embedding-001`)
- **Analysis tools:** ESLint, Semgrep, Gitleaks, JSCPD
- **Testing:** Jest, Supertest
- **DevOps:** Docker, Docker Compose, nginx

---

## Health score

```
impact  = Σ severityWeight × categoryWeight        (over all issues)
density = impact / max(KLOC, 1)                    (weighted issues per 1,000 lines)
score   = 100 × e^(−density / 20)
```

| Severity | Weight |     | Category     | Weight |
| -------- | ------ | --- | ------------ | ------ |
| critical | 10     |     | security     | 1.0    |
| high     | 7      |     | secrets      | 0.9    |
| medium   | 4      |     | duplication  | 0.6    |
| low      | 1      |     | code quality | 0.4    |

**Caps:** any critical issue → max 59 (D) · any leaked secret → max 69 (C)
**Grades:** A ≥ 90 · B ≥ 75 · C ≥ 60 · D ≥ 40 · F < 40

---

## Getting started

### Option A: Docker (recommended)

Requires Docker with the Compose plugin.

```bash
# folder layout: reposage/{docker-compose.yml, backend/, frontend/}
cd reposage
docker compose up --build
```

- App: http://localhost:5173
- API docs (Swagger): http://localhost:3000/api
- Health check: http://localhost:3000/health

The database and migrations are handled automatically. Make sure `backend/.env` exists (see
[Environment variables](#environment-variables)). Stop any local dev servers on ports 5173 / 3000 first.

### Option B: Local development

Prerequisites: Node.js 22+, PostgreSQL 16 with the **pgvector** extension, `git`,
[`semgrep`](https://semgrep.dev/docs/getting-started/) and [`gitleaks`](https://github.com/gitleaks/gitleaks) on your `PATH`.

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

---

## Environment variables

`backend/.env`

| Variable                  | Required | Description                                                                                                  |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`            | ✅       | PostgreSQL connection string                                                                                 |
| `JWT_SECRET`              | ✅       | Secret used to sign login tokens                                                                             |
| `GITHUB_CLIENT_ID`        | ✅       | GitHub OAuth app client ID                                                                                   |
| `GITHUB_CLIENT_SECRET`    | ✅       | GitHub OAuth app client secret                                                                               |
| `GITHUB_CALLBACK_URL`     | ✅       | e.g. `http://localhost:3000/auth/github/callback`                                                            |
| `GEMINI_API_KEY`          | ✅       | Google AI Studio API key                                                                                     |
| `PORT`                    |          | API port (default `3000`)                                                                                    |
| `FRONTEND_URL`            |          | Frontend URL for the OAuth redirect and CORS; comma-separated list allowed (default `http://localhost:5173`) |
| `MAX_CONCURRENT_ANALYSES` |          | Analyses allowed at the same time (default `3`)                                                              |
| `MAX_STORED_ISSUES`       |          | Issues saved per report (default `300`)                                                                      |

**GitHub OAuth app:** GitHub → Settings → Developer settings → OAuth Apps → _New OAuth App_.
Set the callback URL to the same value as `GITHUB_CALLBACK_URL`.

---

## Testing

```bash
cd backend
npm test            # unit tests
npm run test:cov    # with coverage report (./coverage)
npm run test:e2e    # boots the real app and tests it over HTTP (no DB needed)
```

- **112 unit tests + 12 end-to-end tests**
- Covered: health score, URL parsing, the four tool runners (ESLint and JSCPD run for real),
  fingerprints and the analysis diff, job queue limits, ownership / access control,
  one-time login codes, the RAG chat flow, and the analysis pipeline.
- Includes security regression tests, e.g. _"a malicious repository cannot execute a fake `jscpd` binary"_ and
  _"GET /users never returns GitHub tokens"_.

---

## Security

- Every private endpoint requires a JWT **and** checks that the user owns the repository, report, issue or chat.
- The GitHub access token is used once at login and **never stored**.
- Login uses a **one-time, 60-second code** in the redirect instead of putting the JWT in the URL.
- Analysis tools run from RepoSage's own folder, never from inside the cloned (untrusted) repository.
- Each tool run has a 10-minute timeout, and concurrent analyses are limited.
- Request bodies are validated (`class-validator`, whitelist mode).
- CORS is restricted to `FRONTEND_URL`.

---

## API overview

Full interactive documentation is at **`/api`** (Swagger).

| Method | Endpoint                               | Auth | Description                                 |
| ------ | -------------------------------------- | ---- | ------------------------------------------- |
| GET    | `/health`                              |      | API + database status                       |
| GET    | `/auth/github`                         |      | Start GitHub login                          |
| POST   | `/auth/exchange`                       |      | Exchange a one-time login code for a JWT    |
| GET    | `/users/me`                            | ✅   | Current user                                |
| POST   | `/analysis/public`                     |      | Guest analysis from a GitHub URL            |
| POST   | `/analysis/run`                        | ✅   | Analyze one of your repositories            |
| GET    | `/analysis/jobs/:jobId`                |      | Poll job progress / result                  |
| POST   | `/analysis/summarize/:reportId`        | ✅   | Generate AI summary + embeddings            |
| GET    | `/repositories/dashboard-stats`        | ✅   | Dashboard numbers                           |
| GET    | `/repositories/:repoId`                | ✅   | Repository + latest report                  |
| GET    | `/repositories/:repoId/history`        | ✅   | Score history                               |
| GET    | `/repositories/:repoId/diff`           | ✅   | New / resolved issues vs. previous analysis |
| GET    | `/repositories/issues/global`          | ✅   | All your issues (filter + paginate)         |
| PATCH  | `/repositories/issues/:issueId/status` | ✅   | Triage an issue                             |
| POST   | `/repositories/external`               | ✅   | Add + analyze any public repo               |
| POST   | `/chat/:repositoryId`                  | ✅   | Ask the RAG assistant                       |

---

## Project structure

```
backend/
├── prisma/                  # schema + migrations
├── src/
│   ├── analysis/            # jobs, git, runners (eslint/semgrep/gitleaks/jscpd), scoring, fingerprints
│   ├── ai/                  # Gemini summary + embeddings
│   ├── chat/                # RAG chat
│   ├── auth/                # GitHub OAuth, JWT, one-time login codes
│   ├── repositories/        # repos, history, diff, issues
│   ├── users/  github/  prisma/  common/
│   └── main.ts
└── test/                    # e2e tests
frontend/
└── src/
    ├── pages/               # Landing, Dashboard, Repositories, Issues, repo tabs
    ├── components/          # analysis, layout, common UI
    ├── api/  hooks/  context/  theme/  types/
```

---
