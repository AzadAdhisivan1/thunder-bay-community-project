"""Ranking of search results (US-08). Owner: Kamakshi.

`rank()` is a pure function: it only looks at the services it is given, never the
database, so it is easy to test and the same input always gives the same order.
`/api/search/smart` (US-07) calls it for sort=best.

Score for each service:
  - every keyword: +3 if it is in the name, else +2 if in the category name,
    else +1 if in the description (so a name match beats a description-only match)
  - user type: +2 when the eligibility fits it (e.g. "Seniors" for a senior),
    -2 when the eligibility is for a different group (e.g. "youth only" for a senior)
  - distance: -0.1 per km, so on an equal match the closer service wins
Ties are broken by name, then id.
"""

import re
from collections.abc import Iterable, Mapping
from typing import Any

NAME_MATCH = 3.0
CATEGORY_MATCH = 2.0
DESCRIPTION_MATCH = 1.0
FITS_USER_TYPE = 2.0
EXCLUDES_USER_TYPE = -2.0
PER_KM = 0.1

# Words in an eligibility text that mean "this is for that group". Matched at the start of
# a word, so "senior" also matches "seniors" and "student" matches "students".
USER_TYPE_WORDS: dict[str, tuple[str, ...]] = {
    "student": ("student", "college", "university"),
    "senior": ("senior", "elder", "55 and older", "60 and older", "65 and older", "older adult"),
    "youth": ("youth", "teen", "young people", "young adult"),
    "newcomer": ("newcomer", "immigrant", "refugee"),
    "family": ("famil", "parent", "children"),
}

# Groups that are usually exclusive: a service only for them doesn't suit other people.
# Families are left out on purpose; a service that mentions families rarely excludes others.
EXCLUSIVE_GROUPS = ("student", "senior", "youth", "newcomer")

# Eligibility that is open to everyone never counts against anyone.
OPEN_TO_ALL = ("everyone", "anyone", "all ages", "open to all")


def _field(service: Any, name: str) -> Any:
    """Read a field from an ORM object or a plain dict."""
    if isinstance(service, Mapping):
        return service.get(name)
    return getattr(service, name, None)


def _text(value: Any) -> str:
    return value.casefold() if isinstance(value, str) else ""


def _category_name(service: Any) -> str:
    category = _field(service, "category")
    if isinstance(category, Mapping):
        return _text(category.get("name"))
    return _text(getattr(category, "name", None))


def _mentions(text: str, words: Iterable[str]) -> bool:
    return any(re.search(r"\b" + re.escape(word), text) for word in words)


def keyword_score(service: Any, keywords: Iterable[str]) -> float:
    name = _text(_field(service, "name"))
    category = _category_name(service)
    description = _text(_field(service, "description"))
    score = 0.0
    for keyword in keywords:
        word = _text(keyword).strip()
        if not word:
            continue
        if word in name:
            score += NAME_MATCH
        elif word in category:
            score += CATEGORY_MATCH
        elif word in description:
            score += DESCRIPTION_MATCH
    return score


def user_type_score(service: Any, user_type: str | None) -> float:
    words = USER_TYPE_WORDS.get(user_type or "")
    if not words:  # no user type, or "general"
        return 0.0
    eligibility = _text(_field(service, "eligibility"))
    if not eligibility:
        return 0.0
    if _mentions(eligibility, words):
        return FITS_USER_TYPE
    if _mentions(eligibility, OPEN_TO_ALL):
        return 0.0
    for group in EXCLUSIVE_GROUPS:
        if group != user_type and _mentions(eligibility, USER_TYPE_WORDS[group]):
            return EXCLUDES_USER_TYPE
    return 0.0


def score(
    service: Any,
    keywords: Iterable[str],
    user_type: str | None = None,
    distance_km: float | None = None,
) -> float:
    total = keyword_score(service, keywords) + user_type_score(service, user_type)
    if distance_km is not None:
        total -= PER_KM * distance_km
    # Rounded so that tiny floating-point differences can't change the order.
    return round(total, 6)


def rank(
    services: Iterable[Any],
    keywords: Iterable[str],
    user_type: str | None = None,
    distances: Mapping[int, float] | None = None,
) -> list:
    """Return `services` best match first.

    services:  Service objects (or dicts with the same fields)
    keywords:  words to look for, e.g. ["food", "bank"]
    user_type: general, student, senior, youth, newcomer, family, or None
    distances: optional {service_id: distance_km} from the user's location
    """
    keywords = list(keywords)
    distances = distances or {}

    def sort_key(service: Any):
        service_id = _field(service, "id")
        return (
            -score(service, keywords, user_type, distances.get(service_id)),
            _text(_field(service, "name")),
            service_id if service_id is not None else 0,
        )

    return sorted(services, key=sort_key)
