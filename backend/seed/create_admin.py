"""Create an admin account, or make an existing account an admin (US-09, US-10, US-15).

    docker compose exec backend python -m seed.create_admin admin@example.com

It asks for the password twice. For scripts, set ADMIN_PASSWORD instead of typing it.
If the account already exists it is promoted to admin and reactivated; its password is only
changed when a new one is given.
"""

import getpass
import os
import sys

from sqlalchemy.orm import Session

from app.auth import hash_password, is_valid_email, normalize_email, password_problem
from app.crud import users
from app.db import SessionLocal


def create_admin(db: Session, email: str, password: str | None) -> tuple[str, bool]:
    """Returns (email, created). Raises ValueError with a readable message."""
    email = normalize_email(email)
    if not is_valid_email(email):
        raise ValueError("Enter a valid email address")
    if password is not None and (problem := password_problem(password)):
        raise ValueError(problem)

    user = users.get_by_email(db, email)
    if user is None:
        if password is None:
            raise ValueError("A password is needed for a new account")
        users.create_user(db, email, password, role="admin")
        return email, True

    user.role = "admin"
    user.is_active = True
    if password is not None:
        user.password_hash = hash_password(password)
        user.token_version += 1  # old sessions end when the password changes
    db.commit()
    return email, False


def _read_password(email_exists: bool) -> str | None:
    if os.environ.get("ADMIN_PASSWORD"):
        return os.environ["ADMIN_PASSWORD"]
    if not sys.stdin.isatty():
        return None
    prompt = "New password (leave empty to keep the current one): " if email_exists else "Password: "
    first = getpass.getpass(prompt)
    if not first and email_exists:
        return None
    if getpass.getpass("Repeat password: ") != first:
        raise ValueError("Passwords don't match")
    return first


def main(argv: list[str] | None = None) -> int:
    args = sys.argv[1:] if argv is None else argv
    if len(args) != 1:
        print("Usage: python -m seed.create_admin <email>", file=sys.stderr)
        return 2
    with SessionLocal() as db:
        try:
            exists = users.get_by_email(db, args[0]) is not None
            email, created = create_admin(db, args[0], _read_password(exists))
        except ValueError as error:
            print(f"Error: {error}", file=sys.stderr)
            return 1
    # Only plain values are used after the session closes.
    print(f"{'Created' if created else 'Updated'} admin account {email}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
