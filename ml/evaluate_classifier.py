"""Held-out evaluation of the US-14 category classifier. Owner: Dhara.

Leave-one-out on the real listings in backend/seed/data/services.csv: train on every
listing but one, predict that one, repeat for all of them. Prints overall accuracy,
accuracy per category, the listings it gets wrong, and the same score without the
per-category word lists. P1 target: at least 75% correct.

Run from the repository root:  python ml/evaluate_classifier.py
"""

import csv
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.nlp import classifier  # noqa: E402

CSV_PATH = ROOT / "backend" / "seed" / "data" / "services.csv"
TARGET = 0.75


def load_listings(path: Path = CSV_PATH) -> list[tuple[str, str, str]]:
    with path.open(encoding="utf-8") as f:
        return [(r["name"], r["description"], r["category"]) for r in csv.DictReader(f)]


def evaluate(listings, use_word_lists: bool = True):
    """(predicted category, true category, listing name) for each held-out listing."""
    results = []
    for i, (name, description, category) in enumerate(listings):
        model = classifier.train(listings[:i] + listings[i + 1:], use_word_lists)
        words = classifier.tokenize(name) * 2 + classifier.tokenize(description)
        predicted = model.probabilities(words)[0][0]
        results.append((predicted, category, name))
    return results


def main() -> int:
    listings = load_listings()
    results = evaluate(listings)
    correct = sum(p == t for p, t, _ in results)
    accuracy = correct / len(results)

    print(f"Listings: {len(listings)} in {len({t for _, t, _ in results})} categories")
    print(f"Leave-one-out accuracy: {correct}/{len(results)} = {accuracy:.0%} (target {TARGET:.0%})")

    totals = Counter(t for _, t, _ in results)
    hits = Counter(t for p, t, _ in results if p == t)
    print("\nPer category:")
    for category in sorted(totals):
        print(f"  {category:<14} {hits[category]}/{totals[category]}")

    wrong = [(n, t, p) for p, t, n in results if p != t]
    if wrong:
        print("\nWrong guesses (listing: actual -> guessed):")
        for name, actual, guessed in wrong:
            print(f"  {name}: {actual} -> {guessed}")

    plain = evaluate(listings, use_word_lists=False)
    plain_accuracy = sum(p == t for p, t, _ in plain) / len(plain)
    print(f"\nWithout the category word lists: {plain_accuracy:.0%}")

    return 0 if accuracy >= TARGET else 1


if __name__ == "__main__":
    sys.exit(main())
