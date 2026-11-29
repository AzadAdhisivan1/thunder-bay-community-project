"""US-11 save favourites, US-12 set preferences, and search history (input for US-13).

US-11 acceptance criteria:
  1. A logged-in user can save a service and see it in their favourites; saving twice keeps one.
  2. They can remove it again.
  3. Favourites are private: each user sees only their own; visitors get 401.
  4. A removed listing disappears from favourites (no broken entries).
US-12 acceptance criteria:
  1. A user can set who they are (e.g. student), a maximum distance and favourite categories.
  2. Preferences are kept: they are still there after logging out and in again.
  3. Invalid values are rejected with 422.
"""

import pytest

from app.crud.users import HISTORY_LIMIT, recent_searches, record_search
from app.models import Favourite, SearchHistory
from tests.conftest import PASSWORD


@pytest.fixture
def user(make_user):
    return make_user()


@pytest.fixture
def headers(user, auth_headers):
    return auth_headers(user)


# --- US-11 favourites ---

def test_favourites_start_empty(client, headers):
    response = client.get("/api/me/favourites", headers=headers)
    assert response.status_code == 200
    assert response.json() == []


def test_save_and_list_favourite(client, headers, make_service):
    service = make_service(name="Food Bank")
    assert client.put(f"/api/me/favourites/{service.id}", headers=headers).status_code == 204
    data = client.get("/api/me/favourites", headers=headers).json()
    assert [s["name"] for s in data] == ["Food Bank"]
    assert data[0]["category"]["slug"] == "food"  # same service shape as /api/services


def test_saving_twice_keeps_one(client, headers, make_service, db_session):
    service = make_service()
    client.put(f"/api/me/favourites/{service.id}", headers=headers)
    client.put(f"/api/me/favourites/{service.id}", headers=headers)
    assert db_session.query(Favourite).count() == 1


def test_newest_favourite_first(client, headers, make_service, db_session):
    first = make_service(name="First")
    second = make_service(name="Second")
    client.put(f"/api/me/favourites/{first.id}", headers=headers)
    client.put(f"/api/me/favourites/{second.id}", headers=headers)
    # Both were saved within the same second; make the first one clearly older.
    older = db_session.query(Favourite).filter_by(service_id=first.id).one()
    older.created_at = older.created_at.replace(year=2000)
    db_session.commit()
    assert [s["name"] for s in client.get("/api/me/favourites", headers=headers).json()] == ["Second", "First"]


def test_remove_favourite(client, headers, make_service):
    service = make_service()
    client.put(f"/api/me/favourites/{service.id}", headers=headers)
    assert client.delete(f"/api/me/favourites/{service.id}", headers=headers).status_code == 204
    assert client.get("/api/me/favourites", headers=headers).json() == []


def test_removing_something_not_saved_is_fine(client, headers, make_service):
    service = make_service()
    assert client.delete(f"/api/me/favourites/{service.id}", headers=headers).status_code == 204


def test_saving_a_missing_service_is_404(client, headers):
    response = client.put("/api/me/favourites/999", headers=headers)
    assert response.status_code == 404
    assert response.json() == {"detail": "Service not found"}


def test_favourites_are_private(client, make_user, auth_headers, make_service):
    alice, bob = make_user(email="alice@example.com"), make_user(email="bob@example.com")
    service = make_service()
    client.put(f"/api/me/favourites/{service.id}", headers=auth_headers(alice))
    assert client.get("/api/me/favourites", headers=auth_headers(bob)).json() == []


@pytest.mark.parametrize("method, url", [
    ("get", "/api/me/favourites"), ("put", "/api/me/favourites/1"), ("delete", "/api/me/favourites/1"),
    ("get", "/api/me/preferences"), ("put", "/api/me/preferences"), ("get", "/api/me"),
])
def test_visitors_get_401(client, method, url):
    assert getattr(client, method)(url).status_code == 401


def test_removed_listing_disappears_from_favourites(client, headers, make_service, db_session):
    service = make_service()
    client.put(f"/api/me/favourites/{service.id}", headers=headers)
    db_session.delete(service)
    db_session.commit()
    assert client.get("/api/me/favourites", headers=headers).json() == []
    assert db_session.query(Favourite).count() == 0  # cascade, no orphan row


def test_deleting_a_user_deletes_their_favourites(make_user, make_service, db_session, client, auth_headers):
    user = make_user(email="gone@example.com")
    service = make_service()
    client.put(f"/api/me/favourites/{service.id}", headers=auth_headers(user))
    db_session.delete(user)
    db_session.commit()
    assert db_session.query(Favourite).count() == 0


# --- US-12 preferences ---

def test_preferences_start_empty(client, headers):
    assert client.get("/api/me/preferences", headers=headers).json() == {
        "user_type": None, "max_distance_km": None, "categories": [],
    }


def test_set_preferences(client, headers, make_service):
    make_service(category="Food")
    make_service(name="Clinic", category="Health")
    response = client.put("/api/me/preferences", headers=headers, json={
        "user_type": "student", "max_distance_km": 5, "category_slugs": ["health", "food"],
    })
    assert response.status_code == 200
    data = response.json()
    assert data["user_type"] == "student"
    assert data["max_distance_km"] == 5
    assert [c["slug"] for c in data["categories"]] == ["food", "health"]  # by name


def test_preferences_survive_logout_and_login(client, user, make_service):
    make_service(category="Food")
    token = client.post("/api/auth/login", json={"email": user.email, "password": PASSWORD}).json()["access_token"]
    client.put("/api/me/preferences", headers={"Authorization": f"Bearer {token}"},
               json={"user_type": "senior", "max_distance_km": 3, "category_slugs": ["food"]})
    client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    token = client.post("/api/auth/login", json={"email": user.email, "password": PASSWORD}).json()["access_token"]
    data = client.get("/api/me/preferences", headers={"Authorization": f"Bearer {token}"}).json()
    assert data["user_type"] == "senior"
    assert data["max_distance_km"] == 3
    assert [c["slug"] for c in data["categories"]] == ["food"]


def test_put_replaces_and_can_clear_preferences(client, headers, make_service):
    make_service(category="Food")
    client.put("/api/me/preferences", headers=headers,
               json={"user_type": "youth", "max_distance_km": 2, "category_slugs": ["food"]})
    data = client.put("/api/me/preferences", headers=headers, json={}).json()
    assert data == {"user_type": None, "max_distance_km": None, "categories": []}


def test_duplicate_category_slugs_are_kept_once(client, headers, make_service):
    make_service(category="Food")
    data = client.put("/api/me/preferences", headers=headers, json={"category_slugs": ["food", "food"]}).json()
    assert [c["slug"] for c in data["categories"]] == ["food"]


@pytest.mark.parametrize("body", [
    {"user_type": "astronaut"},
    {"max_distance_km": 0},
    {"max_distance_km": 101},
    {"max_distance_km": -5},
    {"category_slugs": ["not-a-category"]},
])
def test_invalid_preferences_are_rejected(client, headers, body):
    assert client.put("/api/me/preferences", headers=headers, json=body).status_code == 422


def test_preferences_are_private(client, make_user, auth_headers):
    alice, bob = make_user(email="alice@example.com"), make_user(email="bob@example.com")
    client.put("/api/me/preferences", headers=auth_headers(alice), json={"user_type": "student"})
    assert client.get("/api/me/preferences", headers=auth_headers(bob)).json()["user_type"] is None


# --- search history (used by US-13) ---

def test_record_and_read_searches(db_session, user, make_service):
    food = make_service(category="Food").category
    record_search(db_session, user, "  food bank  ", category_id=food.id)
    record_search(db_session, user, "shelter tonight")
    searches = recent_searches(db_session, user)
    assert {s.query for s in searches} == {"food bank", "shelter tonight"}
    assert any(s.category_id == food.id for s in searches)


def test_blank_searches_are_not_recorded(db_session, user):
    record_search(db_session, user, "   ")
    assert recent_searches(db_session, user) == []


def test_history_keeps_only_the_newest(db_session, user):
    for i in range(HISTORY_LIMIT + 5):
        record_search(db_session, user, f"query {i}")
    searches = recent_searches(db_session, user, limit=1000)
    assert len(searches) == HISTORY_LIMIT
    assert "query 0" not in {s.query for s in searches}
    assert f"query {HISTORY_LIMIT + 4}" in {s.query for s in searches}


def test_history_is_per_user(db_session, make_user):
    alice, bob = make_user(email="alice@example.com"), make_user(email="bob@example.com")
    for i in range(HISTORY_LIMIT + 1):
        record_search(db_session, alice, f"a{i}")
    record_search(db_session, bob, "bob's search")
    assert [s.query for s in recent_searches(db_session, bob)] == ["bob's search"]


def test_history_is_deleted_with_the_user(db_session, user):
    record_search(db_session, user, "food")
    db_session.delete(user)
    db_session.commit()
    assert db_session.query(SearchHistory).count() == 0
