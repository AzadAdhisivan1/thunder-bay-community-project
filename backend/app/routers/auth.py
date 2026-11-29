"""Sign up, log in and log out (US-09). Owner: Azad."""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.auth import create_token, get_current_user, is_valid_email, normalize_email, password_problem, verify_password
from app.crud import users
from app.db import get_db
from app.models import User
from app.schemas import Credentials, TokenOut, UserOut

router = APIRouter(prefix="/auth", tags=["accounts"])

BAD_LOGIN = "Incorrect email or password"  # same message for unknown email and wrong password


def _token_response(user: User) -> TokenOut:
    return TokenOut(access_token=create_token(user), user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: Credentials, db: Session = Depends(get_db)):
    email = normalize_email(body.email)
    if not is_valid_email(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address")
    problem = password_problem(body.password)
    if problem:
        raise HTTPException(status_code=422, detail=problem)
    if users.get_by_email(db, email) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    return _token_response(users.create_user(db, email, body.password))


@router.post("/login", response_model=TokenOut)
def login(body: Credentials, db: Session = Depends(get_db)):
    user = users.get_by_email(db, body.email)
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail=BAD_LOGIN)
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is deactivated")
    return _token_response(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Ends every session of this user, on every device."""
    users.end_sessions(db, user)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
