-- ============================================================================
-- TripSphere — Unified Bus, Train & Flight Booking Platform
-- Normalized Relational Database Schema (20 Core Tables)
-- Compatible with MySQL 8.0+ and SQLite 3.35+
-- ============================================================================

-- 1. roles
CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(32) NOT NULL UNIQUE,
    description VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. users
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role_id INTEGER NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    mobile_number VARCHAR(24) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_email_verified INTEGER NOT NULL DEFAULT 0,
    email_verification_token VARCHAR(128),
    password_reset_token VARCHAR(128),
    password_reset_expires TIMESTAMP,
    oauth_provider VARCHAR(32),
    last_login_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id)
);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

-- 3. user_profiles
CREATE TABLE IF NOT EXISTS user_profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE,
    date_of_birth VARCHAR(20),
    gender VARCHAR(20),
    city VARCHAR(80),
    state VARCHAR(80),
    country VARCHAR(80) DEFAULT 'India',
    preferred_mode VARCHAR(20) DEFAULT 'bus',
    emergency_contact VARCHAR(32),
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4. routes
CREATE TABLE IF NOT EXISTS routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('bus', 'train', 'flight')),
    origin_code VARCHAR(16) NOT NULL,
    origin_name VARCHAR(120) NOT NULL,
    destination_code VARCHAR(16) NOT NULL,
    destination_name VARCHAR(120) NOT NULL,
    distance_km INTEGER NOT NULL DEFAULT 0,
    typical_duration_mins INTEGER NOT NULL DEFAULT 60,
    is_popular INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(mode, origin_code, destination_code)
);
CREATE INDEX IF NOT EXISTS idx_routes_mode_origin_dest ON routes(mode, origin_name, destination_name);

-- 5. buses
CREATE TABLE IF NOT EXISTS buses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    operator_name VARCHAR(120) NOT NULL,
    bus_number VARCHAR(40) NOT NULL UNIQUE,
    bus_type VARCHAR(80) NOT NULL,
    total_seats INTEGER NOT NULL DEFAULT 28,
    amenities TEXT NOT NULL DEFAULT 'AC,Charging Point,Live GPS,Water Bottle',
    rating REAL NOT NULL DEFAULT 4.4,
    provider_source VARCHAR(32) NOT NULL DEFAULT 'DEMO_ABHIBUS',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. trains
CREATE TABLE IF NOT EXISTS trains (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    train_number VARCHAR(24) NOT NULL UNIQUE,
    train_name VARCHAR(140) NOT NULL,
    train_type VARCHAR(60) NOT NULL,
    classes_json TEXT NOT NULL,
    runs_on VARCHAR(60) NOT NULL DEFAULT 'Daily',
    pantry_available INTEGER NOT NULL DEFAULT 1,
    provider_source VARCHAR(32) NOT NULL DEFAULT 'DEMO_RAIL',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. flights
CREATE TABLE IF NOT EXISTS flights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    airline_name VARCHAR(100) NOT NULL,
    airline_code VARCHAR(10) NOT NULL,
    flight_number VARCHAR(24) NOT NULL UNIQUE,
    aircraft_model VARCHAR(60) NOT NULL,
    cabin_baggage_kg INTEGER NOT NULL DEFAULT 7,
    checkin_baggage_kg INTEGER NOT NULL DEFAULT 15,
    classes_json TEXT NOT NULL,
    provider_source VARCHAR(32) NOT NULL DEFAULT 'DEMO_AIR',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 8. schedules
CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    route_id INTEGER NOT NULL,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('bus', 'train', 'flight')),
    vehicle_id INTEGER NOT NULL,
    journey_date VARCHAR(16) NOT NULL,
    departure_time VARCHAR(16) NOT NULL,
    arrival_time VARCHAR(16) NOT NULL,
    duration_mins INTEGER NOT NULL,
    base_fare REAL NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    available_seats INTEGER NOT NULL DEFAULT 28,
    boarding_points_json TEXT NOT NULL DEFAULT '[]',
    dropping_points_json TEXT NOT NULL DEFAULT '[]',
    provider_mode VARCHAR(16) NOT NULL DEFAULT 'DEMO' CHECK (provider_mode IN ('DEMO', 'LIVE')),
    provider_name VARCHAR(64) NOT NULL DEFAULT 'TripSphere Demo Provider',
    status VARCHAR(24) NOT NULL DEFAULT 'SCHEDULED',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (route_id) REFERENCES routes(id)
);
CREATE INDEX IF NOT EXISTS idx_schedules_lookup ON schedules(mode, route_id, journey_date);

-- 9. seats
CREATE TABLE IF NOT EXISTS seats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    schedule_id INTEGER NOT NULL,
    seat_number VARCHAR(16) NOT NULL,
    seat_class VARCHAR(32) NOT NULL DEFAULT 'Standard',
    deck VARCHAR(16) NOT NULL DEFAULT 'lower',
    row_num INTEGER NOT NULL DEFAULT 1,
    col_num INTEGER NOT NULL DEFAULT 1,
    fare REAL NOT NULL,
    is_booked INTEGER NOT NULL DEFAULT 0,
    locked_by_booking_id INTEGER,
    FOREIGN KEY (schedule_id) REFERENCES schedules(id) ON DELETE CASCADE,
    UNIQUE(schedule_id, seat_number)
);
CREATE INDEX IF NOT EXISTS idx_seats_schedule ON seats(schedule_id, is_booked);

-- 10. bookings
CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_reference VARCHAR(32) NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    schedule_id INTEGER NOT NULL,
    mode VARCHAR(16) NOT NULL CHECK (mode IN ('bus', 'train', 'flight')),
    travel_class VARCHAR(40) NOT NULL DEFAULT 'Standard',
    journey_date VARCHAR(16) NOT NULL,
    return_date VARCHAR(16),
    boarding_point VARCHAR(160),
    dropping_point VARCHAR(160),
    passenger_count INTEGER NOT NULL DEFAULT 1,
    subtotal_fare REAL NOT NULL,
    taxes_and_fees REAL NOT NULL DEFAULT 0,
    total_fare REAL NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    booking_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_PAYMENT',
    payment_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    provider_mode VARCHAR(16) NOT NULL DEFAULT 'DEMO',
    provider_booking_ref VARCHAR(64),
    contact_email VARCHAR(160) NOT NULL,
    contact_phone VARCHAR(24) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (schedule_id) REFERENCES schedules(id)
);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_ref ON bookings(booking_reference);

-- 11. booking_items
CREATE TABLE IF NOT EXISTS booking_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    seat_id INTEGER,
    seat_number VARCHAR(16),
    travel_class VARCHAR(40) NOT NULL DEFAULT 'Standard',
    item_fare REAL NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'RESERVED',
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    FOREIGN KEY (seat_id) REFERENCES seats(id)
);

-- 12. passengers
CREATE TABLE IF NOT EXISTS passengers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    age INTEGER NOT NULL,
    gender VARCHAR(20) NOT NULL,
    seat_number VARCHAR(16),
    id_type VARCHAR(40) DEFAULT 'Government ID',
    id_last4 VARCHAR(16),
    FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
);

-- 13. payments
CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    transaction_ref VARCHAR(64) NOT NULL UNIQUE,
    gateway_name VARCHAR(64) NOT NULL DEFAULT 'TripSphere Sandbox Gateway',
    payment_method VARCHAR(40) NOT NULL DEFAULT 'SANDBOX_CHECKOUT',
    amount REAL NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    status VARCHAR(32) NOT NULL DEFAULT 'INITIATED',
    gateway_signature VARCHAR(128),
    failure_reason VARCHAR(255),
    verified_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);
CREATE INDEX IF NOT EXISTS idx_payments_ref ON payments(transaction_ref);

-- 14. cancellations
CREATE TABLE IF NOT EXISTS cancellations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    booking_id INTEGER NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    reason VARCHAR(255) NOT NULL,
    cancellation_fee REAL NOT NULL DEFAULT 0,
    refundable_amount REAL NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'APPROVED',
    cancelled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 15. refunds
CREATE TABLE IF NOT EXISTS refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cancellation_id INTEGER NOT NULL,
    payment_id INTEGER,
    refund_ref VARCHAR(64) NOT NULL UNIQUE,
    amount REAL NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    status VARCHAR(32) NOT NULL DEFAULT 'PROCESSED_SANDBOX',
    processed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cancellation_id) REFERENCES cancellations(id),
    FOREIGN KEY (payment_id) REFERENCES payments(id)
);

-- 16. notifications
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    category VARCHAR(32) NOT NULL DEFAULT 'booking',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);

-- 17. search_history
CREATE TABLE IF NOT EXISTS search_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    mode VARCHAR(16) NOT NULL,
    origin VARCHAR(120) NOT NULL,
    destination VARCHAR(120) NOT NULL,
    journey_date VARCHAR(16) NOT NULL,
    passengers INTEGER NOT NULL DEFAULT 1,
    results_count INTEGER NOT NULL DEFAULT 0,
    searched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

-- 18. favourite_routes
CREATE TABLE IF NOT EXISTS favourite_routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    route_id INTEGER NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE CASCADE,
    UNIQUE(user_id, route_id)
);

-- 19. api_logs
CREATE TABLE IF NOT EXISTS api_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider_name VARCHAR(64) NOT NULL,
    endpoint VARCHAR(160) NOT NULL,
    request_mode VARCHAR(16) NOT NULL DEFAULT 'DEMO',
    http_status INTEGER NOT NULL DEFAULT 200,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    success INTEGER NOT NULL DEFAULT 1,
    message VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_api_logs_provider ON api_logs(provider_name, created_at);

-- 20. audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_role VARCHAR(32) NOT NULL DEFAULT 'system',
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64),
    details TEXT,
    ip_address VARCHAR(64),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
