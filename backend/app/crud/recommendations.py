"""Personalized recommendations (US-13). Owner: Dhara.

Each service gets points from the user's chosen categories, their recent searches, how
well its eligibility fits their user type, and how many users saved it. Services with a
positive score come back best first, each with the strongest reason as a short sentence.
New users (or users nothing matches yet) get the most-saved services.
"""

from collections import Counter
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.crud.distance import with_distance
from app.crud.services import services_query
from app.crud.users import recent_searches
from app.geo import GeoPoint
from app.models import Favourite, Service, User
from app.nlp import classifier, ranking

PREFERRED_CATEGORY = 3.0
SEARCHED_CATEGORY = 2.0  # per recent search in that category
SEARCHED_WORD = 0.5  # per recent search word found in the name or description
POPULARITY = 0.5  # per user who saved it
CAP = 3.0  # no single signal counts for more than this
PER_KM = 0.05


@dataclass
class Recommendation:
    service: Service
    reason: str
    score: float
    distance_km: float | None = None


def _popularity(db: Session) -> Counter:
    rows = db.execute(select(Favourite.service_id, func.count()).group_by(Favourite.service_id)).all()
    return Counter(dict(rows))


def recommend(db: Session, user: User, near: GeoPoint | None = None, limit: int = 6) -> list[Recommendation]:
    saved = set(db.scalars(select(Favourite.service_id).where(Favourite.user_id == user.id)))
    if near is not None:
        # The user's saved maximum distance hides services further away (US-12).
        rows = with_distance(db, services_query(), near, user.max_distance_km)
    else:
        rows = [(s, None) for s in db.scalars(services_query()).unique().all()]
    rows = [(s, km) for s, km in rows if s.id not in saved]  # never what they already saved

    preferred = {c.id for c in user.categories}
    searches = recent_searches(db, user)
    searched_categories = Counter(s.category_id for s in searches if s.category_id)
    searched_words = Counter(w for s in searches for w in classifier.tokenize(s.query))
    popularity = _popularity(db)

    personal = []
    for service, km in rows:
        signals: list[tuple[float, str]] = []
        if service.category_id in preferred:
            signals.append((PREFERRED_CATEGORY, f"Because you chose {service.category.name}"))
        if searched_categories[service.category_id]:
            signals.append((min(CAP, SEARCHED_CATEGORY * searched_categories[service.category_id]),
                            f"Because you searched for {service.category.name} services"))
        # Whole words only, so a search for "bed" doesn't match "embedded".
        words = set(classifier.tokenize(f"{service.name} {service.description or ''}"))
        hits = sum(count for word, count in searched_words.items() if word in words)
        if hits:
            signals.append((min(CAP, SEARCHED_WORD * hits), "Matches your recent searches"))
        fit = ranking.user_type_score(service, user.user_type)
        if fit:
            signals.append((fit, f"Suits {user.user_type}s"))
        if popularity[service.id]:
            signals.append((min(CAP, POPULARITY * popularity[service.id]), "Popular with other users"))

        total = sum(points for points, _ in signals) - (PER_KM * km if km is not None else 0.0)
        best = max((s for s in signals if s[0] > 0), default=None, key=lambda s: s[0])
        if best is not None and total > 0:
            personal.append(Recommendation(service, best[1], round(total, 6), km))

    if not personal:
        # Nothing personal yet: the most-saved services. Only say "popular" when someone saved it.
        personal = [
            Recommendation(
                s,
                "Popular with other users" if popularity[s.id] else "A place to start",
                float(popularity[s.id]),
                km,
            )
            for s, km in rows
        ]
    personal.sort(key=lambda r: (-r.score, r.service.name, r.service.id))
    return personal[:limit]
