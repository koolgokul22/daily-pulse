from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.dependencies import get_task_service
from app.schemas import SubtaskUpdate, Task, TaskCreate
from app.services.tasks import SubtaskNotFoundError, TaskConflictError, TaskService

router = APIRouter(tags=["tasks"])


@router.get("/tasks", response_model=list[Task])
async def list_tasks(service: TaskService = Depends(get_task_service)):
    return await service.list_tasks()


@router.post("/tasks", response_model=Task, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate, service: TaskService = Depends(get_task_service)
):
    return await service.create_task(payload)


@router.put("/tasks/{task_id}/complete", response_model=Task)
async def complete_task(task_id: str, service: TaskService = Depends(get_task_service)):
    try:
        task = await service.complete_task(task_id)
    except TaskConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.patch("/tasks/{task_id}/subtasks/{subtask_id}", response_model=Task)
async def update_subtask(
    task_id: str,
    subtask_id: str,
    payload: SubtaskUpdate,
    service: TaskService = Depends(get_task_service),
):
    try:
        task = await service.set_subtask_completed(
            task_id, subtask_id, payload.completed
        )
    except SubtaskNotFoundError as exc:
        raise HTTPException(status_code=404, detail="Subtask not found") from exc
    except TaskConflictError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@router.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(task_id: str, service: TaskService = Depends(get_task_service)):
    if not await service.delete_task(task_id):
        raise HTTPException(status_code=404, detail="Task not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
