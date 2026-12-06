from fastapi import APIRouter, Depends

from app.dependencies import get_briefing_service
from app.schemas import Briefing
from app.services.briefing import BriefingService

router = APIRouter(tags=["briefing"])


@router.get("/briefing", response_model=Briefing)
async def get_briefing(service: BriefingService = Depends(get_briefing_service)):
    return await service.get_briefing()
