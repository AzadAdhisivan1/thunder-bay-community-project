"""Category suggestion for new listings (US-14). Owner: Dhara.

Multinomial Naive Bayes in plain Python, trained on the name and description of the
listings already in the database. A short word list per category is added as one extra
training document each, so categories with few listings still have their key words.
The suggestion only pre-fills the admin form; the admin's choice is what gets saved.
"""

import math
import re
from collections import Counter
from dataclasses import dataclass

STOP_WORDS = frozenset("""
a an and are as at be by for from has have in is it its of on or our the their this to
we with you your who what when where which will can all also more other than that these
those into over per such via not no thunder bay ontario centre center services service
support supports program programs provides provide offering offers people inc
""".split())

# Words that clearly point to a category, by category name (as in the CSV).
CATEGORY_WORDS = {
    "Food": "food bank meal meals hamper hampers groceries pantry soup kitchen breakfast lunch dinner hungry nutrition",
    "Shelter": "shelter housing homeless bed beds overnight emergency stay sleep transitional hostel",
    "Health": "health clinic doctor nurse medical hospital care dental pharmacy primary immunization",
    "Mental Health": "mental counselling counseling crisis addiction wellness therapy psychiatric distress suicide",
    "Employment": "employment job jobs resume career training work workplace hiring skills apprenticeship",
    "Legal": "legal law lawyer court rights tenant clinic aid advice tribunal",
    "Library": "library books borrow reading literacy computers wifi branch",
    "Community": "community neighbourhood volunteer recreation social planning events seniors youth",
    "Newcomers": "newcomer newcomers immigrant immigrants refugee refugees settlement language esl citizenship",
    "Recycling": "recycling recycle waste landfill garbage compost depot hazardous disposal",
}

MIN_CONFIDENCE = 0.5  # below this, no suggestion is made


def tokenize(text: str | None) -> list[str]:
    words = re.findall(r"[a-z]+", (text or "").lower())
    return [w for w in words if len(w) > 2 and w not in STOP_WORDS]


@dataclass(frozen=True)
class Suggestion:
    category: str | None
    confidence: float
    ranked: list[tuple[str, float]]  # every category with its probability, best first


class NaiveBayes:
    def __init__(self, alpha: float = 1.0):
        self.alpha = alpha
        self.doc_counts: Counter[str] = Counter()
        self.word_counts: dict[str, Counter[str]] = {}
        self.vocabulary: set[str] = set()

    def add(self, category: str, words: list[str]) -> None:
        self.doc_counts[category] += 1
        self.word_counts.setdefault(category, Counter()).update(words)
        self.vocabulary.update(words)

    def probabilities(self, words: list[str]) -> list[tuple[str, float]]:
        total_docs = sum(self.doc_counts.values())
        vocab = len(self.vocabulary) or 1
        log_scores = {}
        for category, docs in self.doc_counts.items():
            counts = self.word_counts[category]
            denominator = sum(counts.values()) + self.alpha * vocab
            score = math.log(docs / total_docs)
            for word in words:
                if word in self.vocabulary:  # unseen words carry no information
                    score += math.log((counts[word] + self.alpha) / denominator)
            log_scores[category] = score
        top = max(log_scores.values())
        exp = {c: math.exp(s - top) for c, s in log_scores.items()}
        norm = sum(exp.values())
        return sorted(((c, v / norm) for c, v in exp.items()), key=lambda item: (-item[1], item[0]))


def train(listings: list[tuple[str, str | None, str]], use_word_lists: bool = True) -> NaiveBayes:
    """listings: (name, description, category name) for every known listing."""
    model = NaiveBayes()
    for name, description, category in listings:
        model.add(category, tokenize(name) + tokenize(name) + tokenize(description))  # name counts double
    if use_word_lists:
        for category in model.doc_counts.copy():
            if category in CATEGORY_WORDS:
                model.add(category, CATEGORY_WORDS[category].split())
    return model


def suggest(model: NaiveBayes, name: str, description: str | None = None) -> Suggestion:
    words = tokenize(name) + tokenize(name) + tokenize(description)
    if not model.doc_counts or not any(w in model.vocabulary for w in words):
        return Suggestion(None, 0.0, [])
    ranked = model.probabilities(words)
    best, confidence = ranked[0]
    return Suggestion(best if confidence >= MIN_CONFIDENCE else None, round(confidence, 3), ranked)


def leave_one_out_accuracy(listings: list[tuple[str, str | None, str]], use_word_lists: bool = True) -> float:
    """Train on all listings but one, predict that one; repeat for each listing."""
    correct = 0
    for i, (name, description, category) in enumerate(listings):
        model = train(listings[:i] + listings[i + 1:], use_word_lists)
        ranked = model.probabilities(tokenize(name) + tokenize(name) + tokenize(description))
        correct += ranked[0][0] == category
    return correct / len(listings)
