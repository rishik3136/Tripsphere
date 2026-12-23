"""Customer Dashboard & Administrator Analytics, Chart.js datasets, User/Schedule Management, Audit Logs."""

from __future__ import annotations

import json
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from backend.authentication.security import ValidationError
from backend.database import db_transaction, _generate_bus_seats
from backend.integrations.providers import get_all_provider_statuses
from backend.services.booking_service import list_user_bookings


def get_customer_dashboard(user_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    today_iso = date.today().isoformat()
    bookings = list_user_bookings(user_id, db_path)

    upcoming = [
        b for b in bookings
        if b["booking_status"] in ("CONFIRMED", "DEMO_CONFIRMED", "PENDING_PAYMENT") and b["journey_date"] >= today_iso
    ]
    completed = [
        b for b in bookings
        if b["booking_status"] in ("CONFIRMED", "DEMO_CONFIRMED") and b["journey_date"] < today_iso
    ]
    cancelled = [b for b in bookings if b["booking_status"] == "CANCELLED"]

    with db_transaction(db_path) as conn:
        searches = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, mode, origin, destination, journey_date, passengers, results_count, searched_at
                FROM search_history
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT 8
                """,
                (user_id,),
            ).fetchall()
        ]
        favourites = [
            dict(r)
            for r in conn.execute(
                """
                SELECT fr.id AS favourite_id, r.id AS route_id, r.mode, r.origin_code, r.origin_name,
                       r.destination_code, r.destination_name, r.distance_km
                FROM favourite_routes fr
                JOIN routes r ON fr.route_id = r.id
                WHERE fr.user_id = ?
                ORDER BY fr.created_at DESC
                """,
                (user_id,),
            ).fetchall()
        ]
        payments = [
            dict(r)
            for r in conn.execute(
                """
                SELECT p.id, p.transaction_ref, p.gateway_name, p.payment_method, p.amount, p.currency,
                       p.status, p.verified_at, p.created_at, b.booking_reference, b.mode
                FROM payments p
                JOIN bookings b ON p.booking_id = b.id
                WHERE p.user_id = ?
                ORDER BY p.id DESC
                LIMIT 15
                """,
                (user_id,),
            ).fetchall()
        ]
        notifications = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, title, message, category, is_read, created_at
                FROM notifications
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT 12
                """,
                (user_id,),
            ).fetchall()
        ]

    # Mode spend breakdown for customer Chart.js chart
    mode_spend = {"bus": 0.0, "train": 0.0, "flight": 0.0}
    mode_counts = {"bus": 0, "train": 0, "flight": 0}
    for b in bookings:
        mode_counts[b["mode"]] = mode_counts.get(b["mode"], 0) + 1
        if b["payment_status"] == "VERIFIED":
            mode_spend[b["mode"]] = round(mode_spend.get(b["mode"], 0.0) + float(b["total_fare"]), 2)

    return {
        "summary": {
            "total_bookings": len(bookings),
            "upcoming_count": len(upcoming),
            "completed_count": len(completed),
            "cancelled_count": len(cancelled),
            "total_verified_spend": round(sum(mode_spend.values()), 2),
        },
        "charts": {
            "mode_counts": mode_counts,
            "mode_spend": mode_spend,
        },
        "upcoming_bookings": upcoming[:6],
        "recent_bookings": bookings[:8],
        "search_history": searches,
        "favourite_routes": favourites,
        "payment_history": payments,
        "notifications": notifications,
    }


def mark_notifications_read(user_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user_id,))
    return {"message": "All notifications marked as read."}


def get_admin_dashboard(db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        total_bookings = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]

        mode_rows = conn.execute(
            "SELECT mode, COUNT(*) AS cnt, COALESCE(SUM(CASE WHEN payment_status='VERIFIED' THEN total_fare ELSE 0 END), 0) AS rev FROM bookings GROUP BY mode"
        ).fetchall()
        mode_counts = {"bus": 0, "train": 0, "flight": 0}
        mode_revenue = {"bus": 0.0, "train": 0.0, "flight": 0.0}
        for r in mode_rows:
            mode_counts[r["mode"]] = int(r["cnt"])
            mode_revenue[r["mode"]] = round(float(r["rev"]), 2)

        status_rows = conn.execute(
            "SELECT booking_status, COUNT(*) AS cnt FROM bookings GROUP BY booking_status"
        ).fetchall()
        status_breakdown = {r["booking_status"]: int(r["cnt"]) for r in status_rows}

        pay_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_attempts,
                SUM(CASE WHEN status = 'VERIFIED' THEN 1 ELSE 0 END) AS verified_count,
                SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed_count,
                COALESCE(SUM(CASE WHEN status = 'VERIFIED' THEN amount ELSE 0 END), 0) AS verified_volume
            FROM payments
            """
        ).fetchone()

        # 7-day daily booking trend for Chart.js line/bar chart
        days = [(date.today() - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
        daily_rows = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS day_str, COUNT(*) AS cnt,
                   COALESCE(SUM(CASE WHEN payment_status='VERIFIED' THEN total_fare ELSE 0 END), 0) AS rev
            FROM bookings
            GROUP BY substr(created_at, 1, 10)
            """
        ).fetchall()
        daily_map = {r["day_str"]: (int(r["cnt"]), round(float(r["rev"]), 2)) for r in daily_rows}
        daily_series = [
            {"date": d, "bookings": daily_map.get(d, (0, 0.0))[0], "revenue": daily_map.get(d, (0, 0.0))[1]}
            for d in days
        ]

        api_logs = [
            dict(r)
            for r in conn.execute(
                "SELECT id, provider_name, endpoint, request_mode, http_status, latency_ms, success, message, created_at FROM api_logs ORDER BY id DESC LIMIT 20"
            ).fetchall()
        ]
        audit_logs = [
            dict(r)
            for r in conn.execute(
                """
                SELECT a.id, a.actor_user_id, a.actor_role, a.action, a.entity_type, a.entity_id,
                       a.details, a.ip_address, a.created_at, u.email AS actor_email
                FROM audit_logs a
                LEFT JOIN users u ON a.actor_user_id = u.id
                ORDER BY a.id DESC
                LIMIT 25
                """
            ).fetchall()
        ]

    return {
        "kpis": {
            "total_users": int(total_users),
            "total_bookings": int(total_bookings),
            "bus_bookings": mode_counts["bus"],
            "train_bookings": mode_counts["train"],
            "flight_bookings": mode_counts["flight"],
            "verified_payments_count": int(pay_row["verified_count"] or 0),
            "failed_payments_count": int(pay_row["failed_count"] or 0),
            "verified_payment_volume": round(float(pay_row["verified_volume"] or 0.0), 2),
        },
        "charts": {
            "mode_counts": mode_counts,
            "mode_revenue": mode_revenue,
            "status_breakdown": status_breakdown,
            "daily_series": daily_series,
        },
        "providers": get_all_provider_statuses(),
        "api_logs": api_logs,
        "audit_logs": audit_logs,
    }


def admin_list_users(db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_transaction(db_path) as conn:
        rows = conn.execute(
            """
            SELECT u.id, u.full_name, u.email, u.mobile_number, u.is_active, u.is_email_verified,
                   u.last_login_at, u.created_at, r.name AS role,
                   (SELECT COUNT(*) FROM bookings b WHERE b.user_id = u.id) AS booking_count
            FROM users u
            JOIN roles r ON u.role_id = r.id
            ORDER BY u.id DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def admin_toggle_user_status(
    target_user_id: int, is_active: bool, actor_user_id: int, db_path: Optional[str] = None
) -> Dict[str, Any]:
    if target_user_id == actor_user_id and not is_active:
        raise ValidationError("Administrators cannot deactivate their own active session account.", 400)
    with db_transaction(db_path) as conn:
        row = conn.execute("SELECT id, email FROM users WHERE id = ?", (target_user_id,)).fetchone()
        if not row:
            raise ValidationError("User not found.", 404)
        conn.execute("UPDATE users SET is_active = ? WHERE id = ?", (1 if is_active else 0, target_user_id))
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
            VALUES (?, 'admin', ?, 'users', ?, ?)
            """,
            (
                actor_user_id,
                "USER_ACTIVATED" if is_active else "USER_DEACTIVATED",
                str(target_user_id),
                f"Set active={is_active} for {row['email']}",
            ),
        )
    return {"user_id": target_user_id, "is_active": is_active}


def admin_list_bookings(db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_transaction(db_path) as conn:
        rows = conn.execute(
            """
            SELECT b.id, b.booking_reference, b.mode, b.travel_class, b.journey_date, b.passenger_count,
                   b.total_fare, b.currency, b.booking_status, b.payment_status, b.provider_mode,
                   b.provider_booking_ref, b.created_at, u.full_name AS customer_name, u.email AS customer_email,
                   r.origin_code, r.destination_code
            FROM bookings b
            JOIN users u ON b.user_id = u.id
            JOIN schedules s ON b.schedule_id = s.id
            JOIN routes r ON s.route_id = r.id
            ORDER BY b.id DESC
            LIMIT 100
            """
        ).fetchall()
        return [dict(r) for r in rows]


def admin_create_demo_schedule(payload: Dict[str, Any], actor_user_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    mode = payload.get("mode")
    if mode not in ("bus", "train", "flight"):
        raise ValidationError("Mode must be bus, train, or flight.")
    route_id = int(payload.get("route_id") or 0)
    journey_date = str(payload.get("journey_date") or date.today().isoformat()).strip()[:16]
    departure_time = str(payload.get("departure_time") or "09:00").strip()[:16]
    arrival_time = str(payload.get("arrival_time") or "15:00").strip()[:16]
    duration_mins = max(30, int(payload.get("duration_mins") or 180))
    base_fare = float(payload.get("base_fare") or 999.0)
    if base_fare <= 0:
        raise ValidationError("Base fare must be greater than 0.")

    with db_transaction(db_path, immediate=True) as conn:
        route = conn.execute("SELECT * FROM routes WHERE id = ? AND mode = ?", (route_id, mode)).fetchone()
        if not route:
            raise ValidationError("Selected route does not match the transport mode.", 400)

        if mode == "bus":
            veh = conn.execute("SELECT id, bus_type FROM buses ORDER BY id LIMIT 1").fetchone()
            provider_name = "TripSphere Demo Bus Provider"
        elif mode == "train":
            veh = conn.execute("SELECT id FROM trains ORDER BY id LIMIT 1").fetchone()
            provider_name = "TripSphere Demo Rail Provider"
        else:
            veh = conn.execute("SELECT id FROM flights ORDER BY id LIMIT 1").fetchone()
            provider_name = "TripSphere Demo Air Provider"

        cur = conn.execute(
            """
            INSERT INTO schedules
            (route_id, mode, vehicle_id, journey_date, departure_time, arrival_time, duration_mins,
             base_fare, available_seats, boarding_points_json, dropping_points_json, provider_mode, provider_name)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 28, ?, ?, 'DEMO', ?)
            """,
            (
                route_id,
                mode,
                veh["id"],
                journey_date,
                departure_time,
                arrival_time,
                duration_mins,
                base_fare,
                json.dumps([f"{route['origin_name']} Central Hub"]),
                json.dumps([f"{route['destination_name']} Main Terminal"]),
                provider_name,
            ),
        )
        sched_id = cur.lastrowid
        if mode == "bus":
            _generate_bus_seats(conn, sched_id, base_fare, veh["bus_type"])

        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details)
            VALUES (?, 'admin', 'DEMO_SCHEDULE_CREATED', 'schedules', ?, ?)
            """,
            (actor_user_id, str(sched_id), f"Added DEMO {mode} schedule on {journey_date} ({route['origin_code']}->{route['destination_code']})"),
        )
    return {"schedule_id": sched_id, "message": f"Added DEMO {mode} schedule #{sched_id}."}
