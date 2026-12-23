import React, { createContext, useCallback, useContext, useState, useEffect } from 'react';
import { AppState } from 'react-native';
import { Booking } from '../types';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface BookingContextType {
  myBookings: Booking[];
  bookingsError: string | null;
  fetchBookings: () => Promise<void>;
  cancelBooking: (id: string) => Promise<void>;
}

const BookingContext = createContext<BookingContextType | null>(null);

export function BookingProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const userId = user?._id;
  const role = user?.role;

  // Screens load again whenever this function changes, so it must stay the
  // same until someone else logs in.
  const fetchBookings = useCallback(async () => {
    if (!userId) return;
    // Customer booking list is only for end-users
    if (role === 'owner' || role === 'admin') {
      setMyBookings([]);
      setBookingsError(null);
      return;
    }
    try {
      const res = await api.get(`/bookings/user/${userId}`);
      setMyBookings(res.data || []);
      setBookingsError(null);
    } catch (e) {
      if (__DEV__) console.log("Error fetching bookings", e);
      setBookingsError("Could not load bookings. Pull to refresh.");
    }
  }, [userId, role]);

  useEffect(() => {
    if (!user) {
      setMyBookings([]);
      setBookingsError(null);
      return;
    }
    fetchBookings();
  }, [user?._id, user?.role]);

  // Anything may have changed while the app was in the background. "inactive"
  // alone is only a glance at the notifications.
  useEffect(() => {
    if (!userId) return;
    let wasAway = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') wasAway = true;
      if (state !== 'active' || !wasAway) return;
      wasAway = false;
      fetchBookings();
      refreshUser();
    });
    return () => subscription.remove();
  }, [userId, fetchBookings, refreshUser]);

  /** Throws when it did not work, so the open window can say why. */
  const cancelBooking = async (id: string) => {
    try {
      const res = await api.put(`/bookings/${id}/cancel`);

      const updated = myBookings.map(b =>
        // @ts-ignore
        b._id === id ? { ...b, status: 'cancelled' } : b
      );
      setMyBookings(updated);

      if (res.data?.walletCreditIssued > 0) {
        await refreshUser();
        showToast(
          res.data.walletCreditMessage ||
            `₹${res.data.walletCreditIssued} credited to your account`,
          'success',
        );
      } else {
        showToast('Booking has been cancelled', 'success');
      }
      fetchBookings();
    } catch (e: any) {
      if (__DEV__) console.log("Cancellation Error:", e);
      throw e;
    }
  };

  return (
    <BookingContext.Provider value={{
      myBookings, bookingsError, fetchBookings, cancelBooking
    }}>
      {children}
    </BookingContext.Provider>
  );
}

export const useBooking = () => {
  const context = useContext(BookingContext);
  if (!context) throw new Error("useBooking must be used within BookingProvider");
  return context;
};
