"""US-09: register and log in (NFR-03 security).

Acceptance criteria:
  1. A visitor can register with an email and a password of at least 8 characters,
     and is logged in straight away.
  2. Passwords are stored only as bcrypt hashes, never as text, and never returned.
  3. Logging in with the right password works; a wrong password or unknown email gets the
     same error, so the API doesn't reveal which emails have accounts.
  4. Protected endpoints need a valid token: missing, forged, expired or logged-out tokens get 401.
  5. Logging out ends the session; a deactivated account can't log in or use old tokens.
  6. Only admins pass require_admin (403 for everyone else).
"""

from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi import APIRouter, Depends

from app.auth import ALGORITHM, create_token, hash_password, require_admin, verify_password
from app.config import settings
from app.main import app
from app.models import User
from tests.conftest import PASSWORD


def register(client, email="new@example.com", password=PASSWORD):
    return client.post("/api/auth/register", json={"email": email, "password": password})


def login(client, email="user@example.com", password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


# --- criterion 1: register ---

def test_register_creates_account_and_logs_in(client):
    response = register(client)
    assert response.status_code == 201
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "new@example.com"
    assert data["user"]["role"] == "user"
    me = client.get("/api/me", headers={"Authorization": f"Bearer {data['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == "new@example.com"


def test_register_lowercases_and_trims_email(client):
    assert register(client, email="  Mixed@Example.COM ").json()["user"]["email"] == "mixed@example.com"


def test_register_twice_with_same_email_is_409(client):
    register(client, email="dup@example.com")
    response = register(client, email="DUP@example.com")
    assert response.status_code == 409


@pytest.mark.parametrize("password", ["", "short", "1234567"])
def test_password_shorter_than_8_is_rejected(client, password):
    response = register(client, password=password)
    assert response.status_code == 422
    assert "at least 8" in response.json()["detail"]


def test_password_of_exactly_8_is_accepted(client):
    assert register(client, password="12345678").status_code == 201


def test_password_over_72_bytes_is_rejected(client):
    assert register(client, password="a" * 73).status_code == 422


@pytest.mark.parametrize("email", ["", "no-at-sign", "a@b", "two@@example.com", "spa ce@example.com"])
def test_invalid_email_is_rejected(client, email):
    assert register(client, email=email).status_code == 422


# --- criterion 2: hashing ---

def test_password_is_stored_as_bcrypt_hash(client, db_session):
    register(client, email="hash@example.com", password="my-secret-pw")
    user = db_session.query(User).filter_by(email="hash@example.com").one()
    assert user.password_hash != "my-secret-pw"
    assert user.password_hash.startswith("$2b$")
    assert verify_password("my-secret-pw", user.password_hash)


def test_same_password_gets_different_hashes():
    assert hash_password("same-password") != hash_password("same-password")


def test_responses_never_include_the_hash(client, make_user, auth_headers):
    user = make_user()
    for response in (login(client), client.get("/api/me", headers=auth_headers(user))):
        assert "password" not in response.text
        assert "$2b$" not in response.text


def test_malformed_hash_does_not_crash():
    assert verify_password("anything", "not-a-bcrypt-hash") is False


# --- criterion 3: log in ---

def test_login_with_right_password(client, make_user):
    make_user(email="user@example.com")
    response = login(client, email="USER@example.com")
    assert response.status_code == 200
    assert response.json()["access_token"]


def test_wrong_password_and_unknown_email_get_the_same_401(client, make_user):
    make_user()
    wrong = login(client, password="wrong-password")
    unknown = login(client, email="nobody@example.com")
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json() == {"detail": "Incorrect email or password"}


# --- criterion 4: tokens ---

def test_no_token_is_401(client):
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


@pytest.mark.parametrize("header", ["Bearer not-a-token", "Bearer ", "Basic abc"])
def test_garbage_token_is_401(client, header):
    assert client.get("/api/me", headers={"Authorization": header}).status_code == 401


def test_token_signed_with_another_key_is_401(client, make_user):
    user = make_user()
    forged = jwt.encode({"sub": str(user.id), "ver": 0, "exp": datetime.now(timezone.utc) + timedelta(hours=1)},
                        "someone-elses-secret", algorithm=ALGORITHM)
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_token_for_admin_role_cannot_be_forged_by_editing_it(client, make_user):
    user = make_user()
    header, payload, signature = create_token(user).split(".")
    tampered = f"{header}.{payload}x.{signature}"
    assert client.get("/api/me", headers={"Authorization": f"Bearer {tampered}"}).status_code == 401


def test_expired_token_is_401(client, make_user):
    user = make_user()
    old = create_token(user, now=datetime.now(timezone.utc) - timedelta(hours=settings.token_ttl_hours + 1))
    response = client.get("/api/me", headers={"Authorization": f"Bearer {old}"})
    assert response.status_code == 401
    assert "expired" in response.json()["detail"].lower()


def test_token_lasts_24_hours(make_user):
    user = make_user()
    payload = jwt.decode(create_token(user), settings.jwt_secret, algorithms=[ALGORITHM])
    assert payload["exp"] - payload["iat"] == 24 * 3600


def test_token_for_deleted_user_is_401(client, make_user, auth_headers, db_session):
    user = make_user()
    headers = auth_headers(user)
    db_session.delete(user)
    db_session.commit()
    assert client.get("/api/me", headers=headers).status_code == 401


# --- criterion 5: logout and deactivation ---

def test_logout_ends_the_session(client, make_user, auth_headers):
    user = make_user()
    headers = auth_headers(user)
    assert client.post("/api/auth/logout", headers=headers).status_code == 204
    assert client.get("/api/me", headers=headers).status_code == 401


def test_logging_in_again_after_logout_works(client, make_user):
    make_user()
    token = login(client).json()["access_token"]
    client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
    new_token = login(client).json()["access_token"]
    assert client.get("/api/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200


def test_logout_needs_a_token(client):
    assert client.post("/api/auth/logout").status_code == 401


def test_deactivated_user_cannot_log_in(client, make_user):
    make_user(is_active=False)
    response = login(client)
    assert response.status_code == 403
    assert response.json() == {"detail": "Account is deactivated"}


def test_deactivation_stops_existing_tokens_at_once(client, make_user, auth_headers, db_session):
    user = make_user()
    headers = auth_headers(user)
    user.is_active = False
    db_session.commit()
    assert client.get("/api/me", headers=headers).status_code == 403


# --- criterion 6: admin role ---

@pytest.fixture
def admin_only_route():
    router = APIRouter()

    @router.get("/api/_test/admin-only")
    def admin_only(admin: User = Depends(require_admin)):
        return {"admin": admin.email}

    app.include_router(router)
    yield "/api/_test/admin-only"
    app.router.routes[:] = [r for r in app.router.routes if getattr(r, "path", "") != "/api/_test/admin-only"]


def test_require_admin_lets_admins_through(client, make_user, auth_headers, admin_only_route):
    admin = make_user(email="admin@example.com", role="admin")
    response = client.get(admin_only_route, headers=auth_headers(admin))
    assert response.status_code == 200
    assert response.json() == {"admin": "admin@example.com"}


def test_require_admin_blocks_normal_users_with_403(client, make_user, auth_headers, admin_only_route):
    user = make_user()
    assert client.get(admin_only_route, headers=auth_headers(user)).status_code == 403


def test_require_admin_blocks_visitors_with_401(client, admin_only_route):
    assert client.get(admin_only_route).status_code == 401
