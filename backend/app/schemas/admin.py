from pydantic import BaseModel, ConfigDict, Field, HttpUrl

from app.schemas.service import ServiceOut


class ServiceIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid", allow_inf_nan=False)

    name: str = Field(min_length=1, max_length=200)
    category_slug: str = Field(min_length=1, max_length=100)
    address: str = Field(min_length=1, max_length=300)
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    description: str | None = None
    hours: str | None = None
    phone: str | None = Field(None, max_length=50)
    website: HttpUrl | None = Field(None, max_length=300)
    eligibility: str | None = None


class AdminServiceOut(ServiceOut):
    is_stale: bool


class UserStatusIn(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    is_active: bool
