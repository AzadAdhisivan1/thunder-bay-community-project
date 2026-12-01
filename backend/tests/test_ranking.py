"""US-08: ranked results (app/nlp/ranking.py).

Acceptance criteria:
  1. On an equal match, the closer service wins.
  2. For a senior, a seniors service ranks above a youth-only one.
  3. The same input gives the same order every time.
  4. A name match ranks above a description-only match.

rank() is a pure function, so these tests use plain dicts and need no database.
"""

import random

from app.nlp.ranking import rank, score, user_type_score


def service(id, name, category="Food", description=None, eligibility=None):
    return {
        "id": id,
        "name": name,
        "category": {"name": category},
        "description": description,
        "eligibility": eligibility,
    }


def names(services):
    return [s["name"] for s in services]


# --- acceptance criteria ---


def test_closer_service_wins_on_an_equal_match():
    far = service(1, "Food Bank North")
    near = service(2, "Food Bank South")
    ranked = rank([far, near], ["food"], distances={1: 8.0, 2: 1.5})
    assert names(ranked) == ["Food Bank South", "Food Bank North"]


def test_seniors_service_ranks_above_youth_only_service_for_a_senior():
    youth = service(1, "Drop-in Lunch A", eligibility="Youth only, ages 12-24")
    seniors = service(2, "Drop-in Lunch B", eligibility="Seniors and Elders")
    ranked = rank([youth, seniors], ["lunch"], user_type="senior")
    assert names(ranked) == ["Drop-in Lunch B", "Drop-in Lunch A"]


def test_same_input_gives_the_same_order_every_time():
    services = [
        service(i, f"Service {i % 4}", description="food" if i % 2 else "help", eligibility=e)
        for i, e in enumerate(["Students", "Seniors", None, "Open to everyone", "Youth"] * 4)
    ]
    first = rank(services, ["food", "service"], user_type="student", distances={1: 2.0, 2: 2.0})
    for seed in range(5):
        shuffled = services[:]
        random.Random(seed).shuffle(shuffled)
        again = rank(shuffled, ["food", "service"], user_type="student", distances={1: 2.0, 2: 2.0})
        assert [s["id"] for s in again] == [s["id"] for s in first]


def test_name_match_ranks_above_description_only_match():
    by_description = service(1, "Community Hub", description="Weekly food hampers")
    by_name = service(2, "Zenith Food Pantry", description="Groceries for families")
    ranked = rank([by_description, by_name], ["food"])
    assert names(ranked) == ["Zenith Food Pantry", "Community Hub"]


# --- how the score is built ---


def test_category_match_sits_between_name_and_description():
    by_name = service(1, "Food Cupboard", category="Community")
    by_category = service(2, "Kitchen", category="Food")
    by_description = service(3, "Hub", category="Community", description="free food")
    ranked = rank([by_description, by_category, by_name], ["food"])
    assert names(ranked) == ["Food Cupboard", "Kitchen", "Hub"]


def test_each_keyword_counts_once_using_the_best_field():
    both = service(1, "Food Bank", description="food bank food bank")
    assert score(both, ["food", "bank"]) == 6.0  # two name matches, description ignored


def test_keywords_ignore_case_and_blanks():
    s = service(1, "Shelter House")
    assert score(s, ["SHELTER", "", "  "]) == score(s, ["shelter"])


def test_ties_are_broken_by_name():
    ranked = rank([service(2, "beta"), service(1, "Alpha"), service(3, "Charlie")], [])
    assert names(ranked) == ["Alpha", "beta", "Charlie"]


def test_a_better_match_beats_a_small_distance_difference():
    near_weak = service(1, "Hub", description="food")
    far_strong = service(2, "Food Bank")
    ranked = rank([near_weak, far_strong], ["food"], distances={1: 0.5, 2: 5.0})
    assert names(ranked) == ["Food Bank", "Hub"]


def test_services_without_a_distance_are_not_penalised():
    ranked = rank([service(1, "B"), service(2, "A")], [], distances={1: 3.0})
    assert names(ranked) == ["A", "B"]


# --- user type ---


def test_eligibility_that_fits_each_user_type_scores_higher():
    cases = {
        "student": "Full- or part-time Confederation College students",
        "senior": "Adults 55 and older",
        "youth": "Newcomer youth; mentorship for youth 12-25",
        "newcomer": "Immigrants and refugees",
        "family": "Individuals and families with young children",
    }
    for user_type, eligibility in cases.items():
        assert user_type_score(service(1, "X", eligibility=eligibility), user_type) > 0, user_type


def test_open_to_everyone_is_neutral():
    s = service(1, "X", eligibility="Open to everyone. Children must be with an adult.")
    assert user_type_score(s, "senior") == 0


def test_no_user_type_or_general_changes_nothing():
    s = service(1, "X", eligibility="Youth only")
    assert user_type_score(s, None) == 0
    assert user_type_score(s, "general") == 0


def test_a_student_only_service_ranks_lower_for_a_senior():
    students = service(1, "A Pantry", eligibility="All Lakehead University students")
    anyone = service(2, "B Pantry", eligibility=None)
    ranked = rank([students, anyone], ["pantry"], user_type="senior")
    assert names(ranked) == ["B Pantry", "A Pantry"]


# --- works with real Service rows too ---


def test_ranks_service_objects_from_the_database(make_service):
    seniors = make_service(name="Lunch Club", category="Food", eligibility="Seniors")
    youth = make_service(name="Lunch Crew", category="Food", eligibility="Youth only")
    ranked = rank([youth, seniors], ["lunch"], user_type="senior", distances={youth.id: 1.0})
    assert [s.id for s in ranked] == [seniors.id, youth.id]


def test_empty_list_gives_empty_list():
    assert rank([], ["food"]) == []
