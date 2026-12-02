"""US-06 address lookup, US-14 category suggestion and US-13 recommendations (Dhara)."""

import csv
import urllib.error
from pathlib import Path

import pytest

from app.crud.users import record_search
from app.models import Category, Favourite
from app.nlp import classifier
from app.routers import geocode as geo

CSV = Path(__file__).resolve().parents[1] / "seed" / "data" / "services.csv"
HOME = {"lat": 48.3809, "lng": -89.2477}


# ---------------------------------------------------------------- US-06 /api/geocode

@pytest.fixture(autouse=True)
def fresh_geocode_cache(monkeypatch):
    geo._cache.clear()
    monkeypatch.setattr(geo, "MIN_SECONDS_BETWEEN_CALLS", 0)
    yield
    geo._cache.clear()


def fake_nominatim(monkeypatch, results=None, error=None):
    calls = []

    def _fetch(text):
        calls.append(text)
        if error:
            raise error
        return results or []

    monkeypatch.setattr(geo, "_fetch", _fetch)
    return calls


def test_geocode_finds_an_address(client, monkeypatch):
    fake_nominatim(monkeypatch, [{"lat": "48.4280", "lon": "-89.2160", "display_name": "500 Donald St E"}])
    response = client.get("/api/geocode", params={"q": "500 Donald St E"})
    assert response.status_code == 200
    assert response.json() == {"lat": 48.428, "lng": -89.216, "display_name": "500 Donald St E"}


def test_geocode_caches_the_same_address(client, monkeypatch):
    calls = fake_nominatim(monkeypatch, [{"lat": "48.4", "lon": "-89.2", "display_name": "x"}])
    client.get("/api/geocode", params={"q": "City Hall"})
    client.get("/api/geocode", params={"q": "  city   HALL "})
    assert calls == ["City Hall"]


def test_geocode_not_found_is_404(client, monkeypatch):
    fake_nominatim(monkeypatch, [])
    response = client.get("/api/geocode", params={"q": "nowhere street"})
    assert response.status_code == 404
    assert response.json() == {"detail": "Address not found"}


def test_geocode_network_failure_is_503(client, monkeypatch):
    fake_nominatim(monkeypatch, error=urllib.error.URLError("offline"))
    response = client.get("/api/geocode", params={"q": "City Hall"})
    assert response.status_code == 503


@pytest.mark.parametrize("q", ["", "   "])
def test_geocode_blank_is_422(client, monkeypatch, q):
    calls = fake_nominatim(monkeypatch, [])
    assert client.get("/api/geocode", params={"q": q}).status_code == 422
    assert calls == []


def test_geocode_waits_between_calls(monkeypatch):
    monkeypatch.setattr(geo, "MIN_SECONDS_BETWEEN_CALLS", 1.0)
    monkeypatch.setattr(geo, "_fetch", lambda text: [])
    slept = []
    monkeypatch.setattr(geo.time, "sleep", slept.append)
    monkeypatch.setattr(geo, "_last_call", geo.time.monotonic())
    geo.lookup("first address")
    assert slept and 0 < slept[0] <= 1.0


def test_geocode_asks_nominatim_politely():
    assert "ThunderLink" in geo.USER_AGENT
    assert geo.THUNDER_BAY_VIEWBOX


# ---------------------------------------------------------------- US-14 classifier

def real_listings():
    with CSV.open(encoding="utf-8") as f:
        return [(r["name"], r["description"], r["category"]) for r in csv.DictReader(f)]


def test_leave_one_out_accuracy_is_at_least_75_percent():
    accuracy = classifier.leave_one_out_accuracy(real_listings())
    print(f"US-14 leave-one-out accuracy: {accuracy:.0%}")
    assert accuracy >= 0.75


def test_accuracy_without_word_lists_is_still_above_target():
    assert classifier.leave_one_out_accuracy(real_listings(), use_word_lists=False) >= 0.75


@pytest.mark.parametrize("name, description, expected", [
    ("Westside Community Food Bank", "Emergency food hampers", "Food"),
    ("Northern Youth Shelter", "Overnight emergency beds", "Shelter"),
    ("Downtown Legal Clinic", "Free legal advice for tenants", "Legal"),
    ("Job Search Centre", "Resume help and employment training", "Employment"),
])
def test_obvious_listings_get_the_right_category(name, description, expected):
    model = classifier.train(real_listings())
    assert classifier.suggest(model, name, description).category == expected


def test_unknown_words_give_no_suggestion():
    model = classifier.train(real_listings())
    result = classifier.suggest(model, "Zzxq Qwerty", "blorp")
    assert result.category is None and result.confidence == 0


def test_probabilities_add_up_to_one():
    model = classifier.train(real_listings())
    ranked = model.probabilities(classifier.tokenize("food bank meals"))
    assert sum(p for _, p in ranked) == pytest.approx(1.0)


@pytest.fixture
def admin_headers(make_user, auth_headers):
    return auth_headers(make_user(email="admin@example.com", role="admin"))


def test_suggest_endpoint(client, make_service, admin_headers):
    make_service(name="Regional Food Bank", category="Food", description="Food hampers and groceries")
    make_service(name="Night Shelter", category="Shelter", description="Emergency beds")
    response = client.post("/api/admin/suggest-category", headers=admin_headers,
                           json={"name": "Eastside Food Pantry", "description": "Free groceries"})
    assert response.status_code == 200
    data = response.json()
    assert data["category"]["slug"] == "food"
    assert 0.5 <= data["confidence"] <= 1
    assert [a["category"]["slug"] for a in data["alternatives"]] == ["shelter"]


def test_suggest_with_low_confidence_returns_no_category(client, make_service, admin_headers):
    make_service(name="Regional Food Bank", category="Food")
    data = client.post("/api/admin/suggest-category", headers=admin_headers, json={"name": "Qwzx"}).json()
    assert data["category"] is None


def test_suggest_is_admin_only(client, make_user, auth_headers):
    body = {"name": "Food Bank"}
    assert client.post("/api/admin/suggest-category", json=body).status_code == 401
    user = make_user(email="normal@example.com")
    assert client.post("/api/admin/suggest-category", headers=auth_headers(user), json=body).status_code == 403


def test_admins_choice_overrides_the_suggestion(client, make_service, admin_headers):
    """The suggestion only pre-fills the form: saving uses the category the admin picked."""
    make_service(name="Regional Food Bank", category="Food", description="Food hampers")
    make_service(name="Night Shelter", category="Shelter")
    suggested = client.post("/api/admin/suggest-category", headers=admin_headers,
                            json={"name": "Hungry Hearts Meals"}).json()["category"]["slug"]
    assert suggested == "food"
    saved = client.post("/api/admin/services", headers=admin_headers, json={
        "name": "Hungry Hearts Meals", "category_slug": "shelter", "address": "1 Main St",
        "latitude": 48.38, "longitude": -89.24,
    })
    assert saved.status_code == 201
    assert saved.json()["category"]["slug"] == "shelter"


# ---------------------------------------------------------------- US-13 recommendations

@pytest.fixture
def town(make_service):
    return {
        "student_food": make_service(name="Campus Food Pantry", category="Food",
                                     eligibility="Students", latitude=48.42, longitude=-89.26),
        "food": make_service(name="Regional Food Bank", category="Food", latitude=48.40, longitude=-89.25),
        "seniors_food": make_service(name="Seniors Lunch Club", category="Food",
                                     eligibility="Seniors only", latitude=48.39, longitude=-89.24),
        "shelter": make_service(name="Night Shelter", category="Shelter", latitude=48.38, longitude=-89.24),
        "clinic": make_service(name="Walk-in Clinic", category="Health", latitude=48.50, longitude=-89.30),
    }


def get_recs(client, headers, **params):
    response = client.get("/api/me/recommendations", headers=headers, params=params)
    assert response.status_code == 200
    return response.json()


def test_student_who_chose_food_gets_food_for_students_first(client, make_user, auth_headers, town, db_session):
    user = make_user(email="student@example.com", user_type="student")
    user.categories = [town["food"].category]
    db_session.commit()
    recs = get_recs(client, auth_headers(user))
    assert recs[0]["service"]["name"] == "Campus Food Pantry"
    assert recs[0]["reason"] == "Because you chose Food"
    names = [r["service"]["name"] for r in recs]
    assert names.index("Regional Food Bank") < names.index("Seniors Lunch Club") or "Seniors Lunch Club" not in names


def test_recent_searches_shape_recommendations(client, make_user, auth_headers, town, db_session):
    user = make_user(email="searcher@example.com")
    for _ in range(2):
        record_search(db_session, user, "somewhere to sleep tonight", category_id=town["shelter"].category_id)
    recs = get_recs(client, auth_headers(user))
    assert recs[0]["service"]["name"] == "Night Shelter"
    assert "searched" in recs[0]["reason"]


def test_new_user_gets_popular_services(client, make_user, auth_headers, town, db_session):
    fans = [make_user(email=f"fan{i}@example.com") for i in range(3)]
    for fan in fans:
        db_session.add(Favourite(user_id=fan.id, service_id=town["clinic"].id))
    db_session.add(Favourite(user_id=fans[0].id, service_id=town["shelter"].id))
    db_session.commit()
    newbie = make_user(email="new@example.com")
    recs = get_recs(client, auth_headers(newbie))
    assert [r["service"]["name"] for r in recs[:2]] == ["Walk-in Clinic", "Night Shelter"]
    assert recs[0]["reason"] == "Popular with other users"


def test_saved_services_are_never_recommended(client, make_user, auth_headers, town, db_session):
    user = make_user(email="saver@example.com")
    user.categories = [town["food"].category]
    db_session.add(Favourite(user_id=user.id, service_id=town["student_food"].id))
    db_session.commit()
    names = [r["service"]["name"] for r in get_recs(client, auth_headers(user))]
    assert "Campus Food Pantry" not in names


def test_max_distance_hides_far_services_when_location_given(client, make_user, auth_headers, town, db_session):
    user = make_user(email="near@example.com", max_distance_km=3)
    user.categories = [town["clinic"].category, town["food"].category]
    db_session.commit()
    recs = get_recs(client, auth_headers(user), **HOME)
    names = [r["service"]["name"] for r in recs]
    assert "Walk-in Clinic" not in names  # about 14 km away
    assert all(r["service"]["distance_km"] is not None for r in recs)


def test_limit_and_login_required(client, make_user, auth_headers, town):
    user = make_user(email="limit@example.com")
    assert len(get_recs(client, auth_headers(user), limit=2)) == 2
    assert client.get("/api/me/recommendations").status_code == 401


def test_recommendations_on_empty_database(client, make_user, auth_headers):
    assert get_recs(client, auth_headers(make_user(email="empty@example.com"))) == []


def test_search_words_match_whole_words_only(client, make_user, auth_headers, make_service, db_session):
    make_service(name="Embedded Systems Lab", category="Employment", description="Hardware training")
    make_service(name="Warm Bed Program", category="Shelter", description="A bed for the night")
    user = make_user(email="words@example.com")
    record_search(db_session, user, "bed", category_id=None)
    recs = get_recs(client, auth_headers(user))
    assert [r["service"]["name"] for r in recs] == ["Warm Bed Program"]
    assert recs[0]["reason"] == "Matches your recent searches"


def test_nobody_saved_anything_is_not_called_popular(client, make_user, auth_headers, town):
    recs = get_recs(client, auth_headers(make_user(email="first@example.com")))
    assert recs  # new users still see services
    assert all(r["reason"] == "A place to start" for r in recs)
