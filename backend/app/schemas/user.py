from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models import USER_TYPES
from app.schemas.category import CategoryOut

UserType = Literal[USER_TYPES]  # type: ignore[valid-type]


class Credentials(BaseModel):
    """Body of /api/auth/register and /api/auth/login. Checked in the router for clear messages."""

    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class UserOut(BaseModel):
    """A user as the API shows it. Never includes the password hash."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    role: str
    is_active: bool
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class PreferencesOut(BaseModel):
    user_type: UserType | None
    max_distance_km: float | None
    categories: list[CategoryOut]


class PreferencesIn(BaseModel):
    """Replaces all preferences. Send null / [] to clear one."""

    user_type: UserType | None = None
    max_distance_km: float | None = Field(None, gt=0, le=100)
    category_slugs: list[str] = Field(default_factory=list, max_length=20)
