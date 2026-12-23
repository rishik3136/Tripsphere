export type TransportMode = 'bus' | 'train' | 'flight';

export type AppView =
  | 'home'
  | 'bus'
  | 'train'
  | 'flight'
  | 'my-bookings'
  | 'dashboard'
  | 'profile'
  | 'admin'
  | 'admin-login'
  | 'login'
  | 'register'
  | 'about'
  | 'contact';

export interface UserProfileData {
  date_of_birth: string;
  gender: string;
  city: string;
  state: string;
  country: string;
  preferred_mode: TransportMode;
  emergency_contact: string;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  mobile_number: string;
  role: 'customer' | 'admin';
  is_active: boolean;
  is_email_verified: boolean;
  created_at: string;
  last_login_at?: string | null;
  profile?: UserProfileData;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_at: number;
  user: User;
  email_verification_token_sandbox?: string;
}

export interface AdminBootstrapStatus {
  admin_exists: boolean;
  bootstrap_open: boolean;
  passcode_configured: boolean;
}

export interface PopularRoute {
  id: number;
  mode: TransportMode;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  distance_km: number;
  duration_label: string;
  min_fare: number;
  is_popular: boolean;
}

export interface LocationOption {
  code: string;
  name: string;
}

export interface TravelClassOption {
  code: string;
  name?: string;
  fare: number;
  available: number;
  status?: string;
  refundable?: string;
}

export interface BusSeat {
  id: number;
  seat_number: string;
  seat_class: string;
  deck: 'lower' | 'upper';
  row_num: number;
  col_num: number;
  fare: number;
  is_booked: boolean;
}

export interface ScheduleItem {
  schedule_id: number;
  route_id: number;
  mode: TransportMode;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  distance_km: number;
  journey_date: string;
  departure_time: string;
  arrival_time: string;
  duration_mins: number;
  duration_label: string;
  base_fare: number;
  currency: string;
  available_seats: number;
  boarding_points: string[];
  dropping_points: string[];
  provider_mode: 'DEMO' | 'LIVE';
  provider_name: string;
  carrier_title: string;
  vehicle_code?: string;
  bus_type?: string;
  total_seats?: number;
  amenities?: string[];
  rating?: number;
  train_number?: string;
  train_name?: string;
  train_type?: string;
  runs_on?: string;
  pantry_available?: boolean;
  airline_name?: string;
  airline_code?: string;
  flight_number?: string;
  aircraft_model?: string;
  cabin_baggage_kg?: number;
  checkin_baggage_kg?: number;
  classes?: TravelClassOption[];
  seats?: BusSeat[];
}

export interface SearchResponse {
  mode: TransportMode;
  provider_mode: 'DEMO' | 'LIVE';
  provider_name: string;
  disclaimer: string;
  query: {
    origin: string;
    destination: string;
    journey_date: string;
    passengers: number;
  };
  count: number;
  results: ScheduleItem[];
}

export interface PassengerRecord {
  id?: number;
  full_name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Non-binary' | 'Other';
  seat_number?: string;
  id_type?: string;
  id_last4?: string;
}

export interface PaymentRecord {
  id: number;
  transaction_ref: string;
  gateway_name: string;
  payment_method: string;
  amount: number;
  currency: string;
  status: string;
  failure_reason?: string | null;
  verified_at?: string | null;
  created_at: string;
  booking_reference?: string;
  mode?: TransportMode;
}

export interface BookingDetail {
  id: number;
  booking_reference: string;
  user_id: number;
  schedule_id: number;
  mode: TransportMode;
  carrier_title: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  journey_date: string;
  return_date?: string | null;
  departure_time: string;
  arrival_time: string;
  travel_class: string;
  boarding_point: string;
  dropping_point: string;
  passenger_count: number;
  subtotal_fare: number;
  taxes_and_fees: number;
  total_fare: number;
  currency: string;
  booking_status: string;
  payment_status: string;
  provider_mode: 'DEMO' | 'LIVE';
  provider_booking_ref?: string | null;
  contact_email: string;
  contact_phone: string;
  created_at: string;
  passengers: PassengerRecord[];
  payments: PaymentRecord[];
  cancellation?: {
    reason: string;
    cancellation_fee: number;
    refundable_amount: number;
    status: string;
    refund_ref?: string | null;
    refund_status?: string | null;
  } | null;
}

export interface PaymentInitResponse {
  payment_id: number;
  booking_id: number;
  booking_reference: string;
  transaction_ref: string;
  gateway_name: string;
  gateway_signature: string;
  amount: number;
  currency: string;
  payment_method: string;
  provider_mode: 'DEMO' | 'LIVE';
  demo_key_label?: string;
  status: string;
  security_note: string;
}

export interface ProviderStatus {
  provider_name: string;
  category: string;
  mode: 'DEMO' | 'LIVE';
  configured: boolean;
  healthy: boolean;
  message: string;
  rate_limit_remaining: number;
  demo_key_label?: string;
}

export interface CustomerDashboardData {
  summary: {
    total_bookings: number;
    upcoming_count: number;
    completed_count: number;
    cancelled_count: number;
    total_verified_spend: number;
  };
  charts: {
    mode_counts: Record<TransportMode, number>;
    mode_spend: Record<TransportMode, number>;
  };
  upcoming_bookings: BookingDetail[];
  recent_bookings: BookingDetail[];
  search_history: Array<{
    id: number;
    mode: TransportMode;
    origin: string;
    destination: string;
    journey_date: string;
    passengers: number;
    results_count: number;
    searched_at: string;
  }>;
  favourite_routes: Array<{
    favourite_id: number;
    route_id: number;
    mode: TransportMode;
    origin_code: string;
    origin_name: string;
    destination_code: string;
    destination_name: string;
    distance_km: number;
  }>;
  payment_history: PaymentRecord[];
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    category: string;
    is_read: number;
    created_at: string;
  }>;
}

export interface AdminDashboardData {
  kpis: {
    total_users: number;
    total_bookings: number;
    bus_bookings: number;
    train_bookings: number;
    flight_bookings: number;
    verified_payments_count: number;
    failed_payments_count: number;
    verified_payment_volume: number;
  };
  charts: {
    mode_counts: Record<TransportMode, number>;
    mode_revenue: Record<TransportMode, number>;
    status_breakdown: Record<string, number>;
    daily_series: Array<{ date: string; bookings: number; revenue: number }>;
  };
  providers: ProviderStatus[];
  api_logs: Array<{
    id: number;
    provider_name: string;
    endpoint: string;
    request_mode: string;
    http_status: number;
    latency_ms: number;
    success: number;
    message: string;
    created_at: string;
  }>;
  audit_logs: Array<{
    id: number;
    actor_user_id: number | null;
    actor_role: string;
    actor_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    details: string | null;
    ip_address: string | null;
    created_at: string;
  }>;
}

export interface SearchPrefill {
  mode: TransportMode;
  origin: string;
  destination: string;
  date: string;
  returnDate?: string;
  passengers: number;
  travelClass?: string;
}
