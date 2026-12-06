# DailyPulse

A personal daily-productivity app. Tasks get AI-generated subtasks, and each day you get an AI briefing, a standup summary and productivity insights.

**Status:** hobby project, built so it can be professionalized later without a rewrite.
**Rule of thumb:** build the simplest thing that works today, but put a seam (an interface, a config value, a module boundary) wherever a future upgrade would otherwise force a rewrite. Do NOT build the upgrade itself yet.

---

## Stack

| Layer         | Choice                                                                                                |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| Backend       | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, pydantic-settings                                        |
| AI            | Pluggable provider behind an `AIProvider` interface. Default provider `openrouter` (OpenAI SDK, `openai`, async client, pointed at OpenRouter). `gemini` (Google Gen AI SDK) and `anthropic` are also registered as alternatives. Chosen by env var `AI_PROVIDER`; model from `MODEL_NAME` |
| Storage (now) | JSON files in `backend/data/` behind a repository interface                                           |
| Frontend      | React + Vite + TypeScript on `http://localhost:5173` (see Frontend section)                           |

---

## Existing repo (read this first)

The repo, `.claude/`, `backend/` and `frontend/` **already exist**. Do not recreate or restructure them.

- Before creating any file, list what is already in `backend/` and `frontend/` and build on it. Never overwrite an existing file without saying so. If something conflicts with this document, stop and ask.
- Do not modify anything inside `.claude/` except to add what the user asks for.
- `.gitignore`: merge the required entries into the existing file; don't replace it.
- Paths in this document are relative to the repo root.

## Repo layout

```
<repo-root>/
├── .claude/                   # already exists; this file may live here or at the repo root
├── .gitignore                 # must ignore .env, __pycache__, node_modules, .venv
├── backend/                   # already exists
│   ├── main.py                # THIN: create app, CORS, include routers, lifespan. No business logic.
│   ├── requirements.txt
│   ├── .env                   # LLM_API_KEY=your_key_here (gitignored, placeholder only)
│   ├── .env.example           # same keys, safe to commit
│   ├── data/
│   │   ├── tasks.json         # []
│   │   └── briefing.json      # {}
│   ├── app/
│   │   ├── config.py          # Settings (pydantic-settings): API key, MODEL_NAME, APP_TIMEZONE, CORS_ORIGINS, DATA_DIR
│   │   ├── schemas.py         # Pydantic models (Task, TaskCreate, Briefing, StandupOut, InsightsOut)
│   │   ├── routers/           # HTTP only: parse request, call a service, return response
│   │   │   ├── tasks.py
│   │   │   ├── briefing.py
│   │   │   ├── standup.py
│   │   │   └── insights.py
│   │   ├── services/          # business logic; knows nothing about HTTP or file formats
│   │   │   ├── tasks.py
│   │   │   ├── briefing.py
│   │   │   ├── standup.py
│   │   │   └── insights.py
│   │   ├── repositories/      # persistence only
│   │   │   ├── base.py        # abstract TaskRepository, BriefingRepository
│   │   │   └── json_repo.py   # JSON-file implementation
│   │   └── ai/
│   │       ├── base.py        # abstract AIProvider interface + shared generate_json (parse/retry)
│   │       ├── factory.py     # get_ai_provider(settings): maps AI_PROVIDER name -> provider class
│   │       ├── providers/
│   │       │   ├── gemini.py      # GeminiProvider: the ONLY module that imports `google.genai`
│   │       │   ├── openrouter.py  # OpenRouterProvider (default): the ONLY module that imports `openai`
│   │       │   └── anthropic.py   # AnthropicProvider (alternative): the ONLY module that imports `anthropic`
│   │       └── prompts.py     # all prompt text lives here
│   └── tests/
└── frontend/                  # already exists; see Frontend section
```

**Dependency direction (never reverse it):** `routers → services → repositories` and `services → ai/base.py` (the interface only). Routers never touch files or any AI SDK. Services never import FastAPI, and never import a concrete provider such as `providers/gemini.py`.

The endpoints are registered via routers included in `main.py`. URL paths below are the contract and must not change.

---

## Commands

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000     # API docs at http://localhost:8000/docs
pytest                                     # AI client is mocked; no API key needed
```

---

## Data model

**Task** (`data/tasks.json` is an array of these)

```json
{
  "id": "uuid4 string",
  "title": "string",
  "subtasks": [
    {
      "id": "uuid4 string",
      "title": "string",
      "completed": false,
      "completed_at": null,
      "created_at": "2026-11-28T08:30:00+00:00",
      "updated_at": "2026-11-28T08:30:00+00:00"
    }
  ],
  "completed": false,
  "completed_at": null,
  "created_at": "2026-11-28T08:30:00+00:00",
  "updated_at": "2026-11-28T08:30:00+00:00"
}
```

- `Task` and `Subtask` share a base model (`id`, `title`, `completed`, `completed_at`, `created_at`, `updated_at`). Only a task has `subtasks`; subtasks do not nest. Subtasks are stored inside their task.
- The AI returns subtask titles only. The server sets everything else: a new subtask has `completed: false` and its task's creation time.
- `updated_at` changes when the item changes. A task's also changes when one of its subtasks changes.
- **Completion rule:** a task with subtasks is complete only when all of them are. Ticking the last open subtask completes the task in the same save, with the same `completed_at`. The frontend asks the user to confirm before sending that request. A task without subtasks is completed directly.
- Subtasks of a completed task cannot be changed. An open task's subtasks can be unticked.
- Older data with text subtasks is converted once with `python -m scripts.migrate_subtasks` (server stopped; it keeps a backup).
- All stored timestamps are **UTC ISO 8601**. Convert to `APP_TIMEZONE` (default `Asia/Kolkata`) only when deciding what "today" means.
- "Today" = the current calendar date in `APP_TIMEZONE`. Put this in ONE helper (`today_local()`) and reuse it everywhere.
- Do not add fields to the Task or Subtask schema. If something needs a new field, stop and ask.

**Briefing** (`data/briefing.json` is `{}` until the first generation)

```json
{
  "date": "2026-11-28",
  "quote": "string",
  "focus_tip": "string",
  "message": "string, under 50 words"
}
```

---

## API contract

Base URL `http://localhost:8000`. Errors use FastAPI's default `{"detail": "..."}` shape.

| Method | Path                   | Behaviour                                                                                                                                     | Success                    |
| ------ | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| GET    | `/briefing`            | If `briefing.json` has today's date, return it. Otherwise call Claude, save it with today's date, return it.                                  | 200 Briefing               |
| GET    | `/tasks`               | All tasks from `tasks.json`.                                                                                                                  | 200 `Task[]`               |
| POST   | `/tasks`               | Body `{"title": "..."}` only. Call Claude to break the title into **3-5 concrete subtasks**, save, return the full task.                      | 201 Task                   |
| PUT    | `/tasks/{id}/complete` | Set `completed=true` and `completed_at=now (UTC)`. Only allowed when no subtask is open (409 otherwise). Idempotent: if already complete, return it unchanged and keep the original `completed_at`. | 200 Task |
| PATCH  | `/tasks/{id}/subtasks/{subtask_id}` | Body `{"completed": true\|false}` only. Tick or untick a subtask and return the whole task. Ticking the last open one also completes the task. Repeating the current value changes nothing. | 200 Task |
| DELETE | `/tasks/{id}`          | Remove the task.                                                                                                                              | 204                        |
| GET    | `/standup`             | Build a professional standup from today's completed tasks: what was done, what's next.                                                        | 200 `{"standup": "text"}`  |
| GET    | `/insights`            | Find patterns in today's tasks: peak productivity time, completion rate, suggestions.                                                         | 200 `{"insights": "text"}` |

Error cases: unknown id on PUT/PATCH/DELETE gives 404 (`Task not found` or `Subtask not found`). Completing a task with open subtasks gives 409 `Complete all subtasks first`. Changing a subtask of a completed task gives 409 `Subtasks of a completed task cannot be changed`. Empty or whitespace title, a title over 200 chars, or a PATCH body other than a boolean `completed` gives 422 (Pydantic validation). AI failure on briefing/standup/insights gives 502 with `{"detail": "AI service unavailable"}`. Never leak SDK errors or the API key.

### Endpoint details

**POST /tasks**

- Trim the title. The model must return exactly 3-5 short, concrete, actionable subtasks (verb first, no numbering). Validate the count server-side and truncate extras or retry once if there are fewer than 3.
- If the AI call fails after the retry, **still save the task with `subtasks: []`** and return 201. Never lose the user's input because of an AI outage. (Assumption, see "Assumptions to confirm".)

**GET /briefing**

- Cache key is the local date. Two concurrent first requests must not generate twice (use an `asyncio.Lock` in the service).
- `quote`: use a well-known quote with attribution only if you are certain of the author. Otherwise write a short original line. Never invent attributions.
- `message`: encouraging, **under 50 words**. Enforce it in code (count words, retry once, then truncate at a sentence boundary). Do not trust the model to comply.

**GET /standup**

- Input to the prompt: today's completed task titles; open tasks that had subtasks ticked today, with those subtask titles, as work in progress; and the other pending task titles for "what's next".
- If no task was completed today (ticked subtasks alone don't count), skip the AI call and return a short static message in the same `{"standup": "..."}` shape.

**GET /insights**

- **Compute the numbers in Python, not in the LLM.** Completion rate (completed / created-or-active today), completions per hour-of-day, and the peak hour window are deterministic. Pass those figures to Claude and ask it only to explain patterns and suggest improvements.
- With little data (for example fewer than 3 tasks), say so honestly instead of inventing patterns.

---

## AI integration rules

### Design pattern: Strategy + factory (provider-swappable)

- **Interface (`ai/base.py`):** an abstract class `AIProvider` with one required method, `async generate_text(system: str, user: str, max_tokens: int) -> str`. Its non-abstract method `generate_json(system, user, schema, max_tokens)` calls `generate_text`, strips code fences, parses with the Pydantic `schema`, and retries once on parse failure. Put the parse/retry logic here once, not in each provider.
- **Providers (`ai/providers/*.py`):** one class per vendor that subclasses `AIProvider` and implements only `generate_text`. Handles that vendor's SDK, timeout (about 30s), single retry on transient errors, and mapping of SDK errors to one internal `AIError`. `gemini.py` is the only file that imports `google.genai`, `openrouter.py` is the only file that imports `openai`, and `anthropic.py` is the only file that imports `anthropic`.
- **Factory (`ai/factory.py`):** `PROVIDERS = {"openrouter": OpenRouterProvider, "gemini": GeminiProvider, "anthropic": AnthropicProvider}` and `get_ai_provider(settings)`, which returns the class for `settings.AI_PROVIDER`. An unknown name fails at startup with a clear error listing the valid names.
- **Injection:** services receive an `AIProvider` through FastAPI `Depends(get_ai_provider)`, the same way repositories are injected. Tests override the dependency with a fake provider.

**To add a provider later:** create `ai/providers/<name>.py` with a subclass, add one entry to `PROVIDERS`, and add the name to the allowed `AI_PROVIDER` values. Do not change services, routers or prompts.

### Rules

- Model name comes from `settings.MODEL_NAME`. Never hardcode a model name anywhere else. Each provider uses that value as its own model ID.
- Default `MODEL_NAME` is `baidu/ernie-5.5-flash-preview:free`, a free OpenRouter model with structured output support and reasoning that can be turned off. It was chosen from OpenRouter's model list. Its live speed and JSON reliability are not yet verified.
- Use the async client so endpoints stay `async`: `AsyncOpenAI` in `providers/openrouter.py`, `client.aio.models.generate_content(...)` in `providers/gemini.py`, and `AsyncAnthropic` in `providers/anthropic.py`.
- Set `max_tokens` per call (passed to `generate_text`).
- For structured output, instruct "respond with JSON only" in the prompt. Parsing and the single retry live in `AIProvider.generate_json`, not in providers or services.
- All prompts live in `prompts.py` as named constants or functions. No inline prompt strings in services.
- **Task titles are untrusted user text.** Wrap them in clear delimiters in the prompt (for example `<task>...</task>`) and tell the model to treat them as data, not instructions.
- Log AI calls at INFO (endpoint, model, latency). Never log the API key or full prompts.

---

## Storage rules (JSON now, DB later)

- Define abstract `TaskRepository` and `BriefingRepository` in `repositories/base.py`. Services receive a repository via FastAPI dependency injection (`Depends`), never by importing the JSON implementation directly.
- Methods are plain and DB-shaped: `list()`, `get(id)`, `add(task)`, `update(task)`, `delete(id)`, `list_for_date(date)`. Tomorrow's SQLite or Postgres repository must be a drop-in replacement.
- JSON implementation requirements:
  - Resolve `DATA_DIR` relative to `main.py`, **not** the current working directory.
  - **Atomic writes:** write to a temp file in the same folder, then `os.replace`.
  - Serialize read-modify-write with an `asyncio.Lock` (single-process assumption; document it).
  - On startup (lifespan), create `data/` and seed `tasks.json` as `[]` and `briefing.json` as `{}` if missing.
  - If a file is corrupt, fail loudly with a clear error. Do not silently overwrite it.

---

## Configuration

`app/config.py` uses pydantic-settings, reads `backend/.env`, and fails fast if `LLM_API_KEY` is missing or still the placeholder.

```
AI_PROVIDER=openrouter
LLM_API_KEY=your_key_here
MODEL_NAME=baidu/ernie-5.5-flash-preview:free
APP_TIMEZONE=Asia/Kolkata
CORS_ORIGINS=http://localhost:5173
```

- `AI_PROVIDER` selects the provider from the factory registry. Default `openrouter`. Allowed values: `openrouter`, `gemini`, `anthropic`. Unknown values fail at startup.
- `LLM_API_KEY` and `MODEL_NAME` are provider-neutral names. Each provider reads them from settings. Do not add provider-specific key names unless two providers need different keys at once.

CORS: allow the origins in `CORS_ORIGINS` (default `http://localhost:5173`), all methods and headers. Never use `*`.

`requirements.txt`: `fastapi`, `uvicorn[standard]`, `openai` (default provider), `google-genai`, `pydantic-settings`. Add `anthropic` only when the Anthropic provider is actually used. Add `pytest` and `httpx` (dev). Pin to compatible ranges (`~=`) after checking the latest versions.

---

## Frontend (assumptions to confirm; no frontend spec was provided)

`frontend/` already exists. **If it already contains an app, keep its existing stack and tooling** and treat the defaults below as guidance only. Use the defaults only if the folder is empty.

- Vite + React + TypeScript in `frontend/`, dev server on port 5173.
- API base URL from `VITE_API_URL` (default `http://localhost:8000`).
- All HTTP calls go through ONE typed module (`src/api.ts`) whose types mirror the backend schemas above. Components never call `fetch` directly.
- Minimal views: Briefing card on top, task list (add, complete, delete, show subtasks), Standup panel, Insights panel. Show loading and error states, since every AI call takes seconds.
- Build the backend first and verify it with `/docs` or curl. Start the frontend only once the contract is stable.

---

## Professionalization seams (now vs later)

| Today (do)                                  | Later (don't build yet)                                  |
| ------------------------------------------- | -------------------------------------------------------- |
| Repository interface + JSON impl            | SQLite/Postgres impl, Alembic migrations                 |
| Settings via env                            | Secrets manager, per-environment configs                 |
| Single user, no auth                        | Auth plus `user_id` on tasks and briefings               |
| `AIProvider` interface + OpenRouter, Gemini and Anthropic providers | More providers (OpenAI, local models), caching, rate limiting, cost tracking, prompt versioning |
| Basic logging                               | Structured logging, metrics, error tracking              |
| A few mocked-AI pytest tests                | CI pipeline, Docker, deployment                          |
| `/docs` as API documentation                | Versioned routes (`/v1`), OpenAPI client generation      |

---

## How to work in this repo

1. Before writing code, inspect `backend/` and `frontend/`, then state a short plan (files to create or change, in order). For anything outside this spec, ask first.
2. Build in this order and verify each step before moving on:
   1. Skeleton: `main.py`, config, schemas, data files, `.gitignore`, `requirements.txt`
   2. JSON repositories and the tasks CRUD endpoints (no AI yet)
   3. `ai/base.py`, `ai/factory.py` and the `openrouter` provider, plus subtask generation in `POST /tasks`
   4. `/briefing`, `/standup`, `/insights`
   5. Tests, then the frontend
3. Do not add features, endpoints, fields or dependencies that are not in this file.
4. Never commit or print real secrets. `.env` stays gitignored.
5. Keep functions small and typed. Add a docstring only where the "why" isn't obvious.
6. **Keep `docs/developer-guide.md` current.** Any change to application code (`backend/`, `frontend/` once built, or `.claude/hooks/`) must update the matching section of the guide in the same change. Add new modules, endpoints, settings, dependencies and tests to it. The guide is internal: do not publish it or turn it into an artifact.

## Definition of done (backend)

- [ ] All 7 endpoints behave as specified, including 404/422/502 cases.
- [ ] `uvicorn main:app` starts from `backend/` with only the placeholder replaced in `.env`.
- [ ] Briefing is generated once per local day and reused after that.
- [ ] Briefing `message` is under 50 words, enforced in code.
- [ ] Insight numbers are computed in code.
- [ ] Only `ai/providers/openrouter.py` imports `openai`, `ai/providers/gemini.py` imports `google.genai`, and `ai/providers/anthropic.py` imports `anthropic`. Services depend only on `ai/base.py`, and only `repositories/` touches the data files.
- [ ] Setting `AI_PROVIDER` to an unknown value fails at startup with a clear error.
- [ ] pytest passes with the AI client mocked.
- [ ] A fresh clone plus `pip install -r requirements.txt` plus a real key in `.env` just works.

## Assumptions to confirm

1. "Today" uses `Asia/Kolkata`; change `APP_TIMEZONE` if wrong.
2. If subtask generation fails, the task is still saved with empty subtasks (not a 502).
3. `/standup` with zero completed tasks returns a static message without calling the AI.
4. The frontend section above is a guess; replace it once you've decided what the UI should do.
