import type {
  AdminBootstrapStatus,
  AdminDashboardData,
  AuthResponse,
  BookingDetail,
  CustomerDashboardData,
  LocationOption,
  PaymentInitResponse,
  PopularRoute,
  ScheduleItem,
  SearchResponse,
  TransportMode,
  User,
} from '../types';

// Bearer JWT is held strictly in JS memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const detail =
      typeof data === 'object' && data !== null && 'detail' in data
        ? String((data as { detail: unknown }).detail)
        : `Request failed (${res.status})`;
    throw new Error(detail);
  }
  return data as T;
}

export const api = {
  getPopularRoutes: () =>
    request<{ routes: PopularRoute[]; locations: Record<TransportMode, LocationOption[]> }>(
      '/api/routes/popular'
    ),

  getAdminBootstrapStatus: () =>
    request<AdminBootstrapStatus>('/api/auth/admin-bootstrap-status'),

  bootstrapAdmin: (payload: {
    full_name: string;
    email: string;
    mobile_number: string;
    password: string;
    confirm_password: string;
    bootstrap_passcode?: string;
  }) =>
    request<AuthResponse>('/api/auth/admin-bootstrap', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    full_name: string;
    email: string;
    mobile_number: string;
    password: string;
    confirm_password: string;
  }) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string; remember_me: boolean }) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  googleLogin: (payload: { email: string; full_name: string; portal?: 'customer' | 'admin' }) =>
    request<AuthResponse & { oauth_mode?: 'LIVE' | 'DEMO' }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => request<{ message: string }>('/api/auth/logout', { method: 'POST' }),

  getProfile: () => request<User>('/api/auth/profile'),

  updateProfile: (payload: Record<string, unknown>) =>
    request<User>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  verifyEmail: () => request<User>('/api/auth/verify-email', { method: 'POST' }),

  requestPasswordReset: (email: string) =>
    request<{ message: string; sandbox_reset_token: string | null }>(
      '/api/auth/password-reset/request',
      { method: 'POST', body: JSON.stringify({ email }) }
    ),

  confirmPasswordReset: (payload: { email: string; reset_token: string; new_password: string }) =>
    request<{ message: string }>('/api/auth/password-reset/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  searchTravel: (
    mode: TransportMode,
    params: { origin?: string; destination?: string; date?: string; passengers?: number; travel_class?: string }
  ) => {
    const plural = mode === 'bus' ? 'buses' : `${mode}s`;
    const qs = new URLSearchParams();
    if (params.origin) qs.set('origin', params.origin);
    if (params.destination) qs.set('destination', params.destination);
    if (params.date) qs.set('date', params.date);
    if (params.passengers) qs.set('passengers', String(params.passengers));
    if (params.travel_class) qs.set('travel_class', params.travel_class);
    return request<SearchResponse>(`/api/${plural}/search?${qs.toString()}`);
  },

  getScheduleDetail: (mode: TransportMode, scheduleId: number) => {
    const plural = mode === 'bus' ? 'buses' : `${mode}s`;
    return request<ScheduleItem>(`/api/${plural}/${scheduleId}`);
  },

  toggleFavouriteRoute: (routeId: number) =>
    request<{ route_id: number; is_favourite: boolean }>(`/api/favourites/${routeId}`, {
      method: 'POST',
    }),

  createBooking: (payload: Record<string, unknown>) =>
    request<BookingDetail>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBookingHistory: () => request<{ bookings: BookingDetail[] }>('/api/bookings/history'),

  cancelBooking: (bookingId: number, reason: string) =>
    request<{
      message: string;
      cancellation_fee: number;
      refundable_amount: number;
      refund_ref: string | null;
      booking: BookingDetail;
    }>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  initiatePayment: (bookingId: number, paymentMethod: string) =>
    request<PaymentInitResponse>('/api/payments/initiate', {
      method: 'POST',
      body: JSON.stringify({ booking_id: bookingId, payment_method: paymentMethod }),
    }),

  verifyPayment: (payload: {
    transaction_ref: string;
    gateway_signature: string;
    simulate_outcome: 'VERIFIED' | 'FAILED';
  }) =>
    request<{
      verified: boolean;
      payment_status: string;
      reason?: string;
      provider_notice?: string;
      booking: BookingDetail;
    }>('/api/payments/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  downloadTicketPdf: async (bookingId: number, bookingRef: string): Promise<void> => {
    const headers: Record<string, string> = {};
    if (memoryToken) {
      headers['Authorization'] = `Bearer ${memoryToken}`;
    }
    const res = await fetch(`/api/bookings/${bookingId}/ticket.pdf`, { headers });
    if (!res.ok) {
      throw new Error('Could not download PDF e-ticket.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TripSphere-${bookingRef}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  getCustomerDashboard: () => request<CustomerDashboardData>('/api/dashboard/customer'),

  markNotificationsRead: () =>
    request<{ message: string }>('/api/dashboard/notifications/read', { method: 'POST' }),

  getAdminDashboard: () => request<AdminDashboardData>('/api/admin/dashboard'),

  getAdminUsers: () =>
    request<{
      users: Array<{
        id: number;
        full_name: string;
        email: string;
        mobile_number: string;
        role: string;
        is_active: number;
        is_email_verified: number;
        booking_count: number;
        created_at: string;
      }>;
    }>('/api/admin/users'),

  toggleAdminUserStatus: (userId: number, isActive: boolean) =>
    request<{ user_id: number; is_active: boolean }>(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active: isActive }),
    }),

  getAdminBookings: () =>
    request<{
      bookings: Array<{
        id: number;
        booking_reference: string;
        mode: TransportMode;
        travel_class: string;
        journey_date: string;
        passenger_count: number;
        total_fare: number;
        currency: string;
        booking_status: string;
        payment_status: string;
        provider_mode: string;
        customer_name: string;
        customer_email: string;
        origin_code: string;
        destination_code: string;
        created_at: string;
      }>;
    }>('/api/admin/bookings'),

  createAdminDemoSchedule: (payload: {
    mode: TransportMode;
    route_id: number;
    journey_date: string;
    departure_time: string;
    arrival_time: string;
    duration_mins: number;
    base_fare: number;
  }) =>
    request<{ schedule_id: number; message: string }>('/api/admin/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  sendContactMessage: (payload: { name: string; email: string; subject: string; message: string }) =>
    request<{ message: string }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
