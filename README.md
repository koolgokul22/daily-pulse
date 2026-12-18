# DailyPulse

**An AI-assisted daily planner: add a task, get it broken into concrete subtasks, and end the day with a standup and productivity insights written for you.**

[![CI](https://github.com/koolgokul22/daily-pulse/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/koolgokul22/daily-pulse/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/backend_tests-pytest-0A9EDC?logo=pytest&logoColor=white)

<!-- Add a screenshot here once you have one, e.g. ![DailyPulse](docs/screenshot.png) -->

## What it does

- **Smart task breakdown:** type a task title and an LLM splits it into 3 to 5 actionable subtasks. Ticking the last subtask completes the task.
- **Daily briefing:** once per day you get a quote, a focus tip and a short encouraging message.
- **Standup generator:** a ready-to-paste standup from what you finished today and what is still open.
- **Productivity insights:** completion rate and peak hours are calculated in Python; the LLM only explains the numbers, so it can't invent them.
- **Polished UI:** command palette (Ctrl/Cmd+K), optimistic updates with rollback, accessible dialogs, reduced-motion support and a responsive layout down to 320 px.

## Highlights for reviewers

- **Swappable AI providers** (Strategy + Factory): OpenRouter (default), Google Gemini and Anthropic sit behind one `AIProvider` interface. Switching is one env var, `AI_PROVIDER`.
- **Layered backend:** `routers → services → repositories`. Routers never touch storage or an AI SDK; services never import FastAPI.
- **Storage behind an interface:** JSON files today with atomic writes and an async lock, designed so a SQLite or Postgres repository can drop in.
- **Defensive AI handling:** JSON parsing with one retry, word limits enforced in code, user text treated as data in prompts, and a task is still saved if the AI call fails.
- **Tested:** a pytest suite with a fake AI provider, so tests need no API key.

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript (Vite)<br/>src/api.ts"] -->|REST / JSON| API

    subgraph Backend["FastAPI backend"]
        API["Routers<br/>tasks · briefing · standup · insights"] --> SVC["Services<br/>business logic"]
        SVC --> REPO["Repository interface"]
        SVC --> AI["AIProvider interface"]
        REPO --> JSON[("JSON files<br/>data/")]
        AI --> F{"Factory<br/>AI_PROVIDER"}
        F --> OR["OpenRouter"]
        F --> GM["Gemini"]
        F --> AN["Anthropic"]
    end
```

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/tasks` | List tasks |
| `POST` | `/tasks` | Create a task; the AI adds 3 to 5 subtasks |
| `PATCH` | `/tasks/{id}/subtasks/{subtask_id}` | Tick or untick a subtask |
| `PUT` | `/tasks/{id}/complete` | Complete a task with no open subtasks |
| `DELETE` | `/tasks/{id}` | Delete a task |
| `GET` | `/briefing` | Today's briefing (generated once per day) |
| `GET` | `/standup` | Standup text for today |
| `GET` | `/insights` | Today's productivity insights |

Interactive docs are at `http://localhost:8000/docs` while the backend runs.

## Getting started

**Prerequisites:** Python 3.11+, Node.js, and an API key for one of the supported providers (OpenRouter has free models).

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # then set LLM_API_KEY
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

### Tests

```bash
cd backend
pytest
```

## Configuration

Set in `backend/.env` (see `.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `AI_PROVIDER` | `openrouter` | `openrouter`, `gemini` or `anthropic` |
| `LLM_API_KEY` | none | Key for the chosen provider |
| `MODEL_NAME` | see `.env.example` | Model ID for the chosen provider |
| `APP_TIMEZONE` | `Asia/Kolkata` | Decides what "today" means |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed frontend origin |

## Project structure

```
backend/
  main.py              app setup, CORS, routers
  app/routers/         HTTP layer
  app/services/        business logic
  app/repositories/    storage interface + JSON implementation
  app/ai/              provider interface, factory, prompts, providers/
  tests/               pytest suite with a fake AI provider
frontend/
  src/api.ts           the only module that calls the API
  src/components/      UI components
  src/hooks/           state and data hooks
```

## Roadmap

- Database storage (SQLite or Postgres) behind the existing repository interface
- Authentication and multiple users
- Docker setup and CI
- Frontend tests
