"""Bus, Train, and Flight search, schedule details, interactive seat layouts, and route favourites."""

from __future__ import annotations

import json
import time
from datetime import date
from typing import Any, Dict, List, Optional

from backend.authentication.security import ValidationError
from backend.database import db_transaction
from backend.integrations.providers import bus_provider, flight_provider, maps_provider, train_provider


def _format_duration(mins: int) -> str:
    h, m = divmod(int(mins), 60)
    return f"{h}h {m:02d}m" if h else f"{m}m"


def get_popular_routes(db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        rows = conn.execute(
            """
            SELECT r.*,
                   (SELECT MIN(s.base_fare) FROM schedules s WHERE s.route_id = r.id) AS min_fare
            FROM routes r
            ORDER BY r.is_popular DESC, r.mode ASC, r.id ASC
            """
        ).fetchall()
        routes = [
            {
                "id": r["id"],
                "mode": r["mode"],
                "origin_code": r["origin_code"],
                "origin_name": r["origin_name"],
                "destination_code": r["destination_code"],
                "destination_name": r["destination_name"],
                "distance_km": r["distance_km"],
                "duration_label": _format_duration(r["typical_duration_mins"]),
                "min_fare": float(r["min_fare"] or 0),
                "is_popular": bool(r["is_popular"]),
            }
            for r in rows
        ]
        # Distinct cities/stations/airports per mode for autocomplete selectors
        locations: Dict[str, List[Dict[str, str]]] = {"bus": [], "train": [], "flight": []}
        seen: Dict[str, set[str]] = {"bus": set(), "train": set(), "flight": set()}
        for r in routes:
            m = r["mode"]
            for code, name in [(r["origin_code"], r["origin_name"]), (r["destination_code"], r["destination_name"])]:
                key = f"{code}:{name}"
                if key not in seen[m]:
                    seen[m].add(key)
                    locations[m].append({"code": code, "name": name})
        return {"routes": routes, "locations": locations}


def search_schedules(
    mode: str,
    origin: str = "",
    destination: str = "",
    journey_date: str = "",
    passengers: int = 1,
    travel_class: str = "",
    user_id: Optional[int] = None,
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    if mode not in ("bus", "train", "flight"):
        raise ValidationError("Mode must be bus, train, or flight.")

    started = time.perf_counter()
    clean_origin = (origin or "").strip()
    clean_dest = (destination or "").strip()
    clean_date = (journey_date or "").strip() or date.today().isoformat()
    pax = max(1, min(9, int(passengers or 1)))

    provider = {"bus": bus_provider, "train": train_provider, "flight": flight_provider}[mode]

    with db_transaction(db_path) as conn:
        params: List[Any] = [mode]
        where_clauses = ["s.mode = ?", "s.status = 'SCHEDULED'"]

        if clean_origin:
            where_clauses.append("(LOWER(r.origin_name) LIKE LOWER(?) OR LOWER(r.origin_code) = LOWER(?))")
            params.extend([f"%{clean_origin}%", clean_origin])
        if clean_dest:
            where_clauses.append("(LOWER(r.destination_name) LIKE LOWER(?) OR LOWER(r.destination_code) = LOWER(?))")
            params.extend([f"%{clean_dest}%", clean_dest])

        # First try exact date; if none exist for far-future date, fall back to nearest available sample date
        exact_params = list(params) + [clean_date]
        query_base = _build_search_sql(mode, " AND ".join(where_clauses + ["s.journey_date = ?"]))
        rows = conn.execute(query_base, exact_params).fetchall()

        used_date_fallback = False
        if not rows:
            fallback_sql = _build_search_sql(mode, " AND ".join(where_clauses))
            all_matching = conn.execute(fallback_sql, params).fetchall()
            # Keep only earliest schedule date per route+vehicle to avoid duplicates
            dedup: Dict[tuple, Any] = {}
            for r in all_matching:
                key = (r["route_id"], r["vehicle_id"], r["departure_time"])
                if key not in dedup:
                    dedup[key] = r
            rows = list(dedup.values())
            used_date_fallback = bool(rows)

        results = [_serialize_schedule_row(mode, r, override_date=clean_date if used_date_fallback else None) for r in rows]

        # Optional class filter for flights/trains
        if travel_class:
            tc_lower = travel_class.strip().lower()
            filtered = []
            for item in results:
                classes = item.get("classes") or []
                if any(tc_lower in (c.get("code", "").lower() + " " + c.get("name", "").lower()) for c in classes):
                    filtered.append(item)
            if filtered:
                results = filtered

        # Save search history
        conn.execute(
            """
            INSERT INTO search_history (user_id, mode, origin, destination, journey_date, passengers, results_count)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, mode, clean_origin or "All", clean_dest or "All", clean_date, pax, len(results)),
        )

    latency = max(8, int((time.perf_counter() - started) * 1000) + 12)
    provider.log_api_call(
        f"/api/{mode}s/search",
        200,
        latency,
        True,
        f"Returned {len(results)} {provider.mode} {mode} schedule(s) for {clean_origin or 'Any'} -> {clean_dest or 'Any'}",
        db_path,
    )

    return {
        "mode": mode,
        "provider_mode": provider.mode,
        "provider_name": provider.provider_name,
        "disclaimer": (
            f"Showing clearly labeled DEMO sample {mode} schedules because live {provider.provider_name} credentials are not configured."
            if provider.mode == "DEMO"
            else f"Live schedules retrieved from {provider.provider_name}."
        ),
        "query": {
            "origin": clean_origin,
            "destination": clean_dest,
            "journey_date": clean_date,
            "passengers": pax,
        },
        "count": len(results),
        "results": results,
    }


def _build_search_sql(mode: str, where_sql: str) -> str:
    if mode == "bus":
        return f"""
            SELECT s.*, r.origin_code, r.origin_name, r.destination_code, r.destination_name, r.distance_km,
                   b.operator_name, b.bus_number, b.bus_type, b.total_seats, b.amenities, b.rating, b.provider_source
            FROM schedules s
            JOIN routes r ON s.route_id = r.id
            JOIN buses b ON s.vehicle_id = b.id
            WHERE {where_sql}
            ORDER BY s.departure_time ASC, s.base_fare ASC
        """
    if mode == "train":
        return f"""
            SELECT s.*, r.origin_code, r.origin_name, r.destination_code, r.destination_name, r.distance_km,
                   t.train_number, t.train_name, t.train_type, t.classes_json, t.runs_on, t.pantry_available, t.provider_source
            FROM schedules s
            JOIN routes r ON s.route_id = r.id
            JOIN trains t ON s.vehicle_id = t.id
            WHERE {where_sql}
            ORDER BY s.departure_time ASC
        """
    return f"""
        SELECT s.*, r.origin_code, r.origin_name, r.destination_code, r.destination_name, r.distance_km,
               f.airline_name, f.airline_code, f.flight_number, f.aircraft_model,
               f.cabin_baggage_kg, f.checkin_baggage_kg, f.classes_json, f.provider_source
        FROM schedules s
        JOIN routes r ON s.route_id = r.id
        JOIN flights f ON s.vehicle_id = f.id
        WHERE {where_sql}
        ORDER BY s.base_fare ASC, s.departure_time ASC
    """


def _serialize_schedule_row(mode: str, row: Any, override_date: Optional[str] = None) -> Dict[str, Any]:
    base: Dict[str, Any] = {
        "schedule_id": row["id"],
        "route_id": row["route_id"],
        "mode": mode,
        "origin_code": row["origin_code"],
        "origin_name": row["origin_name"],
        "destination_code": row["destination_code"],
        "destination_name": row["destination_name"],
        "distance_km": row["distance_km"],
        "journey_date": override_date or row["journey_date"],
        "departure_time": row["departure_time"],
        "arrival_time": row["arrival_time"],
        "duration_mins": row["duration_mins"],
        "duration_label": _format_duration(row["duration_mins"]),
        "base_fare": float(row["base_fare"]),
        "currency": row["currency"],
        "available_seats": int(row["available_seats"]),
        "boarding_points": json.loads(row["boarding_points_json"] or "[]"),
        "dropping_points": json.loads(row["dropping_points_json"] or "[]"),
        "provider_mode": row["provider_mode"],
        "provider_name": row["provider_name"],
        "corridor_estimate": maps_provider.estimate_corridor(
            row["origin_name"], row["destination_name"], row["distance_km"], row["duration_mins"]
        ),
    }

    if mode == "bus":
        base.update({
            "carrier_title": row["operator_name"],
            "vehicle_code": row["bus_number"],
            "bus_type": row["bus_type"],
            "total_seats": row["total_seats"],
            "amenities": [a.strip() for a in (row["amenities"] or "").split(",") if a.strip()],
            "rating": float(row["rating"]),
        })
    elif mode == "train":
        base.update({
            "carrier_title": f"{row['train_number']} · {row['train_name']}",
            "train_number": row["train_number"],
            "train_name": row["train_name"],
            "train_type": row["train_type"],
            "runs_on": row["runs_on"],
            "pantry_available": bool(row["pantry_available"]),
            "classes": json.loads(row["classes_json"] or "[]"),
        })
    else:
        base.update({
            "carrier_title": f"{row['airline_name']} {row['flight_number']}",
            "airline_name": row["airline_name"],
            "airline_code": row["airline_code"],
            "flight_number": row["flight_number"],
            "aircraft_model": row["aircraft_model"],
            "cabin_baggage_kg": row["cabin_baggage_kg"],
            "checkin_baggage_kg": row["checkin_baggage_kg"],
            "classes": json.loads(row["classes_json"] or "[]"),
        })

    return base


def get_schedule_detail(mode: str, schedule_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    if mode not in ("bus", "train", "flight"):
        raise ValidationError("Invalid transport mode.")

    with db_transaction(db_path) as conn:
        sql = _build_search_sql(mode, "s.id = ? AND s.mode = ?")
        row = conn.execute(sql, (schedule_id, mode)).fetchone()
        if not row:
            raise ValidationError(f"{mode.title()} schedule #{schedule_id} not found.", 404)

        detail = _serialize_schedule_row(mode, row)
        if mode == "bus":
            seat_rows = conn.execute(
                """
                SELECT id, seat_number, seat_class, deck, row_num, col_num, fare, is_booked
                FROM seats
                WHERE schedule_id = ?
                ORDER BY deck ASC, row_num ASC, col_num ASC
                """,
                (schedule_id,),
            ).fetchall()
            detail["seats"] = [
                {
                    "id": sr["id"],
                    "seat_number": sr["seat_number"],
                    "seat_class": sr["seat_class"],
                    "deck": sr["deck"],
                    "row_num": sr["row_num"],
                    "col_num": sr["col_num"],
                    "fare": float(sr["fare"]),
                    "is_booked": bool(sr["is_booked"]),
                }
                for sr in seat_rows
            ]
        return detail


def toggle_favourite_route(user_id: int, route_id: int, db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        route = conn.execute("SELECT id FROM routes WHERE id = ?", (route_id,)).fetchone()
        if not route:
            raise ValidationError("Route not found.", 404)

        existing = conn.execute(
            "SELECT id FROM favourite_routes WHERE user_id = ? AND route_id = ?",
            (user_id, route_id),
        ).fetchone()
        if existing:
            conn.execute("DELETE FROM favourite_routes WHERE id = ?", (existing["id"],))
            return {"route_id": route_id, "is_favourite": False}

        conn.execute(
            "INSERT INTO favourite_routes (user_id, route_id) VALUES (?, ?)",
            (user_id, route_id),
        )
        return {"route_id": route_id, "is_favourite": True}
