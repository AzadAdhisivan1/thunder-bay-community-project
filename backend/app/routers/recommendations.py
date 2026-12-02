"""GET /api/me/recommendations (US-13). Owner: Dhara. Login required."""

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.crud.recommendations import recommend
from app.db import get_db
from app.models import User
from app.routers.location import LocationFilter, location_params
from app.schemas import ServiceOut

router = APIRouter(prefix="/me", tags=["me"])


class RecommendationOut(BaseModel):
    service: ServiceOut
    reason: str


@router.get("/recommendations", response_model=list[RecommendationOut])
def recommendations(
    limit: int = Query(6, ge=1, le=20),
    location: LocationFilter = Depends(location_params),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    results = recommend(db, user, location.near, limit)
    return [
        RecommendationOut(
            service=ServiceOut.with_distance(r.service, r.distance_km) if r.distance_km is not None
            else ServiceOut.model_validate(r.service),
            reason=r.reason,
        )
        for r in results
    ]
