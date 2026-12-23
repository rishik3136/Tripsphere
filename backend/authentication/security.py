"""Password hashing (scrypt / optional bcrypt), JWT (HS256) auth, and input validation."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import re
import secrets
import time
import uuid
from typing import Any, Dict, Optional, Tuple

from backend.config import settings

# In-memory revoked token JTI store (cleared on restart; prevents reuse after logout)
_REVOKED_JTIS: Dict[str, float] = {}

EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
MOBILE_RE = re.compile(r"^\+?[0-9\-\s]{8,18}$")


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class ValidationError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def hash_password(plain_password: str) -> str:
    """Hash a password using strong memory-hard scrypt (or bcrypt if installed)."""
    if not plain_password or len(plain_password) < 8:
        raise ValidationError("Password must be at least 8 characters long.")
    salt = secrets.token_bytes(16)
    n, r, p = 16384, 8, 1
    derived = hashlib.scrypt(plain_password.encode("utf-8"), salt=salt, n=n, r=r, p=p, dklen=32)
    return f"scrypt${n}${r}${p}${base64.b64encode(salt).decode()}${base64.b64encode(derived).decode()}"


def verify_password(plain_password: str, stored_hash: str) -> bool:
    """Verify password in constant time against stored scrypt or bcrypt hash."""
    if not plain_password or not stored_hash:
        return False

    if stored_hash.startswith("scrypt$"):
        try:
            _, n_s, r_s, p_s, salt_b64, hash_b64 = stored_hash.split("$")
            salt = base64.b64decode(salt_b64)
            expected = base64.b64decode(hash_b64)
            actual = hashlib.scrypt(
                plain_password.encode("utf-8"),
                salt=salt,
                n=int(n_s),
                r=int(r_s),
                p=int(p_s),
                dklen=len(expected),
            )
            return hmac.compare_digest(actual, expected)
        except Exception:
            return False

    if stored_hash.startswith("$2"):
        try:
            import bcrypt  # type: ignore
            return bcrypt.checkpw(plain_password.encode("utf-8"), stored_hash.encode("utf-8"))
        except Exception:
            return False

    return False


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_access_token(
    user_id: int,
    email: str,
    role: str,
    remember_me: bool = False,
) -> Tuple[str, int]:
    """Create a signed RFC 7519 HS256 JWT access token."""
    now = int(time.time())
    ttl_minutes = settings.jwt_expire_minutes * (14 if remember_me else 1)
    exp = now + ttl_minutes * 60
    jti = uuid.uuid4().hex

    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "iat": now,
        "exp": exp,
        "jti": jti,
    }
    h_seg = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_seg = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_seg}.{p_seg}".encode("ascii")
    sig = hmac.new(settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256).digest()
    token = f"{h_seg}.{p_seg}.{_b64url_encode(sig)}"
    return token, exp


def decode_access_token(token: str) -> Dict[str, Any]:
    """Validate JWT signature, expiration, and revocation status."""
    if not token or token.count(".") != 2:
        raise AuthError("Invalid authentication token format.", 401)
    try:
        h_seg, p_seg, s_seg = token.split(".")
        header = json.loads(_b64url_decode(h_seg).decode("utf-8"))
        if header.get("alg") != "HS256":
            raise AuthError("Unsupported token algorithm.", 401)

        signing_input = f"{h_seg}.{p_seg}".encode("ascii")
        expected_sig = hmac.new(
            settings.jwt_secret_key.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(s_seg)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise AuthError("Invalid token signature.", 401)

        payload = json.loads(_b64url_decode(p_seg).decode("utf-8"))
    except AuthError:
        raise
    except Exception:
        raise AuthError("Malformed authentication token.", 401)

    now = int(time.time())
    if int(payload.get("exp", 0)) < now:
        raise AuthError("Authentication session has expired. Please sign in again.", 401)

    jti = payload.get("jti", "")
    if jti in _REVOKED_JTIS:
        raise AuthError("Session has been logged out. Please sign in again.", 401)

    return payload


def revoke_token(token: str) -> None:
    try:
        payload = decode_access_token(token)
        jti = payload.get("jti")
        exp = float(payload.get("exp", time.time() + 3600))
        if jti:
            _REVOKED_JTIS[jti] = exp
    except AuthError:
        return


def validate_email(email: str) -> str:
    cleaned = (email or "").strip().lower()
    if not cleaned or not EMAIL_RE.match(cleaned):
        raise ValidationError("Please enter a valid email address.")
    return cleaned


def validate_mobile(mobile: str) -> str:
    cleaned = (mobile or "").strip()
    if not cleaned or not MOBILE_RE.match(cleaned):
        raise ValidationError("Please enter a valid mobile number (8–18 digits).")
    return cleaned
