"""US-06 on real PostgreSQL + PostGIS: the migration and the distance queries.

The unit tests use SQLite, which has no PostGIS, so these run only when
TEST_DATABASE_URL points at a PostgreSQL server (CI sets it; locally see README):

    docker compose exec -e TEST_DATABASE_URL=postgresql+psycopg://thunderlink:thunderlink@db:5432/thunderlink_test backend pytest tests/test_postgis.py

The test database is created if needed and rebuilt from the migrations, so the real
app database is never touched.
"""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.db import get_db
from app.geo import GeoPoint, haversine_km
from app.main import app
from app.models import Category, Favourite, SearchHistory, Service, User

TEST_URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not TEST_URL, reason="TEST_DATABASE_URL not set (needs PostgreSQL + PostGIS)")

BACKEND = Path(__file__).resolve().parents[1]
HOME = GeoPoint(48.3809, -89.2477)  # Thunder Bay City Hall


def _alembic(url: str, monkeypatch) -> Config:
    # alembic/env.py reads the URL from app settings, so point those at the test database.
    monkeypatch.setattr(settings, "database_url", url)
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND / "alembic"))
    return config


@pytest.fixture(scope="module")
def pg_engine():
    url = make_url(TEST_URL)
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database})
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()

    mp = pytest.MonkeyPatch()
    config = _alembic(TEST_URL, mp)
    command.downgrade(config, "base")
    command.upgrade(config, "head")
    mp.undo()

    engine = create_engine(TEST_URL)
    yield engine
    engine.dispose()


@pytest.fixture
def pg(pg_engine):
    session = sessionmaker(bind=pg_engine)()
    yield session
    session.rollback()
    session.execute(text("TRUNCATE services, categories, users RESTART IDENTITY CASCADE"))
    session.commit()
    session.close()


@pytest.fixture
def pg_client(pg):
    app.dependency_overrides[get_db] = lambda: pg
    yield TestClient(app)
    app.dependency_overrides.clear()


def add(pg, name, lat, lng, category="Food"):
    slug = category.lower()
    cat = pg.query(Category).filter_by(slug=slug).first() or Category(name=category, slug=slug)
    service = Service(name=name, category=cat, address=f"{name} St", latitude=lat, longitude=lng)
    pg.add(service)
    pg.commit()
    return service


# --- migration 0002 ---

def test_location_column_is_generated_from_coordinates(pg):
    service = add(pg, "City Hall", HOME.lat, HOME.lng)
    lng, lat = pg.execute(
        text("SELECT ST_X(location::geometry), ST_Y(location::geometry) FROM services WHERE id = :i"),
        {"i": service.id},
    ).one()
    assert (lat, lng) == pytest.approx((HOME.lat, HOME.lng))


def test_location_follows_when_coordinates_change(pg):
    service = add(pg, "Moving", HOME.lat, HOME.lng)
    service.latitude = 48.4809
    pg.commit()
    lat = pg.scalar(text("SELECT ST_Y(location::geometry) FROM services WHERE id = :i"), {"i": service.id})
    assert lat == pytest.approx(48.4809)


def test_location_has_a_gist_index(pg):
    indexdef = pg.scalar(text("SELECT indexdef FROM pg_indexes WHERE indexname = 'ix_services_location'"))
    assert indexdef and "gist" in indexdef.lower()


def test_migration_downgrades_and_upgrades_cleanly(pg_engine, monkeypatch):
    config = _alembic(TEST_URL, monkeypatch)
    command.downgrade(config, "0001")
    with pg_engine.connect() as conn:
        assert conn.scalar(text(
            "SELECT count(*) FROM information_schema.columns "
            "WHERE table_name = 'services' AND column_name = 'location'"
        )) == 0
    command.upgrade(config, "head")


# --- distance queries through the API ---

def test_distances_match_haversine_and_are_nearest_first(pg, pg_client):
    add(pg, "Far", 48.4809, -89.2477)
    add(pg, "Here", 48.3809, -89.2477)
    add(pg, "Downtown", 48.4280, -89.2160)
    data = pg_client.get("/api/services", params={"lat": HOME.lat, "lng": HOME.lng}).json()
    assert [s["name"] for s in data] == ["Here", "Downtown", "Far"]
    for s in data:
        expected = haversine_km(HOME, GeoPoint(s["latitude"], s["longitude"]))
        # PostGIS measures on the spheroid; allow 0.5% (+ rounding) difference from the sphere.
        assert s["distance_km"] == pytest.approx(expected, rel=0.005, abs=0.01)


def test_radius_uses_postgis(pg, pg_client):
    add(pg, "Far", 48.4809, -89.2477)
    add(pg, "Near", 48.3909, -89.2477)
    data = pg_client.get("/api/services", params={"lat": HOME.lat, "lng": HOME.lng, "max_km": 5}).json()
    assert [s["name"] for s in data] == ["Near"]


def test_search_and_category_with_location(pg, pg_client):
    add(pg, "Far Food Bank", 48.4809, -89.2477)
    add(pg, "Near Food Bank", 48.3819, -89.2477)
    add(pg, "Shelter Here", 48.3809, -89.2477, category="Shelter")
    params = {"lat": HOME.lat, "lng": HOME.lng}
    search = pg_client.get("/api/search", params={"q": "food bank", **params}).json()
    assert [s["name"] for s in search] == ["Near Food Bank", "Far Food Bank"]
    food = pg_client.get("/api/services", params={"category": "food", **params}).json()
    assert [s["name"] for s in food] == ["Near Food Bank", "Far Food Bank"]


def test_details_with_location_on_postgis(pg, pg_client):
    far = add(pg, "Far", 48.4809, -89.2477)
    data = pg_client.get(f"/api/services/{far.id}", params={"lat": HOME.lat, "lng": HOME.lng}).json()
    assert data["distance_km"] == pytest.approx(11.12, rel=0.005)
    missing = pg_client.get("/api/services/999", params={"lat": HOME.lat, "lng": HOME.lng})
    assert missing.status_code == 404


# --- migration 0003: accounts, favourites, preferences, search history ---

def make_user(pg, email="user@example.com", **fields):
    user = User(email=email, password_hash="$2b$04$" + "x" * 53, **fields)
    pg.add(user)
    pg.commit()
    return user


def test_accounts_tables_exist(pg):
    tables = set(pg.scalars(text(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'"
    )))
    assert {"users", "favourites", "user_categories", "search_history"} <= tables


def test_removing_a_listing_cascades_to_favourites(pg):
    service = add(pg, "Food Bank", HOME.lat, HOME.lng)
    user = make_user(pg)
    pg.add(Favourite(user_id=user.id, service_id=service.id))
    pg.commit()
    pg.execute(text("DELETE FROM services WHERE id = :i"), {"i": service.id})
    pg.commit()
    assert pg.scalar(text("SELECT count(*) FROM favourites")) == 0


def test_removing_a_user_cascades_to_their_data(pg):
    service = add(pg, "Food Bank", HOME.lat, HOME.lng)
    user = make_user(pg)
    user.categories = [service.category]
    pg.add_all([Favourite(user_id=user.id, service_id=service.id),
                SearchHistory(user_id=user.id, query="food")])
    pg.commit()
    pg.execute(text("DELETE FROM users WHERE id = :i"), {"i": user.id})
    pg.commit()
    for table in ("favourites", "user_categories", "search_history"):
        assert pg.scalar(text(f"SELECT count(*) FROM {table}")) == 0, table


def test_removing_a_category_keeps_search_history(pg):
    service = add(pg, "Food Bank", HOME.lat, HOME.lng)
    user = make_user(pg)
    pg.add(SearchHistory(user_id=user.id, query="food", category_id=service.category_id))
    pg.commit()
    pg.execute(text("DELETE FROM services"))
    pg.execute(text("DELETE FROM categories"))
    pg.commit()
    assert pg.scalar(text("SELECT category_id FROM search_history")) is None


def test_database_rejects_bad_role_and_distance(pg):
    from sqlalchemy.exc import IntegrityError

    for fields in ({"role": "superuser"}, {"max_distance_km": 0}, {"max_distance_km": 500}):
        with pytest.raises(IntegrityError):
            make_user(pg, email=f"bad{len(fields)}{list(fields.values())[0]}@example.com", **fields)
        pg.rollback()


def test_emails_are_unique_in_the_database(pg):
    from sqlalchemy.exc import IntegrityError

    make_user(pg, email="same@example.com")
    with pytest.raises(IntegrityError):
        make_user(pg, email="same@example.com")
    pg.rollback()


def test_migration_0003_downgrades_and_upgrades_cleanly(pg_engine, monkeypatch):
    config = _alembic(TEST_URL, monkeypatch)
    command.downgrade(config, "0002")
    with pg_engine.connect() as conn:
        assert conn.scalar(text("SELECT to_regclass('public.users')")) is None
    command.upgrade(config, "head")


def test_admin_edit_and_delete_on_postgres(pg, pg_client):
    from datetime import datetime, timezone
    from app.auth import create_token
    service = add(pg, 'Old listing', HOME.lat, HOME.lng)
    service.last_updated = datetime(2020, 1, 1, tzinfo=timezone.utc)
    admin = make_user(pg, email='admin@example.com', role='admin')
    pg.add(Favourite(user_id=admin.id, service_id=service.id)); pg.commit()
    headers = {'Authorization': f'Bearer {create_token(admin)}'}
    assert pg_client.get('/api/admin/services', headers=headers).json()[0]['is_stale'] is True
    response = pg_client.put(f'/api/admin/services/{service.id}', headers=headers, json={
        'name': 'Updated listing', 'category_slug': 'food', 'address': 'Demo address',
        'latitude': HOME.lat + .01, 'longitude': HOME.lng, 'hours': 'Monday 9–5',
    })
    assert response.status_code == 200 and response.json()['hours'] == 'Monday 9–5'
    assert pg_client.get('/api/admin/services', headers=headers).json()[0]['is_stale'] is False
    assert pg.scalar(text('SELECT ST_Y(location::geometry) FROM services WHERE id=:id'), {'id':service.id}) == pytest.approx(HOME.lat+.01)
    assert pg_client.delete(f'/api/admin/services/{service.id}', headers=headers).status_code == 204
    assert pg.scalar(text('SELECT count(*) FROM favourites')) == 0


def test_smart_search_with_postgis_location(pg, pg_client):
    add(pg, 'Far Food', 48.4809, HOME.lng)
    near = add(pg, 'Near Food', HOME.lat, HOME.lng)
    response = pg_client.get('/api/search/smart', params={
        'q': 'I need a meal', 'lat': HOME.lat, 'lng': HOME.lng, 'max_km': 2, 'sort': 'nearest',
    })
    assert response.status_code == 200
    data = response.json()
    assert data['fallback'] is False
    assert data['understood']['category']['slug'] == 'food'
    assert [s['id'] for s in data['results']] == [near.id]
    assert data['results'][0]['distance_km'] == 0
