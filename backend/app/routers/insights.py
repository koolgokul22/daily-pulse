from fastapi import APIRouter, Depends

from app.dependencies import get_insights_service
from app.schemas import InsightsOut
from app.services.insights import InsightsService

router = APIRouter(tags=["insights"])


@router.get("/insights", response_model=InsightsOut)
async def get_insights(service: InsightsService = Depends(get_insights_service)):
    return InsightsOut(insights=await service.get_insights())
