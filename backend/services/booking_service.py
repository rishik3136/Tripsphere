"""Transactional Booking, Double-Booking Seat Prevention, Sandbox Payment Verification & Refunds."""

from __future__ import annotations

import json
import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from backend.authentication.security import AuthError, ValidationError, validate_email, validate_mobile
from backend.database import db_transaction
from backend.integrations.providers import (
    bus_provider,
    email_provider,
    flight_provider,
    payment_provider,
    train_provider,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def create_booking(
    user_id: int,
    role: str,
    payload: Dict[str, Any],
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Atomically reserve seats/inventory inside a BEGIN IMMEDIATE transaction.

    Prevents double-booking of the same bus seat via conditional SQL UPDATE + unique seat constraints.
    Booking starts in PENDING_PAYMENT and is NEVER marked CONFIRMED/PAID until payment gateway verifies.
    """
    schedule_id = int(payload.get("schedule_id") or 0)
    if schedule_id <= 0:
        raise ValidationError("A valid schedule_id is required.")

    passengers = payload.get("passengers") or []
    if not isinstance(passengers, list) or len(passengers) == 0 or len(passengers) > 6:
        raise ValidationError("Provide between 1 and 6 passengers.")

    contact_email = validate_email(payload.get("contact_email") or "")
    contact_phone = validate_mobile(payload.get("contact_phone") or "")
    travel_class = str(payload.get("travel_class") or "Standard").strip()[:40]
    boarding_point = str(payload.get("boarding_point") or "").strip()[:160]
    dropping_point = str(payload.get("dropping_point") or "").strip()[:160]
    return_date = str(payload.get("return_date") or "").strip()[:16] or None
    seat_ids = [int(sid) for sid in (payload.get("seat_ids") or []) if str(sid).isdigit()]

    for idx, p in enumerate(passengers, 1):
        name = str(p.get("full_name") or "").strip()
        age = int(p.get("age") or 0)
        gender = str(p.get("gender") or "").strip()
        if len(name) < 2:
            raise ValidationError(f"Passenger #{idx} requires a valid full name.")
        if age < 1 or age > 115:
            raise ValidationError(f"Passenger #{idx} age must be between 1 and 115.")
        if gender not in ("Male", "Female", "Other", "Non-binary"):
            raise ValidationError(f"Passenger #{idx} gender must be Male, Female, Non-binary, or Other.")

    booking_ref = f"TS{datetime.now(timezone.utc).strftime('%y%m%d')}{secrets.token_hex(3).upper()}"

    with db_transaction(db_path, immediate=True) as conn:
        sched = conn.execute(
            """
            SELECT s.*, r.origin_code, r.origin_name, r.destination_code, r.destination_name
            FROM schedules s
            JOIN routes r ON s.route_id = r.id
            WHERE s.id = ?
            """,
            (schedule_id,),
        ).fetchone()
        if not sched:
            raise ValidationError("Selected schedule was not found.", 404)

        mode = sched["mode"]
        requested_date = str(payload.get("journey_date") or sched["journey_date"]).strip()[:16]
        bpoints = json.loads(sched["boarding_points_json"] or "[]")
        dpoints = json.loads(sched["dropping_points_json"] or "[]")
        if not boarding_point and bpoints:
            boarding_point = bpoints[0]
        if not dropping_point and dpoints:
            dropping_point = dpoints[0]

        locked_seats: List[Dict[str, Any]] = []
        subtotal = 0.0

        if mode == "bus":
            if len(seat_ids) != len(passengers):
                raise ValidationError("Select one bus seat for each passenger.")
            if len(set(seat_ids)) != len(seat_ids):
                raise ValidationError("Duplicate seat selections are not allowed.")

            placeholders = ",".join("?" for _ in seat_ids)
            seat_rows = conn.execute(
                f"SELECT * FROM seats WHERE schedule_id = ? AND id IN ({placeholders})",
                [schedule_id] + seat_ids,
            ).fetchall()
            if len(seat_rows) != len(seat_ids):
                raise ValidationError("One or more selected seats do not belong to this bus schedule.")

            for sr in seat_rows:
                if sr["is_booked"]:
                    raise ValidationError(
                        f"Seat {sr['seat_number']} is already booked. Please choose another seat.",
                        409,
                    )
                locked_seats.append({
                    "seat_id": sr["id"],
                    "seat_number": sr["seat_number"],
                    "seat_class": sr["seat_class"],
                    "fare": float(sr["fare"]),
                })
                subtotal += float(sr["fare"])
        else:
            # Train or Flight class fare lookup
            unit_fare = float(sched["base_fare"])
            if mode == "train":
                veh = conn.execute("SELECT classes_json FROM trains WHERE id = ?", (sched["vehicle_id"],)).fetchone()
            else:
                veh = conn.execute("SELECT classes_json FROM flights WHERE id = ?", (sched["vehicle_id"],)).fetchone()
            classes = json.loads(veh["classes_json"] or "[]") if veh else []
            matched = next((c for c in classes if c.get("code", "").lower() == travel_class.lower()), None)
            if matched:
                unit_fare = float(matched["fare"])
                travel_class = matched["code"]
            elif classes:
                unit_fare = float(classes[0]["fare"])
                travel_class = classes[0]["code"]

            if int(sched["available_seats"]) < len(passengers):
                raise ValidationError("Not enough seats remaining on this schedule.", 409)

            multiplier = 2 if (mode == "flight" and return_date) else 1
            subtotal = round(unit_fare * len(passengers) * multiplier, 2)

        taxes = round(subtotal * 0.05 + 49.0, 2)
        total_fare = round(subtotal + taxes, 2)

        cur = conn.execute(
            """
            INSERT INTO bookings
            (booking_reference, user_id, schedule_id, mode, travel_class, journey_date, return_date,
             boarding_point, dropping_point, passenger_count, subtotal_fare, taxes_and_fees, total_fare,
             currency, booking_status, payment_status, provider_mode, contact_email, contact_phone)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_PAYMENT', 'PENDING', ?, ?, ?)
            """,
            (
                booking_ref,
                user_id,
                schedule_id,
                mode,
                travel_class,
                requested_date,
                return_date,
                boarding_point,
                dropping_point,
                len(passengers),
                subtotal,
                taxes,
                total_fare,
                sched["currency"],
                sched["provider_mode"],
                contact_email,
                contact_phone,
            ),
        )
        booking_id = cur.lastrowid

        if mode == "bus":
            for idx, seat in enumerate(locked_seats):
                upd = conn.execute(
                    """
                    UPDATE seats
                    SET is_booked = 1, locked_by_booking_id = ?
                    WHERE id = ? AND is_booked = 0
                    """,
                    (booking_id, seat["seat_id"]),
                )
                if upd.rowcount != 1:
                    raise ValidationError(
                        f"Seat {seat['seat_number']} was just reserved by another traveler.",
                        409,
                    )
                conn.execute(
                    """
                    INSERT INTO booking_items (booking_id, seat_id, seat_number, travel_class, item_fare, status)
                    VALUES (?, ?, ?, ?, ?, 'LOCKED_PENDING_PAYMENT')
                    """,
                    (booking_id, seat["seat_id"], seat["seat_number"], seat["seat_class"], seat["fare"]),
                )
                p = passengers[idx]
                conn.execute(
                    """
                    INSERT INTO passengers (booking_id, full_name, age, gender, seat_number, id_type, id_last4)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        booking_id,
                        str(p["full_name"]).strip()[:120],
                        int(p["age"]),
                        str(p["gender"]).strip()[:20],
                        seat["seat_number"],
                        str(p.get("id_type") or "Government ID")[:40],
                        str(p.get("id_last4") or "")[:16],
                    ),
                )

            conn.execute(
                """
                UPDATE schedules
                SET available_seats = (SELECT COUNT(*) FROM seats WHERE schedule_id = ? AND is_booked = 0)
                WHERE id = ?
                """,
                (schedule_id, schedule_id),
            )
        else:
            upd = conn.execute(
                "UPDATE schedules SET available_seats = available_seats - ? WHERE id = ? AND available_seats >= ?",
                (len(passengers), schedule_id, len(passengers)),
            )
            if upd.rowcount != 1:
                raise ValidationError("Requested capacity is no longer available.", 409)

            per_pax_fare = round(subtotal / len(passengers), 2)
            for idx, p in enumerate(passengers):
                prefix = "B" if mode == "train" else "A"
                assigned = f"{travel_class[:2].upper()}-{prefix}{10 + idx}"
                conn.execute(
                    """
                    INSERT INTO booking_items (booking_id, seat_id, seat_number, travel_class, item_fare, status)
                    VALUES (?, NULL, ?, ?, ?, 'LOCKED_PENDING_PAYMENT')
                    """,
                    (booking_id, assigned, travel_class, per_pax_fare),
                )
                conn.execute(
                    """
                    INSERT INTO passengers (booking_id, full_name, age, gender, seat_number, id_type, id_last4)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        booking_id,
                        str(p["full_name"]).strip()[:120],
                        int(p["age"]),
                        str(p["gender"]).strip()[:20],
                        assigned,
                        str(p.get("id_type") or "Government ID")[:40],
                        str(p.get("id_last4") or "")[:16],
                    ),
                )

        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, ?, 'BOOKING_CREATED', 'bookings', ?, ?, ?)
            """,
            (user_id, role, str(booking_id), f"Created {mode} booking {booking_ref} (PENDING_PAYMENT)", ip_address),
        )

    return get_booking_detail(booking_id, user_id, role, db_path)


def initiate_payment(
    booking_id: int,
    user_id: int,
    role: str,
    payment_method: str = "SANDBOX_UPI_LINK",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    allowed_methods = {"SANDBOX_UPI_LINK", "SANDBOX_CARD_TOKEN", "SANDBOX_NETBANKING"}
    method = payment_method if payment_method in allowed_methods else "SANDBOX_UPI_LINK"

    with db_transaction(db_path, immediate=True) as conn:
        b = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not b:
            raise ValidationError("Booking not found.", 404)
        if b["user_id"] != user_id and role != "admin":
            raise AuthError("You do not have permission to pay for this booking.", 403)
        if b["payment_status"] == "VERIFIED":
            raise ValidationError("This booking has already been verified and paid.", 409)
        if b["booking_status"] == "CANCELLED":
            raise ValidationError("Cannot initiate payment for a cancelled booking.", 400)

        checkout = payment_provider.initiate_checkout(
            b["booking_reference"], float(b["total_fare"]), b["currency"], method, db_path
        )

        cur = conn.execute(
            """
            INSERT INTO payments
            (booking_id, user_id, transaction_ref, gateway_name, payment_method, amount, currency, status, gateway_signature)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'INITIATED', ?)
            """,
            (
                booking_id,
                user_id,
                checkout["transaction_ref"],
                checkout["gateway_name"],
                method,
                float(b["total_fare"]),
                b["currency"],
                checkout["gateway_signature"],
            ),
        )
        return {
            "payment_id": cur.lastrowid,
            "booking_id": booking_id,
            "booking_reference": b["booking_reference"],
            "transaction_ref": checkout["transaction_ref"],
            "gateway_name": checkout["gateway_name"],
            "gateway_signature": checkout["gateway_signature"],
            "amount": float(b["total_fare"]),
            "currency": b["currency"],
            "payment_method": method,
            "provider_mode": checkout["mode"],
            "demo_key_label": checkout.get("demo_key_label", "DEMO_PAYMENT_SANDBOX_KEY"),
            "status": "INITIATED",
            "security_note": "TripSphere Sandbox never requests or stores UPI PINs, OTPs, banking passwords, or raw card numbers.",
        }


def verify_payment(
    transaction_ref: str,
    gateway_signature: str,
    simulate_outcome: str,
    user_id: int,
    role: str,
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    """Verify sandbox payment outcome and confirm with travel provider before marking booking confirmed."""
    with db_transaction(db_path, immediate=True) as conn:
        pay = conn.execute(
            """
            SELECT p.*, b.booking_reference, b.mode, b.travel_class, b.schedule_id, b.passenger_count,
                   b.contact_email, b.provider_mode AS booking_provider_mode, s.vehicle_id
            FROM payments p
            JOIN bookings b ON p.booking_id = b.id
            JOIN schedules s ON b.schedule_id = s.id
            WHERE p.transaction_ref = ?
            """,
            (transaction_ref,),
        ).fetchone()
        if not pay:
            raise ValidationError("Payment transaction reference not found.", 404)
        if pay["user_id"] != user_id and role != "admin":
            raise AuthError("Unauthorized payment verification attempt.", 403)
        if pay["status"] == "VERIFIED":
            return {
                "verified": True,
                "payment_status": "VERIFIED",
                "booking": _fetch_booking_row_detail(conn, pay["booking_id"]),
                "provider_notice": "Payment already verified.",
            }

        verdict = payment_provider.verify_payment(
            transaction_ref=pay["transaction_ref"],
            booking_ref=pay["booking_reference"],
            amount=float(pay["amount"]),
            currency=pay["currency"],
            provided_signature=gateway_signature,
            simulate_outcome=simulate_outcome,
            db_path=db_path,
        )

        now_iso = _utc_now_iso()
        if not verdict["verified"]:
            conn.execute(
                "UPDATE payments SET status = 'FAILED', failure_reason = ? WHERE id = ?",
                (verdict["reason"], pay["id"]),
            )
            conn.execute(
                """
                UPDATE bookings
                SET booking_status = 'PAYMENT_FAILED', payment_status = 'FAILED', updated_at = ?
                WHERE id = ?
                """,
                (now_iso, pay["booking_id"]),
            )
            _release_booking_inventory(conn, pay["booking_id"], pay["schedule_id"], pay["mode"], pay["passenger_count"])
            conn.execute(
                """
                INSERT INTO notifications (user_id, title, message, category)
                VALUES (?, ?, ?, 'payment')
                """,
                (
                    pay["user_id"],
                    f"Payment failed for {pay['booking_reference']}",
                    f"{verdict['reason']} Held seats have been released.",
                ),
            )
            conn.execute(
                """
                INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
                VALUES (?, ?, 'PAYMENT_FAILED', 'payments', ?, ?, ?)
                """,
                (user_id, role, str(pay["id"]), f"Payment {transaction_ref} failed; inventory released", ip_address),
            )
            return {
                "verified": False,
                "payment_status": "FAILED",
                "reason": verdict["reason"],
                "booking": _fetch_booking_row_detail(conn, pay["booking_id"]),
            }

        # Payment verified -> Confirm with respective travel provider (separate operation for flights/rail/bus)
        if pay["mode"] == "bus":
            seat_nums = [
                r["seat_number"]
                for r in conn.execute("SELECT seat_number FROM booking_items WHERE booking_id = ?", (pay["booking_id"],)).fetchall()
            ]
            prov_res = bus_provider.confirm_partner_reservation(pay["booking_reference"], seat_nums, db_path)
        elif pay["mode"] == "train":
            tr = conn.execute("SELECT train_number FROM trains WHERE id = ?", (pay["vehicle_id"],)).fetchone()
            prov_res = train_provider.confirm_rail_reservation(
                pay["booking_reference"], tr["train_number"] if tr else "DEMO", pay["travel_class"], db_path
            )
        else:
            fl = conn.execute("SELECT flight_number FROM flights WHERE id = ?", (pay["vehicle_id"],)).fetchone()
            prov_res = flight_provider.price_and_confirm_offer(
                pay["booking_reference"], fl["flight_number"] if fl else "DEMO", pay["travel_class"], db_path
            )

        final_status = "DEMO_CONFIRMED" if prov_res["mode"] == "DEMO" else "CONFIRMED"

        conn.execute(
            "UPDATE payments SET status = 'VERIFIED', verified_at = ? WHERE id = ?",
            (now_iso, pay["id"]),
        )
        conn.execute(
            """
            UPDATE bookings
            SET booking_status = ?, payment_status = 'VERIFIED', provider_booking_ref = ?, updated_at = ?
            WHERE id = ?
            """,
            (final_status, prov_res["provider_ref"], now_iso, pay["booking_id"]),
        )
        conn.execute(
            "UPDATE booking_items SET status = ? WHERE booking_id = ?",
            (final_status, pay["booking_id"]),
        )
        conn.execute(
            """
            INSERT INTO notifications (user_id, title, message, category)
            VALUES (?, ?, ?, 'booking')
            """,
            (
                pay["user_id"],
                f"Booking {final_status}: {pay['booking_reference']}",
                f"Payment {transaction_ref} verified. {prov_res['notice']}",
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, ?, 'PAYMENT_VERIFIED', 'bookings', ?, ?, ?)
            """,
            (
                user_id,
                role,
                str(pay["booking_id"]),
                f"Verified payment {transaction_ref} -> {final_status} ({prov_res['provider_ref']})",
                ip_address,
            ),
        )
        booking_detail = _fetch_booking_row_detail(conn, pay["booking_id"])

    email_provider.send_email(
        booking_detail["contact_email"],
        f"TripSphere E-Ticket {booking_detail['booking_reference']}",
        prov_res["notice"],
        db_path,
    )

    return {
        "verified": True,
        "payment_status": "VERIFIED",
        "provider_notice": prov_res["notice"],
        "booking": booking_detail,
    }


def _release_booking_inventory(conn: Any, booking_id: int, schedule_id: int, mode: str, pax_count: int) -> None:
    if mode == "bus":
        conn.execute(
            "UPDATE seats SET is_booked = 0, locked_by_booking_id = NULL WHERE locked_by_booking_id = ?",
            (booking_id,),
        )
        conn.execute(
            """
            UPDATE schedules
            SET available_seats = (SELECT COUNT(*) FROM seats WHERE schedule_id = ? AND is_booked = 0)
            WHERE id = ?
            """,
            (schedule_id, schedule_id),
        )
    else:
        conn.execute(
            "UPDATE schedules SET available_seats = available_seats + ? WHERE id = ?",
            (pax_count, schedule_id),
        )
    conn.execute("UPDATE booking_items SET status = 'RELEASED' WHERE booking_id = ?", (booking_id,))


def cancel_booking(
    booking_id: int,
    user_id: int,
    role: str,
    reason: str = "Travel plan changed",
    ip_address: str = "127.0.0.1",
    db_path: Optional[str] = None,
) -> Dict[str, Any]:
    clean_reason = (reason or "Travel plan changed").strip()[:240]

    with db_transaction(db_path, immediate=True) as conn:
        b = conn.execute("SELECT * FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if not b:
            raise ValidationError("Booking not found.", 404)
        if b["user_id"] != user_id and role != "admin":
            raise AuthError("You do not have permission to cancel this booking.", 403)
        if b["booking_status"] == "CANCELLED":
            raise ValidationError("Booking is already cancelled.", 409)

        was_paid = b["payment_status"] == "VERIFIED"
        cancellation_fee = round(float(b["total_fare"]) * 0.15, 2) if was_paid else 0.0
        refundable_amount = round(max(0.0, float(b["total_fare"]) - cancellation_fee), 2) if was_paid else 0.0

        now_iso = _utc_now_iso()
        conn.execute(
            "UPDATE bookings SET booking_status = 'CANCELLED', updated_at = ? WHERE id = ?",
            (now_iso, booking_id),
        )
        if b["booking_status"] != "PAYMENT_FAILED":
            _release_booking_inventory(conn, booking_id, b["schedule_id"], b["mode"], b["passenger_count"])

        cur_c = conn.execute(
            """
            INSERT INTO cancellations (booking_id, user_id, reason, cancellation_fee, refundable_amount, status)
            VALUES (?, ?, ?, ?, ?, 'APPROVED')
            """,
            (booking_id, user_id, clean_reason, cancellation_fee, refundable_amount),
        )
        cancellation_id = cur_c.lastrowid

        refund_ref = None
        if was_paid and refundable_amount > 0:
            pay = conn.execute(
                "SELECT id FROM payments WHERE booking_id = ? AND status = 'VERIFIED' ORDER BY id DESC LIMIT 1",
                (booking_id,),
            ).fetchone()
            refund_ref = f"TS-REF-{secrets.token_hex(4).upper()}"
            conn.execute(
                """
                INSERT INTO refunds (cancellation_id, payment_id, refund_ref, amount, currency, status)
                VALUES (?, ?, ?, ?, ?, 'PROCESSED_SANDBOX')
                """,
                (cancellation_id, pay["id"] if pay else None, refund_ref, refundable_amount, b["currency"]),
            )
            conn.execute("UPDATE bookings SET payment_status = 'REFUNDED' WHERE id = ?", (booking_id,))

        conn.execute(
            """
            INSERT INTO notifications (user_id, title, message, category)
            VALUES (?, ?, ?, 'cancellation')
            """,
            (
                b["user_id"],
                f"Booking Cancelled: {b['booking_reference']}",
                (
                    f"Refund {refund_ref} of {b['currency']} {refundable_amount:.2f} initiated (after 15% cancellation fee)."
                    if refund_ref
                    else "Unpaid reservation cancelled and seats released."
                ),
            ),
        )
        conn.execute(
            """
            INSERT INTO audit_logs (actor_user_id, actor_role, action, entity_type, entity_id, details, ip_address)
            VALUES (?, ?, 'BOOKING_CANCELLED', 'bookings', ?, ?, ?)
            """,
            (user_id, role, str(booking_id), f"Cancelled {b['booking_reference']} ({clean_reason})", ip_address),
        )
        detail = _fetch_booking_row_detail(conn, booking_id)

    return {
        "message": "Booking cancelled and seats released.",
        "cancellation_fee": cancellation_fee,
        "refundable_amount": refundable_amount,
        "refund_ref": refund_ref,
        "booking": detail,
    }


def _fetch_booking_row_detail(conn: Any, booking_id: int) -> Dict[str, Any]:
    b = conn.execute(
        """
        SELECT b.*, s.departure_time, s.arrival_time, s.duration_mins, s.vehicle_id, s.provider_name,
               r.origin_code, r.origin_name, r.destination_code, r.destination_name
        FROM bookings b
        JOIN schedules s ON b.schedule_id = s.id
        JOIN routes r ON s.route_id = r.id
        WHERE b.id = ?
        """,
        (booking_id,),
    ).fetchone()
    if not b:
        raise ValidationError("Booking not found.", 404)

    carrier_title = b["provider_name"]
    if b["mode"] == "bus":
        v = conn.execute("SELECT operator_name, bus_type FROM buses WHERE id = ?", (b["vehicle_id"],)).fetchone()
        if v:
            carrier_title = f"{v['operator_name']} ({v['bus_type']})"
    elif b["mode"] == "train":
        v = conn.execute("SELECT train_number, train_name FROM trains WHERE id = ?", (b["vehicle_id"],)).fetchone()
        if v:
            carrier_title = f"{v['train_number']} · {v['train_name']}"
    else:
        v = conn.execute("SELECT airline_name, flight_number FROM flights WHERE id = ?", (b["vehicle_id"],)).fetchone()
        if v:
            carrier_title = f"{v['airline_name']} {v['flight_number']}"

    pax = [
        dict(r)
        for r in conn.execute(
            "SELECT id, full_name, age, gender, seat_number, id_type, id_last4 FROM passengers WHERE booking_id = ?",
            (booking_id,),
        ).fetchall()
    ]
    payments = [
        dict(r)
        for r in conn.execute(
            "SELECT id, transaction_ref, gateway_name, payment_method, amount, currency, status, failure_reason, verified_at, created_at FROM payments WHERE booking_id = ? ORDER BY id DESC",
            (booking_id,),
        ).fetchall()
    ]
    canc = conn.execute(
        """
        SELECT c.*, rf.refund_ref, rf.status AS refund_status, rf.amount AS refund_amount
        FROM cancellations c
        LEFT JOIN refunds rf ON rf.cancellation_id = c.id
        WHERE c.booking_id = ?
        """,
        (booking_id,),
    ).fetchone()

    return {
        "id": b["id"],
        "booking_reference": b["booking_reference"],
        "user_id": b["user_id"],
        "schedule_id": b["schedule_id"],
        "mode": b["mode"],
        "carrier_title": carrier_title,
        "origin_code": b["origin_code"],
        "origin_name": b["origin_name"],
        "destination_code": b["destination_code"],
        "destination_name": b["destination_name"],
        "journey_date": b["journey_date"],
        "return_date": b["return_date"],
        "departure_time": b["departure_time"],
        "arrival_time": b["arrival_time"],
        "travel_class": b["travel_class"],
        "boarding_point": b["boarding_point"],
        "dropping_point": b["dropping_point"],
        "passenger_count": b["passenger_count"],
        "subtotal_fare": float(b["subtotal_fare"]),
        "taxes_and_fees": float(b["taxes_and_fees"]),
        "total_fare": float(b["total_fare"]),
        "currency": b["currency"],
        "booking_status": b["booking_status"],
        "payment_status": b["payment_status"],
        "provider_mode": b["provider_mode"],
        "provider_booking_ref": b["provider_booking_ref"],
        "contact_email": b["contact_email"],
        "contact_phone": b["contact_phone"],
        "created_at": b["created_at"],
        "passengers": pax,
        "payments": payments,
        "cancellation": dict(canc) if canc else None,
    }


def get_booking_detail(booking_id: int, user_id: int, role: str, db_path: Optional[str] = None) -> Dict[str, Any]:
    with db_transaction(db_path) as conn:
        detail = _fetch_booking_row_detail(conn, booking_id)
        if detail["user_id"] != user_id and role != "admin":
            raise AuthError("You do not have access to this booking record.", 403)
        return detail


def list_user_bookings(user_id: int, db_path: Optional[str] = None) -> List[Dict[str, Any]]:
    with db_transaction(db_path) as conn:
        ids = [
            r["id"]
            for r in conn.execute(
                "SELECT id FROM bookings WHERE user_id = ? ORDER BY created_at DESC, id DESC",
                (user_id,),
            ).fetchall()
        ]
        return [_fetch_booking_row_detail(conn, bid) for bid in ids]
