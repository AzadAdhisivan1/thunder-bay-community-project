"""Queries for accounts, favourites, preferences and search history (US-09, US-11, US-12, US-13)."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, joinedload

from app.auth import hash_password, normalize_email
from app.models import Category, Favourite, SearchHistory, Service, User

# How many searches to keep per user; older ones are deleted as new ones arrive.
HISTORY_LIMIT = 50


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == normalize_email(email)))


def create_user(db: Session, email: str, password: str, role: str = "user") -> User:
    user = User(email=normalize_email(email), password_hash=hash_password(password), role=role)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def end_sessions(db: Session, user: User) -> None:
    """Make every token issued so far invalid (log out everywhere)."""
    user.token_version += 1
    db.commit()


# --- favourites (US-11) ---

def list_favourites(db: Session, user: User) -> list[Service]:
    """The user's saved services, most recently saved first."""
    return list(db.scalars(
        select(Service)
        .join(Favourite, Favourite.service_id == Service.id)
        .options(joinedload(Service.category))
        .where(Favourite.user_id == user.id)
        .order_by(Favourite.created_at.desc(), Service.name, Service.id)
    ).all())


def add_favourite(db: Session, user: User, service_id: int) -> None:
    """Save a service. Saving it again does nothing."""
    if db.get(Favourite, (user.id, service_id)) is None:
        db.add(Favourite(user_id=user.id, service_id=service_id))
        db.commit()


def remove_favourite(db: Session, user: User, service_id: int) -> None:
    db.execute(delete(Favourite).where(Favourite.user_id == user.id, Favourite.service_id == service_id))
    db.commit()


# --- preferences (US-12) ---

def categories_by_slug(db: Session, slugs: list[str]) -> tuple[list[Category], list[str]]:
    """The categories for these slugs, plus any slugs that don't exist."""
    wanted = list(dict.fromkeys(slugs))  # unique, keep order
    found = {c.slug: c for c in db.scalars(select(Category).where(Category.slug.in_(wanted)))}
    return [found[s] for s in wanted if s in found], [s for s in wanted if s not in found]


def set_preferences(
    db: Session, user: User, user_type: str | None, max_distance_km: float | None, categories: list[Category]
) -> User:
    user.user_type = user_type
    user.max_distance_km = max_distance_km
    user.categories = categories
    db.commit()
    db.refresh(user)
    return user


# --- search history (input for US-13) ---

def record_search(db: Session, user: User, query: str, category_id: int | None = None) -> None:
    """Remember a logged-in user's search. Call it from the search endpoints (Santhosh, US-07).

    Keeps the newest HISTORY_LIMIT searches per user.
    """
    query = query.strip()
    if not query:
        return
    db.add(SearchHistory(user_id=user.id, query=query[:500], category_id=category_id))
    db.flush()
    keep = select(SearchHistory.id).where(SearchHistory.user_id == user.id).order_by(
        SearchHistory.created_at.desc(), SearchHistory.id.desc()
    ).limit(HISTORY_LIMIT)
    db.execute(delete(SearchHistory).where(
        SearchHistory.user_id == user.id, SearchHistory.id.not_in(keep.scalar_subquery())
    ))
    db.commit()


def recent_searches(db: Session, user: User, limit: int = 20) -> list[SearchHistory]:
    return list(db.scalars(
        select(SearchHistory)
        .where(SearchHistory.user_id == user.id)
        .order_by(SearchHistory.created_at.desc(), SearchHistory.id.desc())
        .limit(limit)
    ).all())
