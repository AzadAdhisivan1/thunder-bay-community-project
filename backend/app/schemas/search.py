from pydantic import BaseModel

from app.schemas.category import CategoryOut
from app.schemas.service import ServiceOut


class Understood(BaseModel):
    category: CategoryOut | None = None
    keywords: list[str] = []
    user_type: str | None = None


class SmartSearchOut(BaseModel):
    understood: Understood
    results: list[ServiceOut]
    fallback: bool
