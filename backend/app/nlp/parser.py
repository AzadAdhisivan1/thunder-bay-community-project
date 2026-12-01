"""US-07: deterministic, database-free interpretation of a short service request."""

import re
from dataclasses import dataclass

# Specific phrases precede broad terms (mental health before health).
CATEGORY_WORDS = {
    "mental-health": {"mental health", "counselling", "counseling", "anxiety", "depression"},
    "food": {"food", "hungry", "hunger", "meal", "meals", "groceries", "pantry"},
    "shelter": {"shelter", "shelters", "sleep", "bed", "beds", "tonight", "homeless"},
    "health": {"health", "doctor", "doctors", "clinic", "clinics", "medical"},
    "employment": {"employment", "job", "jobs", "resume", "work"},
    "legal": {"legal", "lawyer", "lawyers"},
    "library": {"library", "libraries", "books"},
    "recycling": {"recycling", "recycle", "waste"},
    "newcomers": {"settlement", "immigration"},
    "community": {"community", "recreation"},
}
USER_WORDS = {
    "student": {"student", "students"},
    "senior": {"senior", "seniors", "elderly"},
    "youth": {"youth", "teen", "teenager", "teens"},
    "newcomer": {"newcomer", "newcomers", "immigrant", "refugee"},
    "family": {"family", "families", "parent", "parents", "children"},
}
STOP_WORDS = set("i im i'm a an the and or need needs want looking look for find me my we us our "
                 "am is are be to of in on at with please help somewhere something near nearby "
                 "can could you do have get free services service".split())


@dataclass(frozen=True)
class ParsedQuery:
    category: str | None
    keywords: tuple[str, ...]
    user_type: str | None


def parse(text: str) -> ParsedQuery:
    words = re.findall(r"[a-z0-9]+(?:'[a-z]+)?", text.casefold().replace("’", "'"))
    normalized = " " + " ".join(words) + " "
    category = next((slug for slug, hints in CATEGORY_WORDS.items()
                     if any(f" {hint} " in normalized for hint in hints)), None)
    user_type = next((kind for kind, hints in USER_WORDS.items()
                      if hints.intersection(words)), None)
    keywords = tuple(dict.fromkeys(word for word in words if word not in STOP_WORDS))
    return ParsedQuery(category, keywords, user_type)
