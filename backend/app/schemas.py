from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, StrictBool, field_validator

MAX_TITLE_LENGTH = 200


class WorkItem(BaseModel):
    """What a task and a subtask have in common."""

    id: str
    title: str
    completed: bool = False
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class Subtask(WorkItem):
    """One step of a task. It cannot have steps of its own."""


class Task(WorkItem):
    # A task with subtasks is complete only when all of them are. TaskService enforces this.
    subtasks: list[Subtask]


class SubtaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    completed: StrictBool


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str

    @field_validator("title")
    @classmethod
    def clean_title(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("title must not be empty")
        if len(title) > MAX_TITLE_LENGTH:
            raise ValueError(f"title must be {MAX_TITLE_LENGTH} characters or fewer")
        return title


class Briefing(BaseModel):
    date: date
    quote: str
    focus_tip: str
    message: str


class StandupOut(BaseModel):
    standup: str


class InsightsOut(BaseModel):
    insights: str


# Shapes the AI must return. They are validated before anything is saved.
class SubtaskDraft(BaseModel):
    subtasks: list[str]


class BriefingDraft(BaseModel):
    quote: str
    focus_tip: str
    message: str
