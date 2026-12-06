from fastapi import APIRouter, Depends

from app.dependencies import get_standup_service
from app.schemas import StandupOut
from app.services.standup import StandupService

router = APIRouter(tags=["standup"])


@router.get("/standup", response_model=StandupOut)
async def get_standup(service: StandupService = Depends(get_standup_service)):
    return StandupOut(standup=await service.get_standup())
