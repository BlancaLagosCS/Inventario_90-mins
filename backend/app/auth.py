import hashlib
import hmac
import os
import secrets
import threading
import time
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .database import get_db
from .models import LoginSession, User
from .schemas import Credentials, SessionOut

COOKIE = "session"
SESSION_SECONDS = 12 * 60 * 60
MAX_FAILURES = 5
BLOCK_SECONDS = 60
# Set COOKIE_SECURE=1 when serving the site over HTTPS.
COOKIE_SECURE = os.getenv("COOKIE_SECURE") == "1"

DB = Annotated[Session, Depends(get_db)]
Token = Annotated[str | None, Cookie(alias=COOKIE)]
router = APIRouter(prefix="/api")


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=5)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${_scrypt(password, salt).hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, expected = (bytes.fromhex(part) for part in stored.split("$"))
    return hmac.compare_digest(_scrypt(password, salt), expected)


# Checked for unknown usernames, so response time does not reveal which ones exist.
DUMMY_HASH = hash_password(secrets.token_hex(16))


class LoginLimiter:
    """Blocks logins briefly after repeated failures. Kept in memory."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.reset()

    def reset(self) -> None:
        self.failures = 0
        self.blocked_until = 0.0

    def start_attempt(self) -> None:
        # Counted before checking the password, so parallel guesses cannot slip through.
        with self.lock:
            now = time.time()
            if now < self.blocked_until:
                raise HTTPException(429, "Demasiados intentos. Espera un minuto y vuelve a probar.")
            self.failures += 1
            if self.failures >= MAX_FAILURES:
                self.failures = 0
                self.blocked_until = now + BLOCK_SECONDS


limiter = LoginLimiter()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(db: DB, token: Token = None) -> User | None:
    session = db.get(LoginSession, token_hash(token)) if token else None
    return session.user if session and session.expires_at > time.time() else None


def require_user(user: Annotated[User | None, Depends(current_user)]) -> User:
    if user is None:
        raise HTTPException(401, "Inicia sesión para continuar.")
    return user


@router.get("/session")
def get_session(user: Annotated[User | None, Depends(current_user)]) -> SessionOut:
    return SessionOut(username=user.username if user else None)


@router.post("/login")
def login(data: Credentials, response: Response, db: DB) -> SessionOut:
    limiter.start_attempt()
    user = db.scalar(select(User).where(User.username == data.username))
    valid = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if user is None or not valid:
        raise HTTPException(401, "Usuario o clave incorrectos.")
    limiter.reset()

    now = int(time.time())
    token = secrets.token_urlsafe(32)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now))
    db.add(
        LoginSession(
            token_hash=token_hash(token), user_id=user.id, expires_at=now + SESSION_SECONDS
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE, token, max_age=SESSION_SECONDS, httponly=True, samesite="strict",
        secure=COOKIE_SECURE,
    )
    return SessionOut(username=user.username)


@router.post("/logout", status_code=204)
def logout(response: Response, db: DB, token: Token = None) -> None:
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE, httponly=True, samesite="strict", secure=COOKIE_SECURE)


def set_admin(db: Session, username: str, password: str) -> None:
    """Create the user, or change their password and close their sessions."""
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        db.add(User(username=username, password_hash=hash_password(password)))
    else:
        user.password_hash = hash_password(password)
        db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()
