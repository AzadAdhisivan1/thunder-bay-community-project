"""US-07 orchestration. NLP failures always use the original keyword query."""

import logging

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.crud.distance import with_distance
from app.crud.search import search_query
from app.crud.users import record_search
from app.models import Category, Service, User
from app.nlp import parser, ranking
from app.routers.location import LocationFilter
from app.schemas.search import SmartSearchOut, Understood
from app.schemas.service import ServiceOut

logger = logging.getLogger(__name__)


def smart_search(db: Session, text: str, location: LocationFilter, sort: str,
                 user: User | None = None) -> SmartSearchOut:
    radius = location.max_km
    if radius is None and location.near is not None and user is not None:
        radius = user.max_distance_km

    def load(query):
        if location.near is None:
            return list(db.scalars(query)), {}
        rows = with_distance(db, query, location.near, radius)
        return [service for service, _ in rows], {service.id: km for service, km in rows}

    def finish(services, distances, understood, fallback):
        if user is not None:
            category_id = understood.category.id if understood.category else None
            record_search(db, user, text, category_id)
        return SmartSearchOut(
            understood=understood, fallback=fallback,
            results=[ServiceOut.with_distance(s, distances[s.id]) if s.id in distances
                     else ServiceOut.model_validate(s) for s in services],
        )

    def fallback():
        services, distances = load(search_query(text))
        # with_distance orders by distance; fallback must retain keyword/name order.
        services.sort(key=lambda s: (s.name, s.id))
        return finish(services, distances, Understood(), True)

    try:
        parsed = parser.parse(text)
    except Exception:
        logger.warning("Smart-search parser failed; using keyword search", exc_info=True)
        return fallback()
    if not parsed.category and not parsed.keywords:
        return fallback()
    category = db.scalar(select(Category).where(Category.slug == parsed.category)) if parsed.category else None
    query = select(Service).join(Service.category).options(joinedload(Service.category))
    if category is not None:
        query = query.where(Service.category_id == category.id)
    elif parsed.keywords:
        query = query.where(or_(*(search_query(word).whereclause for word in parsed.keywords)))
    else:
        return fallback()
    services, distances = load(query.order_by(Service.name, Service.id))
    if not services:
        return fallback()
    user_type = parsed.user_type or (user.user_type if user else None)
    if sort == "best":
        try:
            services = ranking.rank(services, parsed.keywords, user_type, distances)
        except Exception:
            logger.warning("Smart-search ranking failed; using keyword search", exc_info=True)
            return fallback()
    elif sort == "name":
        services.sort(key=lambda s: (s.name, s.id))
    # sort=nearest keeps with_distance's order (location is validated by the router).
    return finish(services, distances, Understood(
        category=category, keywords=list(parsed.keywords), user_type=user_type,
    ), False)
