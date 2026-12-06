# TaskPilot

**TaskPilot** is a full-stack task management application with an AI assistant. Users can manage tasks from a React dashboard or describe an action in natural language, such as “mark the mobile nav bug as done,” and let the agent carry it out through validated API tools.

The project demonstrates a TypeScript React frontend, Node.js REST services, JWT authentication, role-based authorization, and an LLM tool-calling workflow.

## Features

- **Task dashboard:** Create, view, and update tasks with status, priority, and due dates.
- **AI task assistant:** Ask questions and request task actions using natural language.
- **Visible agent trace:** Inspect the tools the assistant selected and the steps it performed.
- **Authentication:** Register and sign in with password hashing and JWT-based sessions.
- **Role-based access:** Members can access their own tasks; admins can view and manage all tasks.
- **API validation and protection:** Zod request validation, centralized error handling, security headers, CORS, and rate limiting.
- **Demo mode:** Run the complete agent workflow without an LLM API key using a scripted mock provider.
- **Responsive interface:** Mobile-first layout, light and dark themes, semantic markup, and accessibility features.

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, CSS |
| Backend | Node.js, Express 5, TypeScript |
| API validation | Zod |
| Authentication | JWT, bcryptjs |
| AI integration | Anthropic Messages API, tool calling |
| Testing | Vitest, Supertest |
| Development | npm workspaces, concurrently, tsx |

## Architecture

The application is split into three parts:

```text
                  ┌──────────────────────┐
                  │   React + Vite UI    │
                  │   localhost:5173     │
                  └──────────┬───────────┘
                             │
                  ┌──────────┴───────────┐
                  │                      │
             /api/*                  /agent/*
                  │                      │
       ┌──────────▼─────────┐  ┌─────────▼──────────┐
       │     API service    │◄─┤    Agent service   │
       │  Express :4000     │  │   Express :4001    │
       │ Auth, tasks, RBAC  │  │ Agent loop + tools │
       └────────────────────┘  └─────────┬──────────┘
                                         │
                                  ┌──────▼──────┐
                                  │ Anthropic   │
                                  │ API / Mock  │
                                  └─────────────┘
```

### Services

- **Client — `client/`:** React application containing the login flow, task dashboard, API clients, and AI chat interface.
- **API — `services/api/`:** Express REST API responsible for registration, login, task operations, and authorization.
- **Agent — `services/agent/`:** Separate Express service that runs the LLM tool-calling loop and invokes the API on behalf of the signed-in user.

### Important design decision: the agent uses the caller's permissions

The agent forwards the signed-in user's JWT when it calls the API. It does not receive a privileged system identity. This means the same ownership and role checks apply to actions initiated through chat as to actions initiated through the UI.

The agent exposes a deliberately limited set of tools: `list_tasks`, `create_task`, `update_task`, and `get_summary`. It has no delete-task tool. Tool arguments are validated before API calls, and a configurable step budget limits the agent loop.

## Run locally

### Requirements

- Node.js **20.11 or newer**
- npm

### 1. Clone the repository

```bash
git clone https://github.com/AnjaliVijaySirsam/taskpilot-ai-task-manager.git
cd taskpilot-ai-task-manager
```

### 2. Install dependencies

Run this from the project root:

```bash
npm install
```

### 3. Start the application

```bash
npm run dev
```

This starts all three services:

| Service | Local URL |
| --- | --- |
| React client | http://localhost:5173 |
| REST API | http://localhost:4000 |
| AI agent | http://localhost:4001 |

Open **http://localhost:5173** in your browser.

### 4. Sign in with a demo account

Both demo accounts use the password `demo1234`.

| Role | Email | Access |
| --- | --- | --- |
| Member | `member@demo.dev` | Can view and manage their own tasks |
| Admin | `admin@demo.dev` | Can view and manage all tasks and list users |

New registrations are assigned the member role.

### 5. Try the AI assistant

Try prompts such as:

- `show my tasks`
- `add a high priority task: prepare demo due 2026-12-20`
- `mark the mobile nav bug as done`
- `summarize my workload`
- `what should I work on first?`

Expand **Agent steps** below a response to inspect the tool calls made by the assistant.

## Configure a real AI provider

TaskPilot runs in mock demo mode when no Anthropic API key is configured. The mock provider is scripted and is **not a real language model**, but it allows you to try the agent pipeline without an API key.

To configure Anthropic:

1. Copy `.env.example` to `.env` in the project root.
2. Add your Anthropic API key to `ANTHROPIC_API_KEY`.
3. Optionally set `ANTHROPIC_MODEL` to a model available to your Anthropic account.
4. Restart the development servers.

Example:

```env
ANTHROPIC_API_KEY=your_anthropic_api_key
ANTHROPIC_MODEL=your_model_name
```

Keep your real `.env` file private. Never commit API keys or secrets. Set `LLM_PROVIDER=mock` to force mock mode.

## Environment variables

See [`.env.example`](.env.example) for the complete list.

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Shared signing secret used by the API and agent services |
| `JWT_EXPIRES_IN` | JWT lifetime |
| `API_PORT` | API service port (default: `4000`) |
| `AGENT_PORT` | Agent service port (default: `4001`) |
| `CLIENT_ORIGIN` | Allowed client origin for CORS |
| `API_URL` | API base URL used by the agent |
| `ANTHROPIC_API_KEY` | Optional key for the Anthropic provider |
| `ANTHROPIC_MODEL` | Anthropic model name |
| `LLM_PROVIDER` | Set to `mock` to force the mock provider |
| `AGENT_MAX_STEPS` | Maximum number of agent loop steps |
| `VITE_API_URL` | Optional deployed API URL for the client |
| `VITE_AGENT_URL` | Optional deployed agent URL for the client |

For production, configure a strong `JWT_SECRET` and use the same value for both backend services. Set `CLIENT_ORIGIN` to the deployed frontend origin.

## API overview

Protected routes require `Authorization: Bearer <jwt>`, except health checks and registration/login routes.

| Method | Endpoint | Description |
| --- | --- | --- |
| POST | `/auth/register` | Register a member account |
| POST | `/auth/login` | Sign in |
| GET | `/auth/me` | Get the current user |
| GET | `/tasks` | List tasks visible to the current user |
| GET | `/tasks/summary` | Get task counts and due-date summary |
| POST | `/tasks` | Create a task |
| PATCH | `/tasks/:id` | Update a task (owner or admin) |
| DELETE | `/tasks/:id` | Delete a task (owner or admin) |
| GET | `/users` | List users (admin only) |

The agent service exposes `POST /chat` and `GET /health`.

## Project structure

```text
taskpilot/
├── client/
│   └── src/
│       ├── api/              # Typed API clients
│       ├── auth/             # Authentication context
│       ├── components/       # Dashboard, task UI, AI chat
│       └── hooks/            # Task data hook
├── services/
│   ├── api/
│   │   └── src/
│   │       ├── auth/         # JWT and authentication routes
│   │       ├── tasks/        # Task routes and schemas
│   │       └── users/        # Admin user routes
│   └── agent/
│       └── src/
│           ├── llm/          # Anthropic and mock providers
│           ├── agent.ts     # Agent tool-calling loop
│           ├── tools.ts     # Tool definitions and execution
│           └── apiClient.ts # API client forwarding caller JWT
├── .env.example
├── package.json
└── README.md
```

## Tests and build

Run these commands from the project root:

```bash
npm test
npm run typecheck
npm run build
```

The test suite covers API authentication, authorization and validation, plus the agent loop, tools, HTTP layer, and Anthropic request mapping.

## Current limitations

This is a portfolio/demo project, not a production-ready task management platform. Known limitations:

- **In-memory storage:** tasks and users reset when the API process restarts. Persistent database storage has not been implemented.
- **Live Anthropic integration:** request/response mapping is covered by tests, but the live provider path has not yet been verified against the real Anthropic API in this project.
- **Session handling:** the client stores the JWT in `sessionStorage`. A production implementation should consider secure httpOnly cookies, refresh-token rotation, and token revocation.
- **No client-side automated tests:** the current automated tests focus on the API and agent services.
- **Accessibility testing:** accessibility considerations are included in the UI, but a full screen-reader and automated accessibility audit has not been completed.
- **No response streaming:** the assistant reply and trace are displayed after the agent loop completes.

## Possible next improvements

- Add PostgreSQL or SQLite persistence and database migrations.
- Add refresh-token rotation and session revocation.
- Stream agent responses and tool steps to the UI.
- Add confirmation for sensitive or destructive actions.
- Add end-to-end and accessibility tests.
- Publish an OpenAPI specification and generate typed clients.

---

Built as a portfolio project to demonstrate React, TypeScript, Node.js, REST API design, authentication, authorization, and AI agent integration.
