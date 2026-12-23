![TripSphere Logo](public/assets/aistudio/image_2f73dc07.png)

# 🌍 TripSphere — Unified Bus, Train & Flight Booking Platform

A full-stack travel booking web application powered by Python that lets you search and book buses, trains, and flights, select exact seats with real-time availability, verify payments securely, and download instant PDF e-tickets.

---

## ✨ Highlights

| 🚌 Travel Modes | 🗄️ Database | 🔌 API Integrations | 🎟️ E-Tickets |
| :--- | :--- | :--- | :--- |
| **Bus, Train & Flight** | **20 Normalized Tables** | **6 Independent Services** | **Instant PDF Passes** |
| Unified search, comparison & booking | Atomic locking prevents double-booking | Safe demo fallback & live API readiness | Generated on the Python backend |

---

## 🚀 Key Features

- 🔎 **Unified Multi-Mode Search:** Search, filter, and compare intercity **Bus**, **Train**, and **Flight** schedules from one clean interface with fare sorting and round-trip options.
- 💺 **Interactive 2-Deck Bus Seat Map:** Pick exact **Lower Deck** and **Upper Deck** seats or sleeper berths with real-time availability and database locking to prevent double-booking.
- 🚆 **Train & Flight Booking Modules:** Browse train classes (`1A`, `2A`, `3A`, Chair Car) and flight cabins with clear schedules, durations, fare comparisons, and baggage details.
- 🔐 **Customer & Admin Accounts:** Separate portals with JWT authentication, secure password hashing, email verification, password reset, logout revocation, and optional Google Sign-In.
- 💳 **Verified Sandbox Payments:** Bookings confirm only after verified payment approval, failed payments release seats immediately, and cancellations include refund tracking.
- 📄 **Instant PDF E-Tickets:** Download formatted boarding passes directly after booking or anytime from **My Bookings**.
- 📊 **Dashboards & Analytics:** Personalized Customer dashboard (upcoming trips, favorites, history, notifications) and Administrator command center with **Chart.js** charts, user/booking controls, schedule management, provider status, and audit logs.
- 🌓 **Light & Dark Mode:** Responsive layout built for desktop, tablet, and mobile screens.

> ℹ️ **Demo Mode Note:** Sample schedules are clearly marked **DEMO** until authorized partner API keys are configured.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Python 3.11, FastAPI & Uvicorn (with multi-threaded Python HTTP fallback) |
| **Database** | SQLite (local development) & MySQL-ready 20-table relational schema |
| **Authentication** | HS256 JWT tokens, `scrypt` / `bcrypt` password hashing, role-based access |
| **Frontend** | React, TypeScript, Tailwind CSS, Vite, Chart.js |
| **PDF Generation** | ReportLab (with pure-Python PDF 1.4 fallback) |
| **Integrations** | Bus, Train, Flight, Maps, Email & Payment Gateway provider modules |

---

## 🧭 How It Works

1. **Search a Journey:** Pick Bus, Train, or Flight, enter your origin, destination, date, and travelers.
2. **Compare & Pick Seats:** Review schedules in card or table view, then choose exact bus deck seats or train/flight classes.
3. **Sign In & Pay:** Log in as a customer (or with Google Sign-In), review your itemized fare, and verify payment in the sandbox.
4. **Download & Manage:** Grab your PDF e-ticket immediately or manage cancellations, refunds, and past trips in **My Bookings**.

---

## ⚡ Getting Started

1. **Copy the environment template:** `cp .env.example .env` (leave API keys blank to run in **DEMO** mode).
2. **Start the full app:** Run `npm install` followed by `npm run dev`, then open `http://localhost:3000`.
3. **Run Python backend standalone (optional):** Install `requirements.txt` in a virtual environment and start with `uvicorn backend.main:app --reload --port 8765`.
4. **Run tests:** Execute `python3 -m unittest discover -s tests -v`.

---

## 🔗 Main API Overview

| Group | Purpose |
| :--- | :--- |
| **Health & Catalog** | Server health checks, popular routes, and contact desk submissions |
| **Authentication** | Register, login, Google Sign-In, logout, profile updates, email verification, and password reset |
| **Search** | Dedicated search endpoints for buses, trains, and flights |
| **Bookings & Payments** | Seat-locked bookings, history, cancellations, PDF tickets, and sandbox payment initiation/verification |
| **Dashboards** | Customer insights, notifications, and admin analytics, user management, schedules, and API status |

---

## 🛡️ Security & Privacy

- All private API keys live in server-side environment variables and are never exposed in frontend code or logs.
- Payment checkout never asks for or stores UPI PINs, OTPs, banking passwords, or raw card numbers.
- Passwords are securely hashed, database queries are parameterized, and tokens are revoked server-side on logout.
- Demo schedules are clearly separated from live partner bookings.

---

## 👤 Links & Author

- **GitHub:** [rishik3136](https://github.com/rishik3136)
- **Live Project:** [https://trippsphere.netlify.app/](https://trippsphere.netlify.app/)

*⭐ If you find TripSphere helpful, feel free to star the repository on GitHub.*
