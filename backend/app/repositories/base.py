from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date

from app.schemas import Briefing, Task


class TaskRepository(ABC):
    @abstractmethod
    async def list(self) -> list[Task]: ...

    @abstractmethod
    async def get(self, task_id: str) -> Task | None: ...

    @abstractmethod
    async def add(self, task: Task) -> None: ...

    @abstractmethod
    async def update(self, task: Task) -> None: ...

    @abstractmethod
    async def delete(self, task_id: str) -> bool: ...

    @abstractmethod
    async def list_for_date(self, day: date) -> list[Task]:
        """Tasks created or completed on the given local day."""


class BriefingRepository(ABC):
    @abstractmethod
    async def get(self) -> Briefing | None: ...

    @abstractmethod
    async def save(self, briefing: Briefing) -> None: ...
