# DailyPulse Developer Guide

> **INTERNAL. Do not publish.** This document is for developers working on this repository.
>
> **Keep this document current.** Any change to application code (`backend/`, `frontend/`, or the Claude Code hooks in `.claude/`) must update the matching section here in the same change. See the rule in `.claude/CLAUDE.md`.

---

## Contents

1. [What the application does](#1-what-the-application-does)
2. [Status](#2-status)
3. [Repository layout](#3-repository-layout)
4. [Setup and running](#4-setup-and-running)
5. [Configuration](#5-configuration)
6. [Architecture](#6-architecture)
7. [Data model and storage](#7-data-model-and-storage)
8. [API reference](#8-api-reference)
9. [Feature behaviour in detail](#9-feature-behaviour-in-detail)
10. [AI layer](#10-ai-layer)
11. [Error handling](#11-error-handling)
12. [Time and timezones](#12-time-and-timezones)
13. [Logging](#13-logging)
14. [Testing](#14-testing)
15. [Developer tooling (hooks and formatting)](#15-developer-tooling-hooks-and-formatting)
16. [Dependencies](#16-dependencies)
17. [Adding a new AI provider](#17-adding-a-new-ai-provider)
18. [Known limitations and open questions](#18-known-limitations-and-open-questions)
19. [Glossary](#19-glossary)
20. [Frontend](#20-frontend)

---

## 1. What the application does

DailyPulse is a personal productivity app. It has one user and no login.

- **Tasks:** you add a task by title. An AI model breaks it into 3 to 5 concrete subtasks. You tick subtasks off; confirming the last one completes the task. A task without subtasks is completed directly. Tasks can be deleted.
- **Daily briefing:** once per local day, the AI writes a short briefing: a quote, a focus tip and an encouraging message under 50 words.
- **Standup:** a plain-text summary of what you completed today and what is still pending, written by the AI.
- **Insights:** a short explanation of your productivity pattern for today (completion rate, when you finish tasks). The numbers are calculated in code; the AI only explains them.

The backend (FastAPI) and the frontend (React and TypeScript, section 20) are both built.

---

## 2. Status

| Part | State |
|---|---|
| Backend API (`backend/`) | Implemented. 72 tests pass. Live AI calls have not been systematically checked. |
| Frontend (`frontend/`) | Implemented. Type check, build and lint pass. Checked in Chrome against the real backend with a fake AI. No automated frontend tests in the repository. |
| Auth, deployment, database | Not built, and not planned yet. See CLAUDE.md "Professionalization seams". |

---

## 3. Repository layout

```
Daily Pulse/                          repository root
├── .claude/                          Claude Code configuration (not application code)
│   ├── CLAUDE.md                     instructions for Claude Code: the product and architecture spec
│   ├── settings.json                 project hooks (formatting, end-of-turn message)
│   └── hooks/
│       └── format_python.py          hook script: runs black on edited .py files
├── .gitignore                        ignores .env and .env.* (not .env.example), caches, node_modules, .venv, backend/data/*.json and *.bak
├── docs/
│   └── developer-guide.md            this document (internal)
├── backend/
│   ├── main.py                       FastAPI app: lifespan, CORS, error handlers, router wiring
│   ├── requirements.txt              pinned dependencies (runtime and dev)
│   ├── scripts/
│   │   └── migrate_subtasks.py       one-time conversion of text subtasks to objects
│   ├── .env                          your real secrets (gitignored; currently needs your key)
│   ├── .env.example                  template for .env (safe to commit)
│   ├── data/
│   │   ├── tasks.json                tasks, stored as a JSON array
│   │   └── briefing.json             today's briefing, or {} before the first generation
│   ├── app/
│   │   ├── config.py                 Settings loaded from backend/.env and environment variables
│   │   ├── timeutil.py               the single definition of "now", "today" and local dates
│   │   ├── schemas.py                Pydantic models: API and stored shapes, and AI output shapes
│   │   ├── errors.py                 maps AI failures to HTTP 502
│   │   ├── dependencies.py           FastAPI dependencies that return the services from app.state
│   │   ├── routers/                  HTTP layer: parse request, call service, return response
│   │   │   ├── tasks.py
│   │   │   ├── briefing.py
│   │   │   ├── standup.py
│   │   │   └── insights.py
│   │   ├── services/                 business logic (no HTTP, no file formats)
│   │   │   ├── tasks.py
│   │   │   ├── briefing.py
│   │   │   ├── standup.py
│   │   │   └── insights.py
│   │   ├── repositories/             persistence only
│   │   │   ├── base.py               abstract TaskRepository and BriefingRepository
│   │   │   └── json_repo.py          JSON-file implementations and file helpers
│   │   └── ai/
│   │       ├── base.py               AIProvider interface, AIError, shared JSON parsing
│   │       ├── factory.py            picks the provider named in settings
│   │       ├── prompts.py            all prompt text
│   │       └── providers/
│   │           ├── openrouter.py     OpenRouter provider (default). Only file importing openai
│   │           ├── gemini.py         Gemini provider. Only file importing google.genai
│   │           └── anthropic.py      Anthropic provider. Only file importing anthropic
│   └── tests/
│       ├── conftest.py               test client factory and dependency overrides
│       ├── fakes.py                  FakeProvider: scripted AI replies, no network
│       ├── test_tasks.py
│       ├── test_subtasks.py
│       ├── test_migrate_subtasks.py
│       ├── test_briefing.py
│       ├── test_standup_insights.py
│       └── test_repositories_and_config.py
└── frontend/                         React app (see section 20)
```

---

## 4. Setup and running

Backend commands run from `backend/` (frontend setup is in section 20). The virtual environment lives in `backend/.venv`.

**First-time setup (Windows, Git Bash):**

```bash
cd backend
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
cp .env.example .env          # then put your real key in LLM_API_KEY
```

**Run the API:**

```bash
.venv/Scripts/python.exe -m uvicorn main:app --reload --port 8000
```

- API docs (interactive): http://localhost:8000/docs
- If `LLM_API_KEY` is missing or still `your_key_here`, startup stops with: `LLM_API_KEY is missing or still the placeholder. Set it in backend/.env.`

**Run the tests:**

```bash
.venv/Scripts/python.exe -m pytest -v
```

The tests never call a real AI model and need no key.

**Note on `uvicorn`:** it is installed only inside `.venv`. Calling plain `uvicorn` from a terminal fails with "command not found" unless the venv is activated. Use the `.venv/Scripts/python.exe -m uvicorn` form above.

---

## 5. Configuration

Settings are defined in `backend/app/config.py` using `pydantic-settings`. Values come from environment variables first, then from `backend/.env`.

| Setting | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `openrouter` | Which provider to use. Allowed: `openrouter`, `gemini`, `anthropic`. |
| `LLM_API_KEY` | empty | API key for the chosen provider. Must be set and not the placeholder, or startup fails. The same variable serves every provider, so it must hold the key for whichever provider is active. |
| `MODEL_NAME` | `baidu/ernie-5.5-flash-preview:free` | Model ID for the chosen provider. Must be an ID that provider accepts. The default is a free OpenRouter model. |

**Important:** `backend/.env` overrides these defaults. If `.env` sets `AI_PROVIDER=gemini`, the app uses Gemini whatever the default says. To run on OpenRouter, `.env` needs `AI_PROVIDER=openrouter`, an OpenRouter key in `LLM_API_KEY`, and an OpenRouter model ID in `MODEL_NAME`. The tests use `_env_file=None` so they check the code's defaults, not your local file.
| `APP_TIMEZONE` | `Asia/Kolkata` | Defines "today" and local hours. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated list of origins allowed to call the API. Never `*`. |
| `DATA_DIR` | `backend/data` | Folder holding the JSON data files. Resolved from `main.py`'s location, not the current folder. |

Rules:
- `require_api_key()` runs at startup and rejects a missing key or the placeholder `your_key_here`.
- An unknown `AI_PROVIDER` stops startup with a message listing the valid values.
- Settings are read once at import time in `config.py` as the `settings` object. Constructing `Settings(...)` directly is how tests supply values.

---

## 6. Architecture

### 6.1 Layers and dependency direction

```
HTTP request
   │
   ▼
routers/         parse request, validate input, return response
   │  (FastAPI Depends)
   ▼
services/        business rules: subtasks, briefing, standup, insights
   │         │
   ▼         ▼
repositories/  ai/base.py (interface only)
(JSON files)      │
                  ▼
              ai/providers/  (Gemini, Anthropic)
```

Rules, enforced by convention and by code review:
- Routers never touch files or AI SDKs.
- Services never import FastAPI and never import a concrete provider.
- Only `repositories/json_repo.py` reads or writes data files.
- Only `ai/providers/gemini.py` imports `google.genai`. Only `ai/providers/anthropic.py` imports `anthropic`.

### 6.2 Startup (`backend/main.py`)

`main.py` contains wiring only. The `lifespan` function does this at startup, in order:

1. `settings.require_api_key()`. Fails fast if the key is missing or a placeholder.
2. `ensure_data_files(DATA_DIR)`. Creates the folder and seeds missing files (`tasks.json` as `[]`, `briefing.json` as `{}`).
3. Creates the two JSON repositories.
4. `get_ai_provider(settings)`. Fails fast on an unknown provider name.
5. Reads both files once. A corrupt file stops startup here rather than on the first request.
6. Creates the four services and stores them on `app.state`. They are built once, so the briefing lock is shared by every request.

Then `main.py` adds CORS middleware, registers the error handler and includes the four routers.

### 6.3 Dependency injection

`backend/app/dependencies.py` has four functions, `get_task_service`, `get_briefing_service`, `get_standup_service` and `get_insights_service`. Each returns the matching service from `request.app.state`. Routers declare them with `Depends(...)`. Tests replace these four functions with fakes through `app.dependency_overrides`.

### 6.4 Module responsibilities

| Module | Responsibility |
|---|---|
| `main.py` | App creation, lifespan, middleware, router inclusion |
| `app/config.py` | Settings, placeholder check, CORS list parsing, timezone object |
| `app/timeutil.py` | `now_utc()`, `local_date(moment, tz)`, `today_local(tz)` |
| `app/schemas.py` | `WorkItem`, `Task`, `Subtask`, `SubtaskUpdate`, `TaskCreate`, `Briefing`, `StandupOut`, `InsightsOut`, and AI output shapes `SubtaskDraft`, `BriefingDraft` |
| `app/errors.py` | Turns `AIError` into HTTP 502 with a generic message |
| `app/dependencies.py` | Service getters for dependency injection |
| `app/routers/*.py` | One file per feature. Map service results to HTTP status codes |
| `app/services/tasks.py` | Create (with subtasks), tick subtasks, completion rules, delete, list |
| `app/services/briefing.py` | Daily briefing cache, word-limit enforcement, lock |
| `app/services/standup.py` | Builds today's standup input, skips AI when nothing is done |
| `app/services/insights.py` | Computes metrics in Python, asks the AI to explain them |
| `app/repositories/base.py` | Abstract `TaskRepository` and `BriefingRepository` |
| `app/repositories/json_repo.py` | JSON-file storage, atomic writes, locks, seeding, corruption checks |
| `app/ai/base.py` | `AIProvider` (abstract), `AIError`, JSON parsing with one retry |
| `app/ai/factory.py` | `PROVIDERS` registry and `get_ai_provider(settings)` |
| `app/ai/prompts.py` | All prompt text and the `<task>` wrapper |
| `app/ai/providers/openrouter.py` | `OpenRouterProvider` (default). Uses the `openai` SDK pointed at OpenRouter |
| `app/ai/providers/gemini.py` | `GeminiProvider` |
| `app/ai/providers/anthropic.py` | `AnthropicProvider` |

---

## 7. Data model and storage

### 7.1 Task (`data/tasks.json`, a JSON array)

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
      "created_at": "2026-11-28T08:30:00Z",
      "updated_at": "2026-11-28T08:30:00Z"
    }
  ],
  "completed": false,
  "completed_at": null,
  "created_at": "2026-11-28T08:30:00Z",
  "updated_at": "2026-11-28T08:30:00Z"
}
```

`Task` and `Subtask` both extend `WorkItem` (`id`, `title`, `completed`, `completed_at`, `created_at`, `updated_at`). Only a task has `subtasks`. They don't nest, and they are stored inside their task.

- `id`: a UUID4 string generated by the server.
- `title`: for a task, trimmed, 1 to 200 characters. For a subtask, the trimmed text from the AI.
- `subtasks`: 3 to 5 items, or `[]` if generation failed.
- `completed_at`: UTC time of completion, otherwise `null`. Unticking a subtask clears it.
- `created_at`: UTC time of creation. Subtasks share their task's value.
- `updated_at`: UTC time of the last change. A task's also moves when one of its subtasks changes.

**Completion rule:** a task with subtasks is complete exactly when all of them are. `TaskService` enforces it.

Timestamps are stored in UTC. Converting to the app timezone happens only when deciding what "today" means.

**Do not add fields to Task or Subtask.** CLAUDE.md requires asking before changing the schema.

**Converting old data:** files written before subtasks became objects hold `subtasks` as strings, and the server won't start with them. Stop the server, then run from `backend/`:

```bash
.venv/Scripts/python.exe -m scripts.migrate_subtasks
```

It checks the converted result against the schema, saves a timestamped `tasks.json.<time>.bak` next to the file, then writes atomically. Converted subtasks are unticked, except under completed tasks, where they take the task's completion time. Running it again changes nothing.

### 7.2 Briefing (`data/briefing.json`)

```json
{
  "date": "2026-11-28",
  "quote": "string",
  "focus_tip": "string",
  "message": "string, under 50 words"
}
```

The file holds `{}` until the first briefing is generated. The `date` is the local date in `APP_TIMEZONE`. Only one briefing is stored, for the current day.

### 7.3 Storage behaviour

Implemented in `app/repositories/json_repo.py`:

- **Paths:** `DATA_DIR` is resolved from the location of `main.py`, not from the current directory.
- **Atomic writes:** each save writes a temporary file in the same folder, then replaces the real file with `os.replace`. A crash during a write cannot leave half a file behind.
- **Locking:** `JsonTaskRepository` holds an `asyncio.Lock` for each add, update and delete, so read-modify-write cycles don't interleave. Reads take no lock. The lock assumes a single server process.
- **Corruption:** if a file is not valid JSON or doesn't match the schema, a `DataFileError` is raised. The file is left untouched. Startup reads both files once, so corruption stops the server immediately.
- **Seeding:** missing files are created at startup. Existing files are never overwritten.
- **Repository interface:** `list()`, `get(id)`, `add(task)`, `update(task)`, `delete(id)` and `list_for_date(day)` for tasks. `get()` and `save(briefing)` for the briefing. A SQL implementation can replace these classes without changing services.

`list_for_date(day)` returns tasks created on that local day or completed on it. It is used by insights and standup.

---

## 8. API reference

Base URL: `http://localhost:8000`. Interactive docs at `/docs`.

Error bodies use FastAPI's default shape, `{"detail": "..."}`.

| Method | Path | Behaviour | Success | Errors |
|---|---|---|---|---|
| GET | `/tasks` | All tasks. | 200, array of Task | none |
| POST | `/tasks` | Body `{"title": "..."}` only. Generates subtasks, saves, returns the task. | 201, Task | 422 invalid title or extra fields |
| PUT | `/tasks/{id}/complete` | Marks complete. Only when no subtask is open. Idempotent: an already-completed task is returned unchanged. | 200, Task | 404 unknown id, 409 open subtasks |
| PATCH | `/tasks/{id}/subtasks/{subtask_id}` | Body `{"completed": true or false}`. Returns the whole task. Ticking the last open subtask completes the task. | 200, Task | 404 unknown task or subtask, 409 task already completed, 422 invalid body |
| DELETE | `/tasks/{id}` | Removes the task. | 204, no body | 404 unknown id |
| GET | `/briefing` | Today's briefing, generated once per local day and reused. | 200, Briefing | 502 AI unavailable |
| GET | `/standup` | Plain-text standup for today. | 200, `{"standup": "text"}` | 502 AI unavailable |
| GET | `/insights` | Explanation of today's pattern. | 200, `{"insights": "text"}` | 502 AI unavailable |

**Validation rules for `POST /tasks`** (`app/schemas.py`):
- `title` is stripped of whitespace before checking.
- Empty after stripping → 422.
- More than 200 characters → 422.
- Any field other than `title` → 422 (`extra="forbid"`).

**Error responses:**
- 404 body: `{"detail": "Task not found"}` or `{"detail": "Subtask not found"}`.
- 409 body: `{"detail": "Complete all subtasks first"}` or `{"detail": "Subtasks of a completed task cannot be changed"}`.
- 502 body: `{"detail": "AI service unavailable"}`. The real reason is written to the server log only, so SDK details and keys never reach the client.

---

## 9. Feature behaviour in detail

### 9.1 Creating a task (`services/tasks.py`)

1. The title arrives already trimmed and validated.
2. `_subtask_titles_for(title)` asks the AI for subtask titles, up to two attempts:
   - An `AIError` on an attempt → the attempt is logged and the loop tries again.
   - Otherwise, blank items are dropped. If at least 3 remain, the first 5 are kept and returned.
   - If fewer than 3 remain, the loop tries again.
3. If both attempts fail, the function returns `[]`. The task is still saved, so user input is never lost because of an AI outage.
4. The server builds the task and a `Subtask` for each title, each with a new UUID4, `completed=False`, `completed_at=None`, and the same `created_at` and `updated_at`. The AI can't set any of these.

Note: each attempt goes through `generate_json`, which can itself make up to two model calls when the reply is not valid JSON. So one `POST /tasks` can use up to four model calls.

### 9.2 Completing tasks and subtasks

`TaskService` holds one `asyncio.Lock` from reading a task to saving it, so two quick changes can't overwrite each other, including with a future database repository.

**Ticking or unticking a subtask** (`set_subtask_completed`):
- Unknown task → 404. Unknown subtask → 404.
- Already in the requested state → the task is returned unchanged, timestamps included. This also makes a retried "last tick" safe.
- Otherwise, if the task is completed → 409.
- Otherwise the subtask changes, and `updated_at` moves on the subtask and the task.
- If every subtask is now complete, the task is completed in the same save, with the same `completed_at`.

The confirmation dialog for the last subtask is a frontend step. The API completes the task as soon as it receives that tick.

**Completing a task directly** (`complete_task`):
- Unknown id → 404. Already complete → returned unchanged.
- Any open subtask → 409.
- Otherwise `completed=True`, with `completed_at` and `updated_at` set to now. In the app this is how tasks without subtasks are finished.

There is no way to reopen a completed task.

### 9.3 Deleting a task

Returns whether a task was removed. Unknown id → router returns 404.

### 9.4 Daily briefing (`services/briefing.py`)

- **Cache check:** if the stored briefing's `date` equals today's local date, it is returned with no AI call.
- **Lock:** the service holds an `asyncio.Lock` across the check, the AI call and the save. Two first requests on the same day therefore produce one AI call. Other briefing requests wait for it.
- **Generation:** asks the AI for JSON with `quote`, `focus_tip` and `message`.
- **Word limit:** the `message` must be at most 49 words (`MAX_MESSAGE_WORDS`, i.e. under 50). If it is longer:
  1. One retry. If the retry fails with an AI error, the first attempt is kept.
  2. `truncate_to_word_limit` cuts the text at the last full sentence that fits. If the first sentence alone is too long, it cuts at 49 words.
- **Quote rule:** enforced in the prompt only. The model is told to use a quote only when certain of the author, and never to invent an attribution. The code cannot verify this.
- **Failure:** an AI error propagates and the router returns 502. Nothing is saved, so the next request tries again.

### 9.5 Standup (`services/standup.py`)

1. Loads tasks created or completed today.
2. Keeps the ones whose `completed_at` falls on today's local date.
3. If none → returns the fixed message `No tasks were completed today, so there is nothing to report yet.` **No AI call.**
4. Otherwise, looks at every open task, across all days. Those with subtasks ticked today are sent as "In progress", with those subtask titles. The rest are sent as "Still pending". Ticked subtasks alone don't count as a completion in step 3.
5. Asks the AI for plain text and returns it, trimmed.

### 9.6 Insights (`services/insights.py`)

1. Loads tasks created or completed today.
2. If there are fewer than 3 → returns a plain message saying there isn't enough data. **No AI call.**
3. Otherwise `compute_metrics` calculates, in Python:
   - `tasks_today`: number of tasks created or completed today.
   - `completed_today`: how many of those were completed today.
   - `completion_rate`: `completed_today / tasks_today` as a percentage, rounded to 1 decimal. `0.0` when there are no tasks.
   - `completions_by_hour`: count of completions per local hour.
   - `peak_window`: the hour with the most completions as `HH:00-HH+1:00`. Ties go to the earlier hour. `None` when there are no completions.
4. Those figures are formatted as text and sent to the AI, which is asked only to explain them and suggest improvements. It is told not to recalculate or invent figures.

Insights count tasks only. Subtasks don't affect any figure.

**Known subtlety:** a task created yesterday and completed today counts in both `completed_today` and `tasks_today`. This is intentional under the spec's "created-or-active today" wording, but it means the rate can reflect yesterday's work.

---

## 10. AI layer

### 10.1 Design

This is the Strategy pattern with a factory.

- `AIProvider` (`ai/base.py`) is the interface. Subclasses implement one method:
  `async generate_text(system, user, max_tokens) -> str`.
- `generate_json(system, user, schema, max_tokens)` is shared by all providers. It:
  1. Adds `Respond with JSON only. No markdown.` to the system prompt.
  2. Calls `generate_text`.
  3. Strips Markdown code fences, then parses with the Pydantic `schema`.
  4. On a parse error, calls the model once more. A second parse error raises `AIError("AI returned invalid JSON")`.
- `AIError` is the only exception services see. Provider SDK exceptions never leave the provider module.
- `PROVIDERS` in `ai/factory.py` maps names to classes: `openrouter` → `OpenRouterProvider`, `gemini` → `GeminiProvider`, `anthropic` → `AnthropicProvider`.
- `get_ai_provider(settings)` builds the instance with `LLM_API_KEY` and `MODEL_NAME`.

### 10.2 Gemini provider (`ai/providers/gemini.py`)

- SDK: `google-genai`. The client is `genai.Client(api_key=..., http_options=HttpOptions(timeout=30000))`. The timeout is in milliseconds, so this is 30 seconds.
- Calls `client.aio.models.generate_content(...)`, the async client, so endpoints don't block.
- System text goes in `system_instruction`. `max_output_tokens` is set from `max_tokens`.
- **Retry policy:** up to two attempts.
  - `ServerError` (5xx), or `ClientError` with code 429, is retried once.
  - Any other `ClientError` (for example a bad key, code 400) fails immediately.
  - Network or timeout exceptions are retried once.
  - After the final failure, raises `AIError`.
- An empty reply raises `AIError`.
- Logs `AI call provider=gemini model=... latency=...` at INFO on success.

### 10.3 Anthropic provider (`ai/providers/anthropic.py`)

- SDK: `anthropic`. The client is `AsyncAnthropic(api_key, timeout=30.0, max_retries=1)`. Retries are handled by the SDK.
- Calls `messages.create(model, max_tokens, system, messages=[user])`.
- Joins the text blocks of the reply. Empty → `AIError`.
- Any `anthropic.APIError` → `AIError`.

### 10.4 Prompts (`ai/prompts.py`)

All prompt text lives here, as constants or small functions:

| Name | Used by | Expects |
|---|---|---|
| `SUBTASKS_SYSTEM`, `subtasks_user(title)` | Task creation | JSON `{"subtasks": [...]}` |
| `BRIEFING_SYSTEM`, `briefing_user(today)` | Briefing | JSON `{"quote", "focus_tip", "message"}` |
| `STANDUP_SYSTEM`, `standup_user(done, pending)` | Standup | Plain text |
| `INSIGHTS_SYSTEM`, `insights_user(figures)` | Insights | Plain text |

**Prompt-injection protection:** task titles are untrusted, and subtask titles derive from them. `wrap_task(title)` removes any opening or closing task tag, in any letter case, and repeats until none is left (so `</ta</task>sk>` can't rebuild one). It then wraps the text in `<task>...</task>`. Every system prompt that includes user text says content inside `<task>` tags is data, not instructions.

### 10.6 OpenRouter provider (default, `ai/providers/openrouter.py`)

- SDK: `openai` (pinned `~=3.60.0`). OpenRouter accepts OpenAI's chat format, so the client is `openai.AsyncOpenAI(api_key, base_url="https://openrouter.ai/api/v1", timeout=30.0, max_retries=1)`.
- Call: `client.chat.completions.create(model, max_tokens, messages=[system, user], extra_body={"reasoning": {"effort": "none"}})`.
- **Reasoning off:** `extra_body` asks models that support it to skip their reasoning step, which makes replies faster. Models without that option should ignore it. This is untested against live models.
- **Retries:** the SDK retries transient errors once (`max_retries=1`). There's no extra retry in the provider.
- **Errors:** any `openai.APIError` becomes `AIError("OpenRouter call failed")`, so the key and SDK details never reach clients. An empty `choices` list or empty content raises `AIError`.
- Logs `AI call provider=openrouter model=... latency=...` on success.
- **Default model:** `baidu/ernie-5.5-flash-preview:free`. The choice came from OpenRouter's public model list (`/api/v1/models`). It's free, supports structured output, and its reasoning can be turned off. The list doesn't include speed figures, so its speed is not measured. Free models can be rate-limited or withdrawn, so check the model is still available if replies fail.

### 10.5 Logging of AI calls

Successful calls log the provider, model and latency. Prompts, replies, keys and SDK error bodies are not logged. Failures log only the endpoint path (in `errors.py`) or the attempt number (in services).

---

## 11. Error handling

| Situation | What happens | Client sees |
|---|---|---|
| Bad input to `POST /tasks` | Pydantic rejects it before the service runs | 422 |
| Unknown task id | Service returns `None` or `False` | 404 `{"detail": "Task not found"}` |
| Unknown subtask id | `SubtaskNotFoundError`, mapped in the router | 404 `{"detail": "Subtask not found"}` |
| Change not allowed by the completion rule | `TaskConflictError`, mapped in the router | 409 with the reason |
| AI failure on briefing, standup, insights | `AIError` propagates | 502 `{"detail": "AI service unavailable"}` (handler in `errors.py`) |
| AI failure during task creation | Retried, then saved with `[]` | 201 |
| Missing or placeholder key | `RuntimeError` at startup | Server does not start |
| Unknown `AI_PROVIDER` | `ValueError` at startup, lists valid names | Server does not start |
| Corrupt JSON data file | `DataFileError` at startup | Server does not start |
| Corrupt file found during a request | `DataFileError` is not caught | 500 (the file is not overwritten) |

---

## 12. Time and timezones

`app/timeutil.py` is the only place that defines time:

- `now_utc()`: current time in UTC. Used for `created_at` and `completed_at`.
- `local_date(moment, tz)`: the calendar date of a stored timestamp in the app timezone.
- `today_local(tz)`: today's date in the app timezone. This is "today" everywhere in the app.

Timezone names come from `APP_TIMEZONE` and are converted with `zoneinfo.ZoneInfo`. Windows has no built-in timezone database, so the `tzdata` package (listed in `requirements.txt`) must be installed. Without it, `ZoneInfo("Asia/Kolkata")` fails.

---

## 13. Logging

`main.py` sets `logging.basicConfig(level=INFO)`. Log lines look like:

```
2026-11-28 14:36:34,762 INFO app.ai.providers.gemini: AI call provider=gemini model=gemini-3.6-flash latency=0.84s
```

Warnings are logged for: a retried JSON parse, a retried subtask generation, a briefing message that was too long, and an AI failure on a given path. The API key and full prompts are never logged.

---

## 14. Testing

Run from `backend/`:

```bash
.venv/Scripts/python.exe -m pytest -v
```

Current result: 72 tests passing, no network calls.

**How the tests work:**
- `tests/fakes.py` defines `FakeProvider`. It returns scripted replies in order. A reply that is an `Exception` is raised instead. It counts calls, so tests can assert how often the AI was used.
- `tests/conftest.py` defines the `make_client` fixture. It builds a fresh data folder in a temporary directory, creates the real repositories and services with the fake provider, and overrides the four service dependencies. It returns a `TestClient` for the real app. It does not run the lifespan, so no key is needed.
- Repository and config tests call async functions with `asyncio.run`. The project does not use `pytest-asyncio`.

**What each file covers:**

| File | Covers |
|---|---|
| `test_subtasks.py` | New subtask defaults, tick and untick, automatic completion, 409 and 404 and 422 cases, repeat requests, simultaneous ticks |
| `test_migrate_subtasks.py` | Conversion and backup, running twice, invalid data left untouched |
| `test_tasks.py` | Creating (trimming, subtask count, retry, truncation, AI failure → `[]`), validation (422 cases), complete idempotence, 404s, delete |
| `test_briefing.py` | Once-per-day caching, word-limit retry and truncation, 502 with generic detail, `truncate_to_word_limit` |
| `test_standup_insights.py` | In-progress steps in the standup prompt, task tags in titles, standup skips AI when nothing is done, insights skip AI with too few tasks, insights 502, `compute_metrics` numbers and peak window |
| `test_repositories_and_config.py` | Seeding files, corrupt file is not overwritten, atomic writes leave no temp files, settings defaults, placeholder and missing key rejected, unknown provider message, Gemini provider builds offline, task timestamp validation |

**Also covered (added later):** `test_ai_providers.py` (16 tests) stubs the Gemini and Anthropic SDK calls and checks requests, retries, error mapping and key secrecy. `test_openrouter.py` (7 tests) does the same for OpenRouter, including the reasoning-off parameter. Both run the real provider code and make no network calls.

**Not covered by automated tests:**
- Real calls to OpenRouter, Gemini or Anthropic. These need a real key, and paid models cost money, so they are checked manually.
- Concurrency under real load.
- The frontend has no tests in the repository (section 20.6).

---

## 15. Developer tooling (hooks and formatting)

### 15.1 Formatting hook

`.claude/settings.json` has a `PostToolUse` hook for the `Write` and `Edit` tools:

```
python "$(git rev-parse --show-toplevel)/.claude/hooks/format_python.py"
```

`.claude/hooks/format_python.py`:
1. Reads the hook's JSON input from stdin.
2. Gets `tool_input.file_path`.
3. If the path ends in `.py`, runs `python -m black <path> --quiet`.
4. Other files are skipped.

Design notes:
- The command uses `git rev-parse --show-toplevel` so it works from any folder.
- black is installed in the main Python (version 26.10.1, also pinned in `requirements.txt`). The hook uses the main Python, not the venv.
- **Limitation:** the script always exits 0, so a failed black run is not reported back to Claude. Black's own error text is printed.
- The hook command was changed once. If the hook shows an error, run `/hooks` in Claude Code to reload settings.

### 15.2 Stop hook

The `Stop` hook in the same file prints `[DailyPulse] Claude finished - review output above` to stderr when Claude finishes a turn. It runs asynchronously.

---

## 16. Dependencies

From `backend/requirements.txt`, each pinned with `~=` (compatible-release) to the version installed when pinned:

| Package | Version | Why |
|---|---|---|
| fastapi | ~=0.165.0 | Web framework |
| uvicorn[standard] | ~=0.54.0 | ASGI server |
| openai | ~=3.60.0 | OpenRouter provider (default) |
| google-genai | ~=3.6.1 | Gemini provider |
| anthropic | ~=2.14.0 | Anthropic provider |
| pydantic-settings | ~=2.16.3 | Settings from env and `.env` |
| tzdata | ~=2026.6 | Timezone data on Windows |
| black | ~=26.10.1 | Code formatting (dev) |
| pytest | ~=9.2.0 | Tests (dev) |
| httpx | ~=0.29.0 | Used by FastAPI's `TestClient` (dev) |

Pydantic v2 is installed as a dependency of FastAPI and pydantic-settings.

---

## 17. Adding a new AI provider

1. Create `backend/app/ai/providers/<name>.py`.
2. Subclass `AIProvider` and implement `generate_text(system, user, max_tokens) -> str`.
   - Set a timeout and one retry for transient errors.
   - Convert every SDK exception to `AIError`.
   - Raise `AIError` on an empty reply.
3. Import the class in `ai/factory.py` and add it to `PROVIDERS`.
4. Add any new packages to `requirements.txt` with `~=`.
5. Add tests in the style of the existing ones, using the fake provider for logic. Only the new provider module may import its SDK.
6. Set `AI_PROVIDER=<name>` and `LLM_API_KEY` in `.env`.

No service, router or prompt needs to change.

---

## 18. Known limitations and open questions

**Limitations**
- **Single process only.** Locks are in-process `asyncio.Lock`s. Running several server workers would break the guarantees.
- **JSON storage.** Fine for one user. Not suitable for concurrent users or large data.
- **No authentication.** Anyone who can reach the API can read and change tasks. Run it on localhost only.
- **Briefing lock holds during the AI call.** A slow AI call makes other briefing requests wait.
- **Default model not verified live.** `baidu/ernie-5.5-flash-preview:free` exists and is free on OpenRouter's list, but its speed, JSON reliability and availability haven't been measured.
- **Free models are unreliable by nature.** They can be rate-limited or removed, and their queues vary.
- **Live AI paths are untested.** The AI endpoints have only been tested with stubbed SDK calls. No real request has been checked against OpenRouter, Gemini or Anthropic.
- **`.env` can silently pick the provider.** A local `.env` that sets `AI_PROVIDER` overrides the code default (see section 5).
- **Hook errors are hidden from Claude.** See section 15.1.
- **Task data is gitignored, so it isn't backed up by git.** `backend/data/*.json` and `*.bak` hold your tasks and are excluded from commits. A fresh clone starts with empty files seeded at startup. Back the folder up yourself if you care about the tasks.
- **Timestamps serialize with `Z`.** Pydantic writes UTC as `...Z`. This is valid ISO 8601, but it differs from the `+00:00` example in CLAUDE.md.
- **`create_task` may make up to four model calls** when replies are invalid JSON or fail (section 9.1).

**Open questions**
- Measure the default model's speed and JSON reliability with a few live calls, and decide whether to keep it or switch to a paid model.
- Update the "Frontend" section of `.claude/CLAUDE.md`. It still describes the frontend as undecided.
- Decide whether to add automated frontend tests.

---

## 19. Glossary

- **AI provider:** a service that generates text (Gemini, Anthropic). Hidden behind the `AIProvider` interface.
- **Briefing:** the once-per-day AI summary with quote, focus tip and message.
- **Completed today / touched today:** "completed today" means `completed_at` falls on today's local date. "Touched today" means created or completed today.
- **Factory:** the `get_ai_provider` function that chooses a provider from settings.
- **Idempotent:** repeating the call has the same effect as doing it once. Completing an already-complete task is idempotent.
- **Lifespan:** the startup and shutdown code in `main.py`.
- **Repository:** a class that loads and saves data. Here, JSON files.
- **Service:** a class holding business rules.
- **Strategy pattern:** swapping interchangeable implementations (providers) behind one interface.
- **Subtask:** a short action the AI proposes for a task. The app's screens call it a step.

---

## 20. Frontend

React 19, TypeScript, Vite 8 and Tailwind CSS 4, in `frontend/`.

### 20.1 Setup and running

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # type check, then production build in dist/
npm run typecheck
npm run lint       # oxlint
```

The backend must be running on port 8000. The dev server uses `strictPort`, because the API only allows the `http://localhost:5173` origin.

### 20.2 Configuration

Optional, in `frontend/.env.local` (see `frontend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | API base URL |
| `VITE_APP_TIMEZONE` | `Asia/Kolkata` | Must match the backend's `APP_TIMEZONE`, so both agree on "today" |

Tailwind 4 is configured in CSS. There is no `tailwind.config.js`: colours, fonts and animations are in the `@theme` block of `src/index.css`, and class names are detected automatically. PostCSS loads `@tailwindcss/postcss` from `postcss.config.ts`.

Custom classes live in `@layer components`. Don't reuse a Tailwind utility name for one (the task circle is `.task-ring` because `ring` is a utility).

### 20.3 Files

| Path (under `src/`) | Responsibility |
|---|---|
| `api.ts` | The only module that calls `fetch`. Types mirror `app/schemas.py`. `ApiError` carries a message fit to show the user |
| `App.tsx` | Page layout, derived lists, global actions, Ctrl/Cmd+K |
| `hooks/useTasks.ts` | Task state, saving, rollback, drafts, the short hold before a finished task moves |
| `hooks/useBriefing.ts` | Loads the briefing on start and when the day changes |
| `hooks/useGeneratedText.ts` | Standup and insights text, including whether it is out of date |
| `hooks/useNow.ts`, `hooks/useToasts.ts` | Clock for "today"; notifications |
| `lib/date.ts`, `lib/tasks.ts`, `lib/confetti.ts` | Timezone helpers, task calculations, celebration |
| `components/TaskWorkspace.tsx` | Composer, open list, completed list, confirmation requests |
| `components/TaskRow.tsx`, `CompletionRing.tsx`, `DraftRow.tsx`, `TaskComposer.tsx`, `CompletedSection.tsx` | Parts of the task list |
| `components/ConfirmDialog.tsx` | Dialog for the last subtask and for deleting. Stays open if the save fails |
| `components/BriefingPanel.tsx`, `BriefingArt.tsx` | Morning briefing |
| `components/ProgressPanel.tsx`, `ReviewPanel.tsx` | Daily progress; standup and insights |
| `components/CommandPalette.tsx`, `Header.tsx`, `Toaster.tsx` | Palette, top bar, notifications |

Libraries: `motion` (animation), `lucide-react` (icons), `cmdk` (palette), `@radix-ui/react-dialog` and `@radix-ui/react-alert-dialog` (accessible dialogs), `canvas-confetti`, and self-hosted Geist fonts from `@fontsource-variable`.

### 20.4 Behaviour

- **What the lists show:** open tasks from any day; "Completed today" holds tasks completed on today's date, collapsed by default.
- **Progress:** tasks completed today divided by those plus all open tasks. There is one bar segment per task (a single bar above 20). Open segments fill faintly as subtasks are ticked, without changing the percentage. This can differ from the completion rate in insights, which only counts tasks created or completed today.
- **Standup** appears after a task is completed today. **Insights** appear once 3 tasks were created or completed today, matching the backend.
- **Subtask ticks** show immediately and roll back if saving fails. Requests for one task are sent one at a time.
- **Last open subtask:** the app asks first and sends nothing until confirmed. Cancel or Esc changes nothing. A failed save shows the error in the dialog.
- **Task circle:** for a task with open subtasks it shows progress; clicking it opens the task and says how many are left. Otherwise it completes the task.
- **Adding a task:** a placeholder row appears at once. If saving fails, the title stays there with "Try again" and "Discard". It isn't kept across a page reload.
- **Refresh briefing** fetches `/briefing` again. The backend keeps one briefing per day, so the app says when nothing changed.
- **Deleting** asks for confirmation.
- Reduced-motion settings turn off confetti and most movement.

### 20.5 Design rules

Neutral graphite surfaces with mint used only for progress, completion, focus and selection. Geist for the interface; Geist Mono for the command search, standup output, shortcuts and counts. The layout follows the "Studio edition" reference.

### 20.6 Verification

There are no frontend tests in the repository. The first version was checked with a temporary browser script against the real backend, with a fake AI and a throwaway data folder: the completion flow including cancel, Esc and failed saves, rapid ticks, adding and retrying, deleting, standup copy, the command palette, offline states, keyboard-only use, reduced motion, and no horizontal scrolling from 1280 px down to 320 px.

