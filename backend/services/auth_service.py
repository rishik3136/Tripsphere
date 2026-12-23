"""Authentication, registration, profile, password reset, email verification, and admin bootstrap."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from backend.authentication.security import (
    AuthError,
    ValidationError,
    create_access_token,
    hash_password,
    revoke_token,
    validate_email,
    validate_mobile,
    verify_password,
)
from backend.config import settings
from backend.database import db_transaction
from backend.integrations.providers import email_provider


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def _serialize_user(row: Any, profile_row: Any = None) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "mobile_number": row["mobile_number"],
        "role": row["role_name"],
        "is_active": bool(row["is_active"]),
        "is_email_verified": bool(row["is_email_verified"]),
        "created_at": row["created_at"],
        "last_login_at": row["last_login_at"],
    }
    if profile_row:
        data["profile"] = {
            "date_of_birth": profile_row["date_of_birth"] or "",
            "gender": profile_row["gender"] or "",
            "city": profile_row["city"] or "",
            "state": profile_row["state"] or "",
            "country": profile_row["country"] or "India",
            "preferred_mode": profile_row["preferred_mode"] or "bus",
            "emergency_contact": profile_row["emergency_contact"] or "",
        }
    return data


def get_admin_bootstrap_status(db_path: Optional[str] = None) -> Dict[str, Any]:
    """Check whether an Administrator account already exists or needs first-run setup."""
    with db_transaction(db_path) as conn:
        row = conn.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM users u
            JOIN roles r ON u.role_id = r.id
            WHERE r.name = 'admin'
            """
        ).fetchone()
        has_admin = int(row["cnt"]) > 0
        return {
            "admin_exists": has_admin,
            "bootstrap_open": not has_admin,
            "passcode_configured": bool(settings.admin_bootstrap_passcode),
        }


def register_user(
    full_name: str,
    email: str,
    mobile_number: str,
    password: str,
    confirm_password: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    clean_name = (full_name or "").strip()
    if len(clean_name) < 2 or len(clean_name) > 120:
        raise ValidationError("Full name must be between 2 and 120 characters.")
    clean_email = validate_email(email)
    clean_mobile = validate_mobile(mobile_number)
    if password != confirm_password:
        raise ValidationError("Password and confirm password do not match.")
    pwd_hash = hash_password(password)
    verify_token = secrets.token_urlsafe(24)

    with db_transaction(db_path, immediate=True) as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if existing:
            raise ValidationError("An account with this email already exists.", 409)

        role_row = conn.execute("SELECT id FROM roles WHERE name = 'customer'").fetchone()
        if not role_row:
            raise ValidationError("Customer role is not initialized.", 500)

        cur = conn.execute(
            """
            INSERT INTO users
            (role_id, full_name, email, mobile_number, password_hash, is_email_verified, email_verification_token)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (role_row["id"], clean_name, clean_email, clean_mobile, pwd_hash, verify_token),
        )
        user_id = cur.lastrowid

        conn.execute(
            "INSERT INTO user_profiles (user_id, country, preferred_mode) VALUES (?, 'India', 'bus')",
            (user_id,),
        )
        conn.execute(
            """
            INSERT INTO notifications (user_id, title, message, category)
            VALUES (?, ?, ?, 'account')
            """,
            (
                user_id,
                "Welcome to TripSphere",
                "Your traveler account is ready. Verify your email from your profile panel to unlock instant e-ticket alerts.",
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, 'customer', 'USER_REGISTERED', 'users', ?, ?, ?)
            """,
            (user_id, str(user_id), f"Registered customer account {clean_email}", ip_address),
        )

        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()

    email_provider.send_email(clean_email, "Verify your TripSphere account", "Verification link ready", db_path)
    token, exp = create_access_token(user_id, clean_email, "customer", remember_me=False)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "user": _serialize_user(row, prof),
        "email_verification_token_sandbox": verify_token,
    }


def bootstrap_admin_account(
    full_name: str,
    email: str,
    mobile_number: str,
    password: str,
    confirm_password: str,
    bootstrap_passcode: str = "",
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """One-time atomic Administrator claim route (locks permanently once claimed)."""
    clean_name = (full_name or "").strip()
    if len(clean_name) < 2:
        raise ValidationError("Administrator name is required.")
    clean_email = validate_email(email)
    clean_mobile = validate_mobile(mobile_number)
    if password != confirm_password:
        raise ValidationError("Password and confirm password do not match.")

    if settings.admin_bootstrap_passcode:
        if not secrets.compare_digest(bootstrap_passcode or "", settings.admin_bootstrap_passcode):
            raise AuthError("Invalid administrator bootstrap passcode.", 403)

    pwd_hash = hash_password(password)

    with db_transaction(db_path, immediate=True) as conn:
        admin_count = conn.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE r.name = 'admin'
            """
        ).fetchone()["cnt"]
        if admin_count > 0:
            raise AuthError("An Administrator account has already been claimed. Please sign in normally.", 403)

        existing = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if existing:
            raise ValidationError("An account with this email already exists.", 409)

        role_row = conn.execute("SELECT id FROM roles WHERE name = 'admin'").fetchone()
        cur = conn.execute(
            """
            INSERT INTO users
            (role_id, full_name, email, mobile_number, password_hash, is_email_verified)
            VALUES (?, ?, ?, ?, ?, 1)
            """,
            (role_row["id"], clean_name, clean_email, clean_mobile, pwd_hash),
        )
        user_id = cur.lastrowid
        conn.execute(
            "INSERT INTO user_profiles (user_id, country, preferred_mode) VALUES (?, 'India', 'flight')",
            (user_id,),
        )
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, 'admin', 'ADMIN_BOOTSTRAPPED', 'users', ?, ?, ?)
            """,
            (user_id, str(user_id), f"Initial administrator claimed by {clean_email}", ip_address),
        )
        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()

    token, exp = create_access_token(user_id, clean_email, "admin", remember_me=False)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "user": _serialize_user(row, prof),
    }


def login_user(
    email: str,
    password: str,
    remember_me: bool = False,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    clean_email = validate_email(email)
    if not password:
        raise ValidationError("Password is required.")

    with db_transaction(db_path) as conn:
        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.email = ?
            """,
            (clean_email,),
        ).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            raise AuthError("Invalid email or password.", 401)
        if not row["is_active"]:
            raise AuthError("This account has been deactivated by an administrator.", 403)

        now_iso = _utc_now_iso()
        conn.execute("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?", (now_iso, now_iso, row["id"]))
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, ?, 'USER_LOGIN', 'users', ?, ?, ?)
            """,
            (row["id"], row["role_name"], str(row["id"]), f"Signed in ({row['role_name']})", ip_address),
        )
        prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (row["id"],)).fetchone()

    token, exp = create_access_token(row["id"], row["email"], row["role_name"], remember_me=remember_me)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "user": _serialize_user(row, prof),
    }


def logout_user(token: str, user_id: int, role: str, ip_address: str = "127.0.0.1", db_path: Optional[str] = None) -> Dict[str, Any]:
    revoke_token(token)
    with db_transaction(db_path) as conn:
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, ?, 'USER_LOGOUT', 'users', ?, 'Session token revoked', ?)
            """,
            (user_id, role, str(user_id), ip_address),
        )
    return {"message": "Signed out cleanly and revoked active session token."}


def get_user_profile(user_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.id = ?
            """,
            (user_id,),
        ).fetchone()
        if not row:
            raise AuthError("User account not found.", 404)
        prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()
        return _serialize_user(row, prof)


def update_user_profile(user_id: int, payload: Dict[str, Any], db_path: Optional[str] = None) -> Dict[str, Any]:
    full_name = (payload.get("full_name") or "").strip()
    mobile = (payload.get("mobile_number") or "").strip()
    if full_name and len(full_name) < 2:
        raise ValidationError("Full name must be at least 2 characters.")
    if mobile:
        mobile = validate_mobile(mobile)

    preferred_mode = payload.get("preferred_mode", "bus")
    if preferred_mode not in ("bus", "train", "flight"):
        preferred_mode = "bus"

    with db_transaction(db_path) as conn:
        if full_name or mobile:
            conn.execute(
                """
                UPDATE users
                SET full_name = COALESCE(NULLIF(?, ''), full_name),
                    mobile_number = COALESCE(NULLIF(?, ''), mobile_number),
                    updated_at = ?
                WHERE id = ?
                """,
                (full_name, mobile, _utc_now_iso(), user_id),
            )
        conn.execute(
            """
            INSERT INTO user_profiles (user_id, date_of_birth, gender, city, state, country, preferred_mode, emergency_contact, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                date_of_birth = excluded.date_of_birth,
                gender = excluded.gender,
                city = excluded.city,
                state = excluded.state,
                country = excluded.country,
                preferred_mode = excluded.preferred_mode,
                emergency_contact = excluded.emergency_contact,
                updated_at = excluded.updated_at
            """,
            (
                user_id,
                str(payload.get("date_of_birth") or "")[:20],
                str(payload.get("gender") or "")[:20],
                str(payload.get("city") or "")[:80],
                str(payload.get("state") or "")[:80],
                str(payload.get("country") or "India")[:80],
                preferred_mode,
                str(payload.get("emergency_contact") or "")[:32],
                _utc_now_iso(),
            ),
        )
    return get_user_profile(user_id, db_path)


def verify_user_email(user_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        conn.execute(
            "UPDATE users SET is_email_verified = 1, email_verification_token = NULL, updated_at = ? WHERE id = ?",
            (_utc_now_iso(), user_id),
        )
        conn.execute(
            """
            INSERT INTO notifications (user_id, title, message, category)
            VALUES (?, 'Email verified', 'Your email address is verified for booking confirmations and refund receipts.', 'account')
            """,
            (user_id,),
        )
    return get_user_profile(user_id, db_path)


def request_password_reset(email: str, db_path: Optional[str] = None) -> Dict[str, Any]:
    clean_email = validate_email(email)
    reset_token = secrets.token_urlsafe(24)
    expires = (datetime.now(timezone.utc) + timedelta(minutes=30)).strftime("%Y-%m-%d %H:%M:%S")
    found = False
    with db_transaction(db_path) as conn:
        row = conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone()
        if row:
            found = True
            conn.execute(
                "UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?",
                (reset_token, expires, row["id"]),
            )
    if found:
        email_provider.send_email(clean_email, "TripSphere Password Reset", "Reset code generated", db_path)
    return {
        "message": "If an account exists for that email, a time-limited reset code has been generated.",
        # Exposed only when email provider runs in local DEMO sandbox so users can test the full flow
        "sandbox_reset_token": reset_token if (found and email_provider.mode == "DEMO") else None,
    }


def confirm_password_reset(email: str, reset_token: str, new_password: str, db_path: Optional[str] = None) -> Dict[str, Any]:
    clean_email = validate_email(email)
    if not reset_token:
        raise ValidationError("Reset token is required.")
    pwd_hash = hash_password(new_password)

    with db_transaction(db_path) as conn:
        row = conn.execute(
            "SELECT id, password_reset_token, password_reset_expires FROM users WHERE email = ?",
            (clean_email,),
        ).fetchone()
        if not row or not row["password_reset_token"]:
            raise ValidationError("Invalid or expired password reset token.")
        if not secrets.compare_digest(row["password_reset_token"], reset_token.strip()):
            raise ValidationError("Invalid password reset token.")
        if row["password_reset_expires"] and row["password_reset_expires"] < _utc_now_iso():
            raise ValidationError("Password reset token has expired. Please request a new one.")

        conn.execute(
            """
            UPDATE users
            SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL, updated_at = ?
            WHERE id = ?
            """,
            (pwd_hash, _utc_now_iso(), row["id"]),
        )
    return {"message": "Your password has been updated. You can now sign in with your new password."}


def google_oauth_login(
    email: str,
    full_name: str,
    portal: str = "customer",
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Authenticate or register a traveler via Google OAuth (or clearly labeled Demo OAuth mode).

    Security invariant: Never auto-grants Administrator privileges to arbitrary Google emails.
    Admin portal Google login succeeds ONLY if the email already belongs to an active Admin user.
    """
    clean_email = validate_email(email)
    clean_name = (full_name or clean_email.split("@")[0].replace(".", " ").title()).strip()[:120]
    provider_tag = "google" if settings.google_oauth_client_id else "google_demo"
    now_iso = _utc_now_iso()

    with db_transaction(db_path, immediate=True) as conn:
        row = conn.execute(
            """
            SELECT u.*, r.name AS role_name
            FROM users u JOIN roles r ON u.role_id = r.id
            WHERE u.email = ?
            """,
            (clean_email,),
        ).fetchone()

        if row:
            if not row["is_active"]:
                raise AuthError("This account has been deactivated by an administrator.", 403)
            if portal == "admin" and row["role_name"] != "admin":
                raise AuthError(
                    "This Google account is registered as a Customer and cannot access the Administrator Portal.",
                    403,
                )
            conn.execute(
                """
                UPDATE users
                SET oauth_provider = ?, is_email_verified = 1, last_login_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (provider_tag, now_iso, now_iso, row["id"]),
            )
            conn.execute(
                """
                INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
                VALUES (?, ?, 'GOOGLE_OAUTH_LOGIN', 'users', ?, ?, ?)
                """,
                (row["id"], row["role_name"], str(row["id"]), f"Signed in via {provider_tag}", ip_address),
            )
            prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (row["id"],)).fetchone()
            user_id = row["id"]
            role_name = row["role_name"]
            updated_row = conn.execute(
                """
                SELECT u.*, r.name AS role_name
                FROM users u JOIN roles r ON u.role_id = r.id
                WHERE u.id = ?
                """,
                (user_id,),
            ).fetchone()
        else:
            if portal == "admin":
                raise AuthError(
                    "No Administrator account matches that Google email. Claim the initial Admin account first.",
                    403,
                )
            role_row = conn.execute("SELECT id FROM roles WHERE name = 'customer'").fetchone()
            # Generate unreachable high-entropy scrypt placeholder hash for OAuth-only account
            oauth_pwd_hash = hash_password(secrets.token_urlsafe(32))
            cur = conn.execute(
                """
                INSERT INTO users
                (role_id, full_name, email, mobile_number, password_hash, is_email_verified, oauth_provider, last_login_at)
                VALUES (?, ?, ?, '+910000000000', ?, 1, ?, ?)
                """,
                (role_row["id"], clean_name, clean_email, oauth_pwd_hash, provider_tag, now_iso),
            )
            user_id = cur.lastrowid
            role_name = "customer"
            conn.execute(
                "INSERT INTO user_profiles (user_id, country, preferred_mode) VALUES (?, 'India', 'flight')",
                (user_id,),
            )
            conn.execute(
                """
                INSERT INTO notifications (user_id, title, message, category)
                VALUES (?, 'Signed in with Google', 'Your TripSphere traveler profile was created via Google Sign-In.', 'account')
                """,
                (user_id,),
            )
            conn.execute(
                """
                INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
                VALUES (?, 'customer', 'GOOGLE_OAUTH_REGISTER', 'users', ?, ?, ?)
                """,
                (user_id, str(user_id), f"Registered via {provider_tag} ({clean_email})", ip_address),
            )
            updated_row = conn.execute(
                """
                SELECT u.*, r.name AS role_name
                FROM users u JOIN roles r ON u.role_id = r.id
                WHERE u.id = ?
                """,
                (user_id,),
            ).fetchone()
            prof = conn.execute("SELECT * FROM user_profiles WHERE user_id = ?", (user_id,)).fetchone()

    token, exp = create_access_token(user_id, clean_email, role_name, remember_me=True)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp,
        "oauth_mode": "LIVE" if settings.google_oauth_client_id else "DEMO",
        "user": _serialize_user(updated_row, prof),
    }
