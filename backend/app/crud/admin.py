"""US-10 listing administration; queries stay out of routers."""

from calendar import monthrange
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.models import Category, Service
from app.schemas.admin import ServiceIn


def stale_cutoff(now: datetime | None = None) -> datetime:
    now = now or datetime.now(timezone.utc)
    month_index = now.year * 12 + now.month - 1 - 6
    year, month = divmod(month_index, 12)
    month += 1
    return now.replace(year=year, month=month, day=min(now.day, monthrange(year, month)[1]))


def is_stale(service: Service, cutoff: datetime) -> bool:
    updated = service.last_updated
    if updated.tzinfo is None:  # SQLite timestamps are naive UTC.
        updated = updated.replace(tzinfo=timezone.utc)
    return updated < cutoff


def list_services(db: Session):
    cutoff = stale_cutoff()
    services = db.scalars(select(Service).options(joinedload(Service.category))).all()
    return sorted(services, key=lambda s: (not is_stale(s, cutoff), s.name, s.id)), cutoff


def list_categories(db: Session):
    # Unlike public browsing, editing needs categories even when they have no listings.
    return db.scalars(select(Category).order_by(Category.name, Category.id)).all()


def require_service(db: Session, service_id: int) -> Service:
    service = db.get(Service, service_id)
    if service is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return service


def save_service(db: Session, data: ServiceIn, service_id: int | None = None) -> Service:
    service = require_service(db, service_id) if service_id is not None else Service()
    category = db.scalar(select(Category).where(Category.slug == data.category_slug))
    if category is None:
        raise HTTPException(status_code=422, detail="Unknown category")
    fields = data.model_dump(exclude={"category_slug", "website"})
    fields['website'] = str(data.website) if data.website is not None else None
    for field, value in fields.items():
        setattr(service, field, value)
    service.category = category
    # Explicit even when all submitted fields are unchanged: the admin reviewed it.
    service.last_updated = datetime.now(timezone.utc)
    db.add(service)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A service with this name and address already exists") from None
    db.refresh(service)
    return service


def delete_service(db: Session, service_id: int) -> None:
    db.delete(require_service(db, service_id))
    db.commit()  # Database ON DELETE CASCADE removes favourites.


# US-15: administrative account status. Passwords never leave UserOut.
def list_users(db: Session):
    from app.models import User
    return db.scalars(select(User).order_by(User.created_at.desc(), User.id.desc())).all()


def set_user_active(db: Session, user_id: int, active: bool, actor_id: int):
    from app.crud.users import end_sessions
    from app.models import User
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == actor_id and not active:
        raise HTTPException(status_code=409, detail="You can't deactivate your own account")
    user.is_active = active
    if not active:
        end_sessions(db, user)  # Commits status and version together; all previous tokens expire.
    else:
        db.commit()
    db.refresh(user)
    return user
