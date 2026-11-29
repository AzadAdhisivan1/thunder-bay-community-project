"""The logged-in user's own data: profile, favourites (US-11) and preferences (US-12). Owner: Azad."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.crud import services, users
from app.db import get_db
from app.models import User
from app.schemas import CategoryOut, PreferencesIn, PreferencesOut, ServiceOut, UserOut

router = APIRouter(prefix="/me", tags=["me"])


@router.get("", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


# --- favourites (US-11) ---

@router.get("/favourites", response_model=list[ServiceOut])
def list_favourites(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return users.list_favourites(db, user)


@router.put("/favourites/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def save_favourite(service_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if services.get_service(db, service_id) is None:
        raise HTTPException(status_code=404, detail="Service not found")
    users.add_favourite(db, user, service_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/favourites/{service_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favourite(service_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    users.remove_favourite(db, user, service_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# --- preferences (US-12) ---

def _preferences(user: User) -> PreferencesOut:
    return PreferencesOut(
        user_type=user.user_type,
        max_distance_km=user.max_distance_km,
        categories=[CategoryOut.model_validate(c) for c in user.categories],
    )


@router.get("/preferences", response_model=PreferencesOut)
def get_preferences(user: User = Depends(get_current_user)):
    return _preferences(user)


@router.put("/preferences", response_model=PreferencesOut)
def set_preferences(body: PreferencesIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    categories, unknown = users.categories_by_slug(db, body.category_slugs)
    if unknown:
        raise HTTPException(status_code=422, detail=f"Unknown categories: {', '.join(unknown)}")
    users.set_preferences(db, user, body.user_type, body.max_distance_km, categories)
    return _preferences(user)
