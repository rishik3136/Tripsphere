"""Unified Python REST API Router for TripSphere.

Used identically by both FastAPI (when installed) and the built-in Python ThreadingHTTPServer,
guaranteeing identical authentication, RBAC, validation, error handling, and response contracts.
"""

from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional, Tuple

from backend.authentication.security import AuthError, ValidationError, decode_access_token
from backend.database import db_transaction
from backend.integrations.providers import email_provider, get_all_provider_statuses
from backend.services import auth_service, booking_service, dashboard_service, travel_service
from backend.utils.pdf_generator import generate_ticket_pdf


class ApiResponse:
    def __init__(
        self,
        status_code: int = 200,
        body: Any = None,
        content_type: str = "application/json; charset=utf-8",
        raw_bytes: Optional[bytes] = None,
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> None:
        self.status_code = status_code
        self.body = body
        self.content_type = content_type
        self.raw_bytes = raw_bytes
        self.extra_headers = extra_headers or {}

    def to_bytes(self) -> bytes:
        if self.raw_bytes is not None:
            return self.raw_bytes
        return json.dumps(self.body, default=str).encode("utf-8")


def _extract_bearer(headers: Dict[str, str]) -> Optional[str]:
    for k, v in headers.items():
        if k.lower() == "authorization" and v.lower().startswith("bearer "):
            return v[7:].strip()
    return None


def _require_auth(headers: Dict[str, str], required_role: Optional[str] = None) -> Tuple[int, str, str]:
    token = _extract_bearer(headers)
    if not token:
        raise AuthError("Authentication required. Please sign in to continue.", 401)
    payload = decode_access_token(token)
    user_id = int(payload["sub"])
    role = str(payload.get("role", "customer"))
    if required_role and role != required_role:
        raise AuthError("Administrator privileges are required for this endpoint.", 403)
    return user_id, role, token


def _optional_user_id(headers: Dict[str, str]) -> Optional[int]:
    token = _extract_bearer(headers)
    if not token:
        return None
    try:
        payload = decode_access_token(token)
        return int(payload["sub"])
    except AuthError:
        return None


def dispatch_request(
    method: str,
    path: str,
    query: Dict[str, str],
    headers: Dict[str, str],
    body_json: Optional[Dict[str, Any]] = None,
    client_ip: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> ApiResponse:
    """Route an incoming API request to the corresponding Python domain service."""
    m = method.upper()
    clean_path = path.rstrip("/") or "/"
    data = body_json or {}

    try:
        # Health & Public Discovery
        if m == "GET" and clean_path == "/api/health":
            return ApiResponse(200, {
                "status": "ok",
                "engine": "Python 3.11 Backend",
                "application": "TripSphere",
                "providers": get_all_provider_statuses(),
            })

        if m == "GET" and clean_path == "/api/routes/popular":
            return ApiResponse(200, travel_service.get_popular_routes(db_path))

        # Contact Support Form
        if m == "POST" and clean_path == "/api/contact":
            name = str(data.get("name") or "").strip()
            email = str(data.get("email") or "").strip()
            subject = str(data.get("subject") or "General Inquiry").strip()[:120]
            message = str(data.get("message") or "").strip()
            if len(name) < 2 or "@" not in email or len(message) < 8:
                raise ValidationError("Please enter your name, a valid email, and a message (min 8 characters).")
            with db_transaction(db_path) as conn:
                conn.execute(
                    """
                    INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
                    VALUES (?, 'visitor', 'CONTACT_INQUIRY', 'support', ?, ?, ?)
                    """,
                    (_optional_user_id(headers), email[:64], f"[{subject}] {name}: {message[:240]}", client_ip),
                )
            email_provider.send_email(email, f"TripSphere Support Received: {subject}", "Ticket logged", db_path)
            return ApiResponse(201, {"message": "Support inquiry logged. Our travel desk will reply shortly."})

        # Authentication & Profiles
        if m == "GET" and clean_path == "/api/auth/admin-bootstrap-status":
            return ApiResponse(200, auth_service.get_admin_bootstrap_status(db_path))

        if m == "POST" and clean_path == "/api/auth/admin-bootstrap":
            res = auth_service.bootstrap_admin_account(
                full_name=data.get("full_name", ""),
                email=data.get("email", ""),
                mobile_number=data.get("mobile_number", ""),
                password=data.get("password", ""),
                confirm_password=data.get("confirm_password", ""),
                bootstrap_passcode=data.get("bootstrap_passcode", ""),
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(201, res)

        if m == "POST" and clean_path == "/api/auth/register":
            res = auth_service.register_user(
                full_name=data.get("full_name", ""),
                email=data.get("email", ""),
                mobile_number=data.get("mobile_number", ""),
                password=data.get("password", ""),
                confirm_password=data.get("confirm_password", ""),
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(201, res)

        if m == "POST" and clean_path == "/api/auth/login":
            res = auth_service.login_user(
                email=data.get("email", ""),
                password=data.get("password", ""),
                remember_me=bool(data.get("remember_me", False)),
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(200, res)

        if m == "POST" and clean_path == "/api/auth/google":
            res = auth_service.google_oauth_login(
                email=data.get("email", ""),
                full_name=data.get("full_name", ""),
                portal=str(data.get("portal") or "customer"),
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(200, res)

        if m == "POST" and clean_path == "/api/auth/logout":
            uid, role, token = _require_auth(headers)
            return ApiResponse(200, auth_service.logout_user(token, uid, role, client_ip, db_path))

        if m == "GET" and clean_path == "/api/auth/profile":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, auth_service.get_user_profile(uid, db_path))

        if m == "PUT" and clean_path == "/api/auth/profile":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, auth_service.update_user_profile(uid, data, db_path))

        if m == "POST" and clean_path == "/api/auth/verify-email":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, auth_service.verify_user_email(uid, db_path))

        if m == "POST" and clean_path == "/api/auth/password-reset/request":
            return ApiResponse(200, auth_service.request_password_reset(data.get("email", ""), db_path))

        if m == "POST" and clean_path == "/api/auth/password-reset/confirm":
            return ApiResponse(
                200,
                auth_service.confirm_password_reset(
                    data.get("email", ""),
                    data.get("reset_token", ""),
                    data.get("new_password", ""),
                    db_path,
                ),
            )

        # Bus, Train & Flight Search / Details
        for mode, plural in [("bus", "buses"), ("train", "trains"), ("flight", "flights")]:
            if m == "GET" and clean_path == f"/api/{plural}/search":
                res = travel_service.search_schedules(
                    mode=mode,
                    origin=query.get("origin", ""),
                    destination=query.get("destination", ""),
                    journey_date=query.get("date", ""),
                    passengers=int(query.get("passengers", "1") or "1"),
                    travel_class=query.get("travel_class", ""),
                    user_id=_optional_user_id(headers),
                    db_path=db_path,
                )
                return ApiResponse(200, res)

            match_detail = re.fullmatch(rf"/api/{plural}/(\d+)", clean_path)
            if m == "GET" and match_detail:
                sched_id = int(match_detail.group(1))
                return ApiResponse(200, travel_service.get_schedule_detail(mode, sched_id, db_path))

        # Favourite Routes
        match_fav = re.fullmatch(r"/api/favourites/(\d+)", clean_path)
        if m == "POST" and match_fav:
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, travel_service.toggle_favourite_route(uid, int(match_fav.group(1)), db_path))

        # Bookings & PDF E-Tickets
        if m == "POST" and clean_path == "/api/bookings":
            uid, role, _ = _require_auth(headers)
            return ApiResponse(201, booking_service.create_booking(uid, role, data, client_ip, db_path))

        if m == "GET" and clean_path == "/api/bookings/history":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, {"bookings": booking_service.list_user_bookings(uid, db_path)})

        match_booking_pdf = re.fullmatch(r"/api/bookings/(\d+)/ticket\.pdf", clean_path)
        if m == "GET" and match_booking_pdf:
            uid, role, _ = _require_auth(headers)
            booking = booking_service.get_booking_detail(int(match_booking_pdf.group(1)), uid, role, db_path)
            pdf_bytes = generate_ticket_pdf(booking)
            filename = f"TripSphere-{booking['booking_reference']}.pdf"
            return ApiResponse(
                status_code=200,
                content_type="application/pdf",
                raw_bytes=pdf_bytes,
                extra_headers={"Content-Disposition": f'attachment; filename="{filename}"'},
            )

        match_booking_cancel = re.fullmatch(r"/api/bookings/(\d+)/cancel", clean_path)
        if m == "POST" and match_booking_cancel:
            uid, role, _ = _require_auth(headers)
            res = booking_service.cancel_booking(
                int(match_booking_cancel.group(1)),
                uid,
                role,
                reason=data.get("reason", "Travel plan changed"),
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(200, res)

        match_booking_id = re.fullmatch(r"/api/bookings/(\d+)", clean_path)
        if m == "GET" and match_booking_id:
            uid, role, _ = _require_auth(headers)
            return ApiResponse(200, booking_service.get_booking_detail(int(match_booking_id.group(1)), uid, role, db_path))

        # Payments Sandbox
        if m == "POST" and clean_path == "/api/payments/initiate":
            uid, role, _ = _require_auth(headers)
            res = booking_service.initiate_payment(
                booking_id=int(data.get("booking_id") or 0),
                user_id=uid,
                role=role,
                payment_method=str(data.get("payment_method") or "SANDBOX_UPI_LINK"),
                db_path=db_path,
            )
            return ApiResponse(201, res)

        if m == "POST" and clean_path == "/api/payments/verify":
            uid, role, _ = _require_auth(headers)
            res = booking_service.verify_payment(
                transaction_ref=str(data.get("transaction_ref") or ""),
                gateway_signature=str(data.get("gateway_signature") or ""),
                simulate_outcome=str(data.get("simulate_outcome") or "VERIFIED"),
                user_id=uid,
                role=role,
                ip_address=client_ip,
                db_path=db_path,
            )
            return ApiResponse(200, res)

        # Customer Dashboard
        if m == "GET" and clean_path == "/api/dashboard/customer":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, dashboard_service.get_customer_dashboard(uid, db_path))

        if m == "POST" and clean_path == "/api/dashboard/notifications/read":
            uid, _, _ = _require_auth(headers)
            return ApiResponse(200, dashboard_service.mark_notifications_read(uid, db_path))

        # Administrator Dashboard & Operations (strict admin role required)
        if m == "GET" and clean_path == "/api/admin/dashboard":
            _require_auth(headers, required_role="admin")
            return ApiResponse(200, dashboard_service.get_admin_dashboard(db_path))

        if m == "GET" and clean_path == "/api/admin/users":
            _require_auth(headers, required_role="admin")
            return ApiResponse(200, {"users": dashboard_service.admin_list_users(db_path)})

        match_admin_user = re.fullmatch(r"/api/admin/users/(\d+)/status", clean_path)
        if m in ("PATCH", "POST") and match_admin_user:
            uid, _, _ = _require_auth(headers, required_role="admin")
            res = dashboard_service.admin_toggle_user_status(
                int(match_admin_user.group(1)), bool(data.get("is_active", True)), uid, db_path
            )
            return ApiResponse(200, res)

        if m == "GET" and clean_path == "/api/admin/bookings":
            _require_auth(headers, required_role="admin")
            return ApiResponse(200, {"bookings": dashboard_service.admin_list_bookings(db_path)})

        if m == "GET" and clean_path == "/api/admin/api-status":
            _require_auth(headers, required_role="admin")
            return ApiResponse(200, {"providers": get_all_provider_statuses()})

        if m == "POST" and clean_path == "/api/admin/schedules":
            uid, _, _ = _require_auth(headers, required_role="admin")
            return ApiResponse(201, dashboard_service.admin_create_demo_schedule(data, uid, db_path))

        return ApiResponse(404, {"detail": f"API endpoint not found: {m} {clean_path}"})

    except AuthError as err:
        return ApiResponse(err.status_code, {"detail": err.message})
    except ValidationError as err:
        return ApiResponse(err.status_code, {"detail": err.message})
    except ValueError as err:
        return ApiResponse(400, {"detail": f"Invalid parameter value: {err}"})
    except Exception:
        return ApiResponse(500, {"detail": "An unexpected server error occurred while processing the request."})
