# TaskPilot

A full-stack TypeScript project: a **React** task board, a **Node/Express REST API** with JWT authentication and role-based authorization, and a separate **AI agent service** that manages tasks for the signed-in user through LLM tool calls.

Built to demonstrate, in one runnable repo:

| Requirement | Where to look |
| --- | --- |
| TypeScript + React, responsive, accessible, maintainable | `client/` — strict TS, context + hooks, semantic HTML, ARIA live region, keyboard support, light/dark themes, mobile-first grid |
| Node.js backend, REST APIs | `services/api/` — Express 5, zod validation, centralized error handling, helmet, CORS, rate limiting |
| Microservices | Two independently runnable services (`api`, `agent`) that talk over HTTP and share nothing but a JWT secret |
| Authentication | `services/api/src/auth/` — bcrypt password hashing, HS256 JWT with pinned algorithm and expiry, constant-time-ish login (no user enumeration) |
| Authorization | Role check middleware (`requireRole`), per-resource ownership check (`loadAuthorized`), and the agent inherits the caller's permissions |
| LLM APIs | `services/agent/src/llm/anthropic.ts` — Anthropic Messages API over `fetch`, behind a provider interface |
| Agentic workflows | `services/agent/src/agent.ts` — tool-calling loop with step budget, argument validation, error feedback, and a visible step trace in the UI |

## Architecture

```
┌──────────────┐   /api/*    ┌──────────────────────┐
│  React app   │────────────▶│  api service  :4000  │  users, tasks, JWT, RBAC
│  (Vite)      │             └──────────▲───────────┘
│              │   /agent/*             │ HTTP + caller's JWT
│              │────────────▶┌──────────┴───────────┐        ┌────────────────┐
└──────────────┘             │ agent service :4001  │───────▶│ LLM provider   │
                             │  agent loop + tools  │        │ Anthropic/mock │
                             └──────────────────────┘        └────────────────┘
```

**Key design decision:** the agent never has its own privileges. Its tools call the API using the *user's* JWT, so every tool call goes through the same authentication, role checks and ownership checks as a click in the UI. A member's agent cannot read or change another member's tasks, and an admin's agent can see everything an admin can.

Other agent safety choices:

- **Narrow tool surface** — `list_tasks`, `create_task`, `update_task`, `get_summary`. There is intentionally no delete tool.
- **Tool arguments are validated with zod** before any API call; invalid calls come back to the model as `is_error` tool results so it can correct itself.
- **Step budget** (`AGENT_MAX_STEPS`, default 6) stops runaway loops.
- **Prompt-injection posture** — the system prompt tells the model that task titles and tool output are data, not instructions. Combined with the narrow tools and user-scoped permissions, the worst a malicious task title can do is act within what that user could already do.
- **Per-user rate limit** on `/chat`; upstream LLM errors are logged server-side and returned to the client as a generic 502.

## Run it

Requires Node 20.11+.

```bash
npm install
npm run dev          # api :4000, agent :4001, web http://localhost:5173
```

Demo accounts (password `demo1234`): `member@demo.dev` (sees only own tasks) and `admin@demo.dev` (sees all tasks, can list users). Or register a new account (always created as `member`).

### Use a real LLM

```bash
cp .env.example .env
# set ANTHROPIC_API_KEY=...   (optionally ANTHROPIC_MODEL=...)
npm run dev
```

With no key, the agent service starts in **demo mode**: a scripted `MockProvider` that recognises a few phrasings ("show my tasks", "add a high priority task: … due 2026-12-20", "mark the mobile nav bug as done", "summarize my workload", "what should I work on first?"). It is **not a model** — it just returns the same `tool_use` / `end_turn` responses a model would, so the whole pipeline (loop, tools, authorization, UI trace) works offline. The UI states which mode is active. Set `LLM_PROVIDER=mock` to force it even when a key is present.

### Other commands

```bash
npm test             # 30 tests: API auth/RBAC/validation, agent loop, tools, HTTP layer, Anthropic request mapping
npm run typecheck    # all three workspaces
npm run build        # production build of the client
```

## API

All routes except `/health` and `/auth/register|login` require `Authorization: Bearer <jwt>`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/register` | `{ name, email, password }` → `{ token, user }`. Role is always `member`. |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }`. Same error for wrong password / unknown email. |
| GET | `/auth/me` | Current user |
| GET | `/tasks?status=` | Members: own tasks. Admins: all. |
| GET | `/tasks/summary` | Counts by status, overdue, due in 7 days (same scoping) |
| POST | `/tasks` | `{ title, priority?, status?, dueDate? }` — owner is the caller |
| PATCH | `/tasks/:id` | Owner or admin, otherwise 403 |
| DELETE | `/tasks/:id` | Owner or admin, otherwise 403 |
| GET | `/users` | Admin only (403 for members); never returns password hashes |

Agent service: `POST /chat` `{ message, history? }` → `{ reply, steps, stoppedEarly, provider, model }` and `GET /health`.

## Project layout

```
client/                  React + Vite
  src/api/               typed fetch wrapper + client for both services
  src/auth/              AuthContext (session restore, login/register/logout)
  src/hooks/useTasks.ts  server-state hook
  src/components/        LoginForm, Dashboard, TaskBoard/Card/Form, AgentChat, AgentTrace
services/api/            Express REST API
  src/auth/              tokens, middleware (authenticate/requireRole), routes
  src/tasks/             schemas (zod) and routes (ownership checks)
  src/store.ts           in-memory repository (single seam to swap for a database)
services/agent/          Agent service
  src/agent.ts           the loop
  src/tools.ts           tool definitions + validated execution
  src/llm/               provider interface, Anthropic (fetch), offline mock
  src/apiClient.ts       HTTP client that forwards the caller's JWT
```

## Honest limitations

Worth knowing before you present this, and good things to mention yourself:

- **Storage is in-memory.** Data resets on restart and the API can't run as multiple instances. `InMemoryStore` is the only thing to replace for Postgres/SQLite.
- **The Anthropic provider has unit tests for its request/response mapping but has not been run against the live API in this repo's test suite** — try it with your own key before demoing it as "live".
- **Token storage:** the JWT is kept in `sessionStorage` for simplicity. Production apps should prefer an httpOnly, SameSite cookie, plus refresh-token rotation and revocation.
- **Shared-secret JWT (HS256)** keeps the two services simple. With more services, asymmetric keys (RS256/EdDSA + JWKS) avoid distributing the signing secret.
- **Shared types are duplicated** between services and client. A shared package or an OpenAPI-generated client would remove that.
- **Responses aren't streamed** — the UI shows the full reply and trace once the loop finishes. SSE streaming is the natural next step.
- **Accessibility** was built in (labels, landmarks, live region, focus management, contrast-checked tokens, reduced motion) but not audited with a screen reader or automated tooling, and the client has no automated tests yet.
- Overdue/“due this week” use UTC dates.

## Deploying

- **Client** (e.g. Vercel): build with `VITE_API_URL` and `VITE_AGENT_URL` pointing at the deployed services.
- **Services** (e.g. Render, Railway, Fly): run `npm start -w @taskpilot/api` and `npm start -w @taskpilot/agent`. Set the **same** `JWT_SECRET` on both (required when `NODE_ENV=production`), `CLIENT_ORIGIN` to the client's URL for CORS, and on the agent `API_URL` to the API's URL plus optionally `ANTHROPIC_API_KEY`.

## Ideas to extend

Postgres + migrations, refresh tokens, SSE streaming of agent steps, human-in-the-loop confirmation for destructive tools, Playwright + axe tests, OpenAPI spec with a generated client, an eval suite for the agent's tool choices.
