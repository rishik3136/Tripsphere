"""Database connection, schema initialization, transaction context, and demo seed data.

Implements all 20 normalized relational tables from database/schema.sql using SQLite
for zero-friction local execution while preserving MySQL-compatible SQL structures.
"""

from __future__ import annotations

import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import date, timedelta
from pathlib import Path
from typing import Iterator, Optional

from backend.config import ROOT_DIR, settings

_DB_LOCK = threading.RLock()
_INITIALIZED_PATHS: set[str] = set()


def get_connection(db_path: Optional[str] = None) -> sqlite3.Connection:
    target = db_path or settings.sqlite_path
    conn = sqlite3.connect(target, timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_transaction(db_path: Optional[str] = None, immediate: bool = False) -> Iterator[sqlite3.Connection]:
    """Provide an atomic database transaction with automatic rollback on error."""
    with _DB_LOCK:
        conn = get_connection(db_path)
        try:
            if immediate:
                conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def init_database(db_path: Optional[str] = None, force_reseed: bool = False) -> None:
    """Create all 20 normalized tables and populate rich, clearly labeled DEMO schedules."""
    target = db_path or settings.sqlite_path
    with _DB_LOCK:
        if target in _INITIALIZED_PATHS and not force_reseed:
            return

        schema_file = ROOT_DIR / "database" / "schema.sql"
        schema_sql = schema_file.read_text(encoding="utf-8")

        conn = get_connection(target)
        try:
            conn.executescript(schema_sql)
            _seed_roles(conn)
            _seed_demo_inventory(conn)
            conn.commit()
            _INITIALIZED_PATHS.add(target)
        finally:
            conn.close()


def _seed_roles(conn: sqlite3.Connection) -> None:
    roles = [
        ("customer", "Standard traveler account with booking, payment, and trip dashboard access"),
        ("admin", "Platform administrator with user, booking, schedule, provider, and audit access"),
    ]
    for name, desc in roles:
        conn.execute(
            "INSERT OR IGNORE INTO roles (name, description) VALUES (?, ?)",
            (name, desc),
        )


def _generate_bus_seats(conn: sqlite3.Connection, schedule_id: int, base_fare: float, bus_type: str) -> None:
    """Create a realistic 28-seat layout (Lower Deck L1-L16, Upper Deck U1-U12) with 3 pre-reserved demo seats."""
    pre_booked = {"L3", "L10", "U4"}
    seats_to_insert = []

    # Lower deck: 4 rows x 4 seats (2 left + aisle + 2 right)
    idx = 1
    for r in range(1, 5):
        for c in range(1, 5):
            seat_no = f"L{idx}"
            is_window = c in (1, 4)
            seat_fare = round(base_fare + (80 if is_window else 0), 2)
            seats_to_insert.append((
                schedule_id,
                seat_no,
                "Sleeper" if "Sleeper" in bus_type else "Seater",
                "lower",
                r,
                c,
                seat_fare,
                1 if seat_no in pre_booked else 0,
            ))
            idx += 1

    # Upper deck: 4 rows x 3 seats (1 single left + aisle + 2 double right)
    idx = 1
    for r in range(1, 5):
        for c in range(1, 4):
            seat_no = f"U{idx}"
            seat_fare = round(base_fare + 120, 2)
            seats_to_insert.append((
                schedule_id,
                seat_no,
                "Upper Sleeper",
                "upper",
                r,
                c,
                seat_fare,
                1 if seat_no in pre_booked else 0,
            ))
            idx += 1

    conn.executemany(
        """
        INSERT OR IGNORE INTO seats
        (schedule_id, seat_number, seat_class, deck, row_num, col_num, fare, is_booked)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        seats_to_insert,
    )
    avail = conn.execute(
        "SELECT COUNT(*) FROM seats WHERE schedule_id = ? AND is_booked = 0",
        (schedule_id,),
    ).fetchone()[0]
    conn.execute("UPDATE schedules SET available_seats = ? WHERE id = ?", (avail, schedule_id))


def _seed_demo_inventory(conn: sqlite3.Connection) -> None:
    """Seed realistic Indian & international demo routes, vehicles, and multi-day schedules."""
    existing = conn.execute("SELECT COUNT(*) FROM routes").fetchone()[0]
    if existing > 0:
        return

    # Routes across Bus, Train, and Flight
    routes_data = [
        # Bus routes
        ("bus", "HYD", "Hyderabad", "BLR", "Bengaluru", 570, 510, 1),
        ("bus", "BLR", "Bengaluru", "GOI", "Goa", 560, 630, 1),
        ("bus", "MUM", "Mumbai", "PNQ", "Pune", 150, 210, 1),
        ("bus", "DEL", "New Delhi", "JAI", "Jaipur", 280, 315, 1),
        ("bus", "DEL", "New Delhi", "MAN", "Manali", 540, 720, 1),
        ("bus", "MAA", "Chennai", "BLR", "Bengaluru", 346, 390, 0),
        # Train routes
        ("train", "NDLS", "New Delhi", "MMCT", "Mumbai", 1384, 945, 1),
        ("train", "SC", "Hyderabad", "SBC", "Bengaluru", 630, 660, 1),
        ("train", "NDLS", "New Delhi", "JP", "Jaipur", 308, 270, 1),
        ("train", "SBC", "Bengaluru", "MAS", "Chennai", 362, 300, 1),
        ("train", "CSMT", "Mumbai", "MAO", "Goa", 580, 520, 1),
        # Flight routes
        ("flight", "DEL", "New Delhi", "BOM", "Mumbai", 1148, 130, 1),
        ("flight", "BLR", "Bengaluru", "DEL", "New Delhi", 1740, 165, 1),
        ("flight", "HYD", "Hyderabad", "GOI", "Goa", 540, 80, 1),
        ("flight", "BOM", "Mumbai", "BLR", "Bengaluru", 842, 105, 1),
        ("flight", "DEL", "New Delhi", "JAI", "Jaipur", 240, 60, 1),
    ]
    conn.executemany(
        """
        INSERT INTO routes
        (mode, origin_code, origin_name, destination_code, destination_name, distance_km, typical_duration_mins, is_popular)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        routes_data,
    )

    route_lookup = {}
    for row in conn.execute("SELECT id, mode, origin_code, destination_code FROM routes").fetchall():
        route_lookup[(row["mode"], row["origin_code"], row["destination_code"])] = row["id"]

    # Buses
    buses_data = [
        ("VRL Travels (Demo)", "TS-BUS-101", "Volvo 9600 Multi-Axle AC Sleeper", 28, "AC,USB-C Power,Reading Light,Blanket,Live Tracking", 4.7, "DEMO_ABHIBUS"),
        ("Orange Tours Express (Demo)", "TS-BUS-102", "Scania Metrolink AC Seater/Sleeper", 28, "AC,Wi-Fi,Charging Point,Water Bottle,CCTV", 4.5, "DEMO_ABHIBUS"),
        ("Kaveri Horizon Coach (Demo)", "TS-BUS-103", "BharatBenz AC Sleeper 2+1", 28, "AC,Charging Point,Pillow,Emergency Exit,GPS", 4.4, "DEMO_ABHIBUS"),
        ("IntrCity SmartBus (Demo)", "TS-BUS-104", "Volvo B11R Executive Lounge", 28, "AC,Washroom,Smart Boarding,Wi-Fi,Snacks", 4.8, "DEMO_ABHIBUS"),
        ("Himalayan Crest Coaches (Demo)", "TS-BUS-105", "Volvo Semi-Sleeper Mountain Spec", 28, "Heater/AC,Blanket,Charging Point,GPS", 4.6, "DEMO_ABHIBUS"),
    ]
    conn.executemany(
        """
        INSERT INTO buses (operator_name, bus_number, bus_type, total_seats, amenities, rating, provider_source)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        buses_data,
    )
    bus_ids = [r["id"] for r in conn.execute("SELECT id FROM buses ORDER BY id").fetchall()]

    # Trains
    trains_data = [
        (
            "12952",
            "Mumbai Tejas Rajdhani Express",
            "Rajdhani Superfast",
            json.dumps([
                {"code": "1A", "name": "First AC", "fare": 4785, "available": 14, "status": "AVAILABLE"},
                {"code": "2A", "name": "AC 2 Tier", "fare": 2840, "available": 32, "status": "AVAILABLE"},
                {"code": "3A", "name": "AC 3 Tier", "fare": 2015, "available": 58, "status": "AVAILABLE"},
            ]),
            "Daily",
            1,
            "DEMO_RAIL",
        ),
        (
            "12785",
            "Kacheguda Bengaluru Superfast",
            "Superfast Express",
            json.dumps([
                {"code": "2A", "name": "AC 2 Tier", "fare": 1490, "available": 19, "status": "AVAILABLE"},
                {"code": "3A", "name": "AC 3 Tier", "fare": 1060, "available": 44, "status": "AVAILABLE"},
                {"code": "SL", "name": "Sleeper Class", "fare": 410, "available": 72, "status": "AVAILABLE"},
            ]),
            "Daily",
            1,
            "DEMO_RAIL",
        ),
        (
            "20978",
            "Ajmer Vande Bharat Express",
            "Vande Bharat",
            json.dumps([
                {"code": "EC", "name": "Executive Chair Car", "fare": 1765, "available": 22, "status": "AVAILABLE"},
                {"code": "CC", "name": "AC Chair Car", "fare": 945, "available": 65, "status": "AVAILABLE"},
            ]),
            "Mon,Tue,Thu,Fri,Sat,Sun",
            1,
            "DEMO_RAIL",
        ),
        (
            "20608",
            "Mysuru Chennai Vande Bharat",
            "Vande Bharat",
            json.dumps([
                {"code": "EC", "name": "Executive Chair Car", "fare": 1880, "available": 16, "status": "AVAILABLE"},
                {"code": "CC", "name": "AC Chair Car", "fare": 995, "available": 54, "status": "AVAILABLE"},
            ]),
            "Mon,Tue,Thu,Fri,Sat,Sun",
            1,
            "DEMO_RAIL",
        ),
        (
            "22229",
            "CSMT Madgaon Vande Bharat",
            "Vande Bharat",
            json.dumps([
                {"code": "EC", "name": "Executive Chair Car", "fare": 2910, "available": 11, "status": "AVAILABLE"},
                {"code": "CC", "name": "AC Chair Car", "fare": 1595, "available": 41, "status": "AVAILABLE"},
            ]),
            "Daily",
            1,
            "DEMO_RAIL",
        ),
    ]
    conn.executemany(
        """
        INSERT INTO trains (train_number, train_name, train_type, classes_json, runs_on, pantry_available, provider_source)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        trains_data,
    )
    train_ids = [r["id"] for r in conn.execute("SELECT id FROM trains ORDER BY id").fetchall()]

    # Flights
    flights_data = [
        (
            "IndiGo",
            "6E",
            "6E-2045",
            "Airbus A321neo",
            7,
            15,
            json.dumps([
                {"code": "Economy", "fare": 5490, "available": 34, "refundable": "Partially Refundable"},
                {"code": "Stretch", "fare": 11890, "available": 8, "refundable": "Free Date Change"},
            ]),
            "DEMO_AIR",
        ),
        (
            "Air India",
            "AI",
            "AI-806",
            "Airbus A350-900",
            7,
            20,
            json.dumps([
                {"code": "Economy", "fare": 6250, "available": 29, "refundable": "Standard Cancellation"},
                {"code": "Premium Economy", "fare": 9850, "available": 14, "refundable": "Low Fee Change"},
                {"code": "Business", "fare": 22400, "available": 6, "refundable": "Fully Refundable"},
            ]),
            "DEMO_AIR",
        ),
        (
            "Akasa Air",
            "QP",
            "QP-1421",
            "Boeing 737 MAX 8",
            7,
            15,
            json.dumps([
                {"code": "Economy", "fare": 4180, "available": 42, "refundable": "Standard Cancellation"},
                {"code": "Flexi", "fare": 5790, "available": 18, "refundable": "Free Reschedule"},
            ]),
            "DEMO_AIR",
        ),
        (
            "Air India Express",
            "IX",
            "IX-1182",
            "Boeing 737-800",
            7,
            15,
            json.dumps([
                {"code": "Economy", "fare": 4690, "available": 25, "refundable": "Standard Cancellation"},
                {"code": "Xpress Biz", "fare": 10950, "available": 6, "refundable": "Priority & Meal"},
            ]),
            "DEMO_AIR",
        ),
        (
            "IndiGo",
            "6E",
            "6E-6124",
            "Airbus A320neo",
            7,
            15,
            json.dumps([
                {"code": "Economy", "fare": 3490, "available": 38, "refundable": "Partially Refundable"},
                {"code": "Flexi Plus", "fare": 4650, "available": 15, "refundable": "Zero Change Fee"},
            ]),
            "DEMO_AIR",
        ),
    ]
    conn.executemany(
        """
        INSERT INTO flights
        (airline_name, airline_code, flight_number, aircraft_model, cabin_baggage_kg, checkin_baggage_kg, classes_json, provider_source)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        flights_data,
    )
    flight_ids = [r["id"] for r in conn.execute("SELECT id FROM flights ORDER BY id").fetchall()]

    # Create schedules for today + next 6 days so searches immediately return live-looking demo schedules
    base_date = date.today()
    bus_templates = [
        (("bus", "HYD", "BLR"), bus_ids[0], "21:30", "06:00", 510, 1299.0, ["Miyapur X Road", "Gachibowli Circle", "Lakdikapul"], ["Hebbal Ring Road", "Majestic Terminal", "Silk Board"], "Volvo 9600 Multi-Axle AC Sleeper"),
        (("bus", "HYD", "BLR"), bus_ids[1], "22:15", "06:45", 510, 1080.0, ["Kukatpally Housing Board", "Ameerpet", "Shamshabad"], ["Yelahanka", "Anand Rao Circle", "Electronic City"], "Scania Metrolink AC Seater/Sleeper"),
        (("bus", "BLR", "GOI"), bus_ids[3], "20:00", "06:30", 630, 1450.0, ["Majestic", "Yeshwanthpur", "Nelamangala"], ["Madgaon", "Panjim Bus Stand", "Mapusa"], "Volvo B11R Executive Lounge"),
        (("bus", "MUM", "PNQ"), bus_ids[2], "07:30", "11:00", 210, 520.0, ["Dadar TT", "Sion Circle", "Vashi Plaza"], ["Wakad Bridge", "Shivajinagar", "Swargate"], "BharatBenz AC Sleeper 2+1"),
        (("bus", "DEL", "JAI"), bus_ids[3], "06:45", "12:00", 315, 790.0, ["Kashmere Gate ISBT", "Dhaula Kuan", "IFFCO Chowk"], ["Narayan Singh Circle", "Sindhi Camp"], "Volvo B11R Executive Lounge"),
        (("bus", "DEL", "MAN"), bus_ids[4], "19:30", "07:30", 720, 1590.0, ["Majnu Ka Tilla", "Karnal Bypass"], ["Bhuntar", "Kullu", "Manali Private Stand"], "Volvo Semi-Sleeper Mountain Spec"),
        (("bus", "MAA", "BLR"), bus_ids[1], "22:45", "05:15", 390, 890.0, ["Koyambedu", "Guindy", "Sriperumbudur"], ["Hosur", "Electronic City", "Madiwala"], "Scania Metrolink AC Seater/Sleeper"),
    ]

    train_templates = [
        (("train", "NDLS", "MMCT"), train_ids[0], "16:55", "08:35", 940, 2015.0, ["New Delhi (NDLS) Platform 3"], ["Mumbai Central (MMCT)"]),
        (("train", "SC", "SBC"), train_ids[1], "19:05", "06:05", 660, 410.0, ["Secunderabad Jn (SC) Platform 1"], ["KSR Bengaluru (SBC)"]),
        (("train", "NDLS", "JP"), train_ids[2], "06:10", "10:40", 270, 945.0, ["New Delhi (NDLS) Platform 2"], ["Jaipur Jn (JP)"]),
        (("train", "SBC", "MAS"), train_ids[3], "07:50", "12:50", 300, 995.0, ["KSR Bengaluru (SBC) Platform 7"], ["MGR Chennai Central (MAS)"]),
        (("train", "CSMT", "MAO"), train_ids[4], "05:25", "14:05", 520, 1595.0, ["Mumbai CSMT Platform 14"], ["Madgaon Jn (MAO)"]),
    ]

    flight_templates = [
        (("flight", "DEL", "BOM"), flight_ids[0], "07:15", "09:25", 130, 5490.0, ["Indira Gandhi Intl (DEL) T3"], ["Chhatrapati Shivaji Intl (BOM) T2"]),
        (("flight", "DEL", "BOM"), flight_ids[1], "18:40", "20:55", 135, 6250.0, ["Indira Gandhi Intl (DEL) T3"], ["Chhatrapati Shivaji Intl (BOM) T2"]),
        (("flight", "BLR", "DEL"), flight_ids[1], "09:10", "11:55", 165, 6250.0, ["Kempegowda Intl (BLR) T2"], ["Indira Gandhi Intl (DEL) T3"]),
        (("flight", "HYD", "GOI"), flight_ids[2], "11:30", "12:50", 80, 4180.0, ["Rajiv Gandhi Intl (HYD) T1"], ["Manohar Intl (GOX)"]),
        (("flight", "BOM", "BLR"), flight_ids[3], "14:20", "16:05", 105, 4690.0, ["Chhatrapati Shivaji Intl (BOM) T1"], ["Kempegowda Intl (BLR) T1"]),
        (("flight", "DEL", "JAI"), flight_ids[4], "08:05", "09:05", 60, 3490.0, ["Indira Gandhi Intl (DEL) T1"], ["Jaipur Intl (JAI) T2"]),
    ]

    for day_offset in range(0, 7):
        jdate = (base_date + timedelta(days=day_offset)).isoformat()

        for rkey, vid, dep, arr, dur, fare, bpts, dpts, btype in bus_templates:
            cur = conn.execute(
                """
                INSERT INTO schedules
                (route_id, mode, vehicle_id, journey_date, departure_time, arrival_time, duration_mins,
                 base_fare, available_seats, boarding_points_json, dropping_points_json, provider_mode, provider_name)
                VALUES (?, 'bus', ?, ?, ?, ?, ?, ?, 28, ?, ?, 'DEMO', 'TripSphere Demo Bus Provider')
                """,
                (route_lookup[rkey], vid, jdate, dep, arr, dur, fare, json.dumps(bpts), json.dumps(dpts)),
            )
            _generate_bus_seats(conn, cur.lastrowid, fare, btype)

        for rkey, vid, dep, arr, dur, fare, bpts, dpts in train_templates:
            conn.execute(
                """
                INSERT INTO schedules
                (route_id, mode, vehicle_id, journey_date, departure_time, arrival_time, duration_mins,
                 base_fare, available_seats, boarding_points_json, dropping_points_json, provider_mode, provider_name)
                VALUES (?, 'train', ?, ?, ?, ?, ?, ?, 86, ?, ?, 'DEMO', 'TripSphere Demo Rail Provider')
                """,
                (route_lookup[rkey], vid, jdate, dep, arr, dur, fare, json.dumps(bpts), json.dumps(dpts)),
            )

        for rkey, vid, dep, arr, dur, fare, bpts, dpts in flight_templates:
            conn.execute(
                """
                INSERT INTO schedules
                (route_id, mode, vehicle_id, journey_date, departure_time, arrival_time, duration_mins,
                 base_fare, available_seats, boarding_points_json, dropping_points_json, provider_mode, provider_name)
                VALUES (?, 'flight', ?, ?, ?, ?, ?, ?, 42, ?, ?, 'DEMO', 'TripSphere Demo Air Provider')
                """,
                (route_lookup[rkey], vid, jdate, dep, arr, dur, fare, json.dumps(bpts), json.dumps(dpts)),
            )

    # Seed initial provider status log entries (no secrets!)
    for pname, ep in [
        ("AbhiBus Partner API", "/v1/bus/search"),
        ("Authorized Railway API", "/v1/rail/availability"),
        ("Authorized Flight GDS API", "/v1/flights/offers"),
        ("Payment Sandbox Gateway", "/v1/sandbox/verify"),
        ("Google Maps Distance API", "/v1/maps/directions"),
        ("Transactional Email API", "/v1/mail/send"),
    ]:
        conn.execute(
            """
            INSERT INTO api_logs (provider_name, endpoint, request_mode, http_status, latency_ms, success, message)
            VALUES (?, ?, 'DEMO', 200, 18, 1, 'Initialized in clearly labeled DEMO fallback mode (no live credentials configured)')
            """,
            (pname, ep),
        )
