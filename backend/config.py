"""Centralized environment configuration for TripSphere Python backend.

Loads variables from .env (if present) without ever exposing or logging secret values.
Supports both python-dotenv (when installed) and a safe stdlib .env parser fallback.
"""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from dataclasses import dataclass

ROOT_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv_file(env_path: Path) -> None:
    """Load key=value pairs from .env without overriding existing process env vars."""
    try:
        from dotenv import load_dotenv  # type: ignore
        load_dotenv(env_path, override=False)
        return
    except ImportError:
        pass

    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_dotenv_file(ROOT_DIR / ".env")

# Ephemeral runtime fallback if JWT_SECRET_KEY is not configured in environment
_EPHEMERAL_JWT_SECRET = secrets.token_hex(32)


@dataclass(frozen=True)
class Settings:
    app_name: str = "TripSphere"
    database_url: str = os.environ.get("DATABASE_URL", f"sqlite:///{ROOT_DIR / 'tripsphere.db'}")
    jwt_secret_key: str = os.environ.get("JWT_SECRET_KEY") or _EPHEMERAL_JWT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = int(os.environ.get("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "720"))
    admin_bootstrap_passcode: str = os.environ.get("ADMIN_BOOTSTRAP_PASSCODE", "")

    # Authorized external API credentials (empty -> clearly labeled DEMO provider mode)
    abhibus_api_key: str = os.environ.get("ABHIBUS_API_KEY", "")
    abhibus_api_secret: str = os.environ.get("ABHIBUS_API_SECRET", "")
    train_api_key: str = os.environ.get("TRAIN_API_KEY", "")
    flight_api_key: str = os.environ.get("FLIGHT_API_KEY", "")
    flight_api_secret: str = os.environ.get("FLIGHT_API_SECRET", "")
    google_maps_api_key: str = os.environ.get("GOOGLE_MAPS_API_KEY", "")
    email_api_key: str = os.environ.get("EMAIL_API_KEY", "")
    payment_api_key: str = os.environ.get("PAYMENT_API_KEY", "")
    payment_api_secret: str = os.environ.get("PAYMENT_API_SECRET", "")
    google_oauth_client_id: str = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")

    python_backend_port: int = int(os.environ.get("PYTHON_BACKEND_PORT", "8765"))
    app_url: str = os.environ.get("APP_URL", "http://localhost:3000")

    @property
    def sqlite_path(self) -> str:
        if self.database_url.startswith("sqlite:///"):
            raw = self.database_url.replace("sqlite:///", "", 1)
            if raw == ":memory:":
                return ":memory:"
            p = Path(raw)
            return str(p if p.is_absolute() else (ROOT_DIR / p).resolve())
        return str((ROOT_DIR / "tripsphere.db").resolve())


settings = Settings()
