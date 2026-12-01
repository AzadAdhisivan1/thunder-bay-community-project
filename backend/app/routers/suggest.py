"""POST /api/admin/suggest-category (US-14). Owner: Dhara. Admins only."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.auth import require_admin
from app.db import get_db
from app.models import Category, Service
from app.nlp import classifier
from app.schemas import CategoryOut

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class SuggestIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(None, max_length=5000)


class Alternative(BaseModel):
    category: CategoryOut
    confidence: float


class SuggestOut(BaseModel):
    category: CategoryOut | None
    confidence: float
    alternatives: list[Alternative]


@router.post("/suggest-category", response_model=SuggestOut)
def suggest_category(body: SuggestIn, db: Session = Depends(get_db)):
    services = db.scalars(select(Service).options(joinedload(Service.category))).all()
    model = classifier.train([(s.name, s.description, s.category.name) for s in services])
    result = classifier.suggest(model, body.name, body.description)
    by_name = {c.name: c for c in db.scalars(select(Category))}
    alternatives = [
        Alternative(category=CategoryOut.model_validate(by_name[name]), confidence=round(p, 3))
        for name, p in result.ranked[1:4] if name in by_name
    ]
    return SuggestOut(
        category=CategoryOut.model_validate(by_name[result.category]) if result.category in by_name else None,
        confidence=result.confidence,
        alternatives=alternatives,
    )
