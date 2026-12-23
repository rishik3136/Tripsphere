"""End-to-end integration tests for TripSphere Python Backend.

Run with: python3 -m unittest discover -s tests -v
"""

from __future__ import annotations

import os
import tempfile
import unittest

from backend.database import db_transaction, init_database
from backend.routers.api_dispatcher import dispatch_request


class TripSphereBackendTests(unittest.TestCase):
    def setUp(self) -> None:
        fd, self.db_path = tempfile.mkstemp(prefix="tripsphere_test_", suffix=".db")
        os.close(fd)
        init_database(self.db_path, force_reseed=True)

    def tearDown(self) -> None:
        for suffix in ("", "-wal", "-shm"):
            p = f"{self.db_path}{suffix}"
            if os.path.exists(p):
                os.remove(p)

    def _call(self, method: str, path: str, body=None, query=None, token=None):
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        return dispatch_request(
            method=method,
            path=path,
            query=query or {},
            headers=headers,
            body_json=body or {},
            db_path=self.db_path,
        )

    def test_01_all_20_normalized_tables_exist(self) -> None:
        expected = {
            "roles", "users", "user_profiles", "routes", "buses", "trains", "flights",
            "schedules", "seats", "bookings", "booking_items", "passengers", "payments",
            "cancellations", "refunds", "notifications", "search_history",
            "favourite_routes", "api_logs", "audit_logs",
        }
        with db_transaction(self.db_path) as conn:
            tables = {
                r["name"]
                for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
        self.assertTrue(expected.issubset(tables), f"Missing tables: {expected - tables}")

    def test_02_auth_rbac_and_token_revocation(self) -> None:
        # Register customer
        reg = self._call("POST", "/api/auth/register", {
            "full_name": "Ananya Rao",
            "email": "ananya@example.com",
            "mobile_number": "+919876543210",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
        })
        self.assertEqual(reg.status_code, 201)
        cust_token = reg.body["access_token"]
        self.assertEqual(reg.body["user"]["role"], "customer")

        # Customer must be blocked from admin dashboard
        forbidden = self._call("GET", "/api/admin/dashboard", token=cust_token)
        self.assertEqual(forbidden.status_code, 403)

        # Claim initial administrator
        adm = self._call("POST", "/api/auth/admin-bootstrap", {
            "full_name": "Platform Admin",
            "email": "admin@tripsphere.travel",
            "mobile_number": "+919000000001",
            "password": "AdminStrongPassword123!",
            "confirm_password": "AdminStrongPassword123!",
        })
        self.assertEqual(adm.status_code, 201)
        adm_token = adm.body["access_token"]

        # Second admin bootstrap must be rejected
        second_adm = self._call("POST", "/api/auth/admin-bootstrap", {
            "full_name": "Rogue Admin",
            "email": "rogue@example.com",
            "mobile_number": "+919000000002",
            "password": "AnotherPassword123!",
            "confirm_password": "AnotherPassword123!",
        })
        self.assertEqual(second_adm.status_code, 403)

        # Admin can access admin dashboard
        adm_dash = self._call("GET", "/api/admin/dashboard", token=adm_token)
        self.assertEqual(adm_dash.status_code, 200)
        self.assertEqual(adm_dash.body["kpis"]["total_users"], 2)

        # Logout revokes token
        out = self._call("POST", "/api/auth/logout", token=cust_token)
        self.assertEqual(out.status_code, 200)
        after_out = self._call("GET", "/api/auth/profile", token=cust_token)
        self.assertEqual(after_out.status_code, 401)

    def test_03_bus_seat_double_booking_payment_pdf_and_cancel(self) -> None:
        reg = self._call("POST", "/api/auth/register", {
            "full_name": "Vikram Nair",
            "email": "vikram@example.com",
            "mobile_number": "+919888777666",
            "password": "StrongPassword123!",
            "confirm_password": "StrongPassword123!",
        })
        token = reg.body["access_token"]

        # Search buses
        search = self._call("GET", "/api/buses/search", query={"origin": "Hyderabad", "destination": "Bengaluru"})
        self.assertEqual(search.status_code, 200)
        self.assertEqual(search.body["provider_mode"], "DEMO")
        self.assertGreater(search.body["count"], 0)
        sched_id = search.body["results"][0]["schedule_id"]

        # Fetch bus seat layout
        detail = self._call("GET", f"/api/buses/{sched_id}")
        self.assertEqual(detail.status_code, 200)
        free_seat = next(s for s in detail.body["seats"] if not s["is_booked"])

        # Book seat #1
        booking_payload = {
            "schedule_id": sched_id,
            "seat_ids": [free_seat["id"]],
            "contact_email": "vikram@example.com",
            "contact_phone": "+919888777666",
            "passengers": [{"full_name": "Vikram Nair", "age": 29, "gender": "Male"}],
        }
        b1 = self._call("POST", "/api/bookings", body=booking_payload, token=token)
        self.assertEqual(b1.status_code, 201)
        self.assertEqual(b1.body["booking_status"], "PENDING_PAYMENT")

        # Attempt double-booking the exact same seat -> MUST return 409 Conflict
        b_dup = self._call("POST", "/api/bookings", body=booking_payload, token=token)
        self.assertEqual(b_dup.status_code, 409)

        # Initiate & verify sandbox payment
        init_pay = self._call("POST", "/api/payments/initiate", {
            "booking_id": b1.body["id"],
            "payment_method": "SANDBOX_UPI_LINK",
        }, token=token)
        self.assertEqual(init_pay.status_code, 201)
        self.assertEqual(init_pay.body.get("demo_key_label"), "DEMO_PAYMENT_SANDBOX_KEY")

        ver = self._call("POST", "/api/payments/verify", {
            "transaction_ref": init_pay.body["transaction_ref"],
            "gateway_signature": init_pay.body["gateway_signature"],
            "simulate_outcome": "VERIFIED",
        }, token=token)
        self.assertEqual(ver.status_code, 200)
        self.assertTrue(ver.body["verified"])
        self.assertEqual(ver.body["booking"]["booking_status"], "DEMO_CONFIRMED")

        # Download generated PDF e-ticket
        pdf = self._call("GET", f"/api/bookings/{b1.body['id']}/ticket.pdf", token=token)
        self.assertEqual(pdf.status_code, 200)
        self.assertEqual(pdf.content_type, "application/pdf")
        self.assertTrue(pdf.to_bytes().startswith(b"%PDF-1.4"))

        # Cancel booking & verify seat released + refund issued
        canc = self._call("POST", f"/api/bookings/{b1.body['id']}/cancel", {"reason": "Rescheduled"}, token=token)
        self.assertEqual(canc.status_code, 200)
        self.assertIsNotNone(canc.body["refund_ref"])
        self.assertEqual(canc.body["booking"]["booking_status"], "CANCELLED")

        # Seat is available again after cancellation
        detail_after = self._call("GET", f"/api/buses/{sched_id}")
        seat_after = next(s for s in detail_after.body["seats"] if s["id"] == free_seat["id"])
        self.assertFalse(seat_after["is_booked"])

    def test_04_google_oauth_login_and_admin_isolation(self) -> None:
        # Customer Google OAuth login creates and verifies a customer account
        g_cust = self._call("POST", "/api/auth/google", {
            "email": "meera.google@gmail.com",
            "full_name": "Meera Iyer",
            "portal": "customer",
        })
        self.assertEqual(g_cust.status_code, 200)
        self.assertEqual(g_cust.body["user"]["role"], "customer")
        self.assertTrue(g_cust.body["user"]["is_email_verified"])
        self.assertTrue(g_cust.body["access_token"])

        # Customer email must NEVER be allowed to log into the admin portal via Google OAuth
        g_blocked = self._call("POST", "/api/auth/google", {
            "email": "meera.google@gmail.com",
            "full_name": "Meera Iyer",
            "portal": "admin",
        })
        self.assertEqual(g_blocked.status_code, 403)

        # Provision an admin first, then verify that exact admin email can use Google OAuth on admin portal
        adm = self._call("POST", "/api/auth/admin-bootstrap", {
            "full_name": "Ops Lead",
            "email": "ops.admin@tripsphere.travel",
            "mobile_number": "+919000000010",
            "password": "AdminStrongPassword123!",
            "confirm_password": "AdminStrongPassword123!",
        })
        self.assertEqual(adm.status_code, 201)

        g_admin = self._call("POST", "/api/auth/google", {
            "email": "ops.admin@tripsphere.travel",
            "full_name": "Ops Lead",
            "portal": "admin",
        })
        self.assertEqual(g_admin.status_code, 200)
        self.assertEqual(g_admin.body["user"]["role"], "admin")


if __name__ == "__main__":
    unittest.main()
