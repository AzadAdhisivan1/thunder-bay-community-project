"""The create_admin command (US-09; needed to use US-10 and US-15).

The last test runs main() itself with a real session, because a bug in the command only
shows up after its database session closes.
"""

import pytest
from sqlalchemy.orm import sessionmaker

from app.auth import verify_password
from app.models import User
from seed import create_admin as command
from tests.conftest import PASSWORD


def test_creates_a_new_admin(db_session):
    email, created = command.create_admin(db_session, " Admin@Example.com ", PASSWORD)
    assert (email, created) == ("admin@example.com", True)
    user = db_session.query(User).filter_by(email="admin@example.com").one()
    assert user.role == "admin" and user.is_active
    assert verify_password(PASSWORD, user.password_hash)


def test_promotes_and_reactivates_an_existing_user_without_changing_the_password(db_session, make_user):
    user = make_user(email="someone@example.com", is_active=False)
    old_hash = user.password_hash
    assert command.create_admin(db_session, "someone@example.com", None) == ("someone@example.com", False)
    db_session.refresh(user)
    assert user.role == "admin" and user.is_active
    assert user.password_hash == old_hash


def test_new_password_for_existing_user_ends_old_sessions(db_session, make_user):
    user = make_user(email="someone@example.com")
    command.create_admin(db_session, "someone@example.com", "brand-new-password")
    db_session.refresh(user)
    assert verify_password("brand-new-password", user.password_hash)
    assert user.token_version == 1


@pytest.mark.parametrize("email, password, message", [
    ("not-an-email", PASSWORD, "valid email"),
    ("new@example.com", "short", "at least 8"),
    ("new@example.com", None, "password is needed"),
])
def test_bad_input_is_explained(db_session, email, password, message):
    with pytest.raises(ValueError, match=message):
        command.create_admin(db_session, email, password)


def test_main_runs_end_to_end(db_session, monkeypatch, capsys):
    monkeypatch.setattr(command, "SessionLocal", sessionmaker(bind=db_session.get_bind()))
    monkeypatch.setenv("ADMIN_PASSWORD", PASSWORD)
    assert command.main(["boss@example.com"]) == 0
    assert "Created admin account boss@example.com" in capsys.readouterr().out
    assert command.main(["boss@example.com"]) == 0  # running it again just updates
    assert "Updated admin account boss@example.com" in capsys.readouterr().out
    assert db_session.query(User).filter_by(email="boss@example.com", role="admin").count() == 1


def test_main_reports_errors_and_usage(db_session, monkeypatch, capsys):
    monkeypatch.setattr(command, "SessionLocal", sessionmaker(bind=db_session.get_bind()))
    monkeypatch.setenv("ADMIN_PASSWORD", "short")
    assert command.main(["boss@example.com"]) == 1
    assert "at least 8" in capsys.readouterr().err
    assert command.main([]) == 2
