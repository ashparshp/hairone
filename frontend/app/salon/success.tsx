import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarPlus, CheckCircle, Clock, MapPin } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeInView } from "../../components/AnimatedViews";
import { BookingActionRow } from "../../components/BookingActionRow";
import { BookingTicket } from "../../components/BookingTicket";
import { CustomerNotificationCard } from "../../components/notifications/NotificationCards";
import { useAuth } from "../../context/AuthContext";
import { useBooking } from "../../context/BookingContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { Spacing } from "../../constants/Spacing";
import api from "../../services/api";
import { addToCalendar, openDirections } from "../../utils/bookingActions";
import {
  BookingLike,
  formatBookingDay,
  formatPayment,
  formatRelativeDay,
  formatServices,
  getBarberName,
  getShop,
} from "../../utils/bookingDisplay";
import { formatMoney } from "../../utils/money";

export default function BookingSuccessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { user } = useAuth();
  const { myBookings, fetchBookings } = useBooking();
  const params = useLocalSearchParams<{ bookingId?: string }>();
  const bookingId = Array.isArray(params.bookingId)
    ? params.bookingId[0]
    : params.bookingId;

  const [booking, setBooking] = useState<BookingLike | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!bookingId) {
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        await fetchBookings();

        let found =
          (myBookings || []).find(
            (item: any) =>
              item?._id === bookingId || item?.id === bookingId,
          ) || null;

        if (!found && user?._id) {
          const res = await api.get(`/bookings/user/${user._id}`);
          const list = res.data || [];
          found =
            list.find(
              (item: any) =>
                item?._id === bookingId || item?.id === bookingId,
            ) || null;
        }

        if (mounted) setBooking(found);
      } catch {
        if (mounted) {
          const fallback =
            (myBookings || []).find(
              (item: any) =>
                item?._id === bookingId || item?.id === bookingId,
            ) || null;
          setBooking(fallback);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => {
      mounted = false;
    };
    // Intentionally only re-run when bookingId / user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId, user?._id]);

  const shop = getShop(booking);
  const barberName = getBarberName(booking);
  const isPending = booking?.status === "pending";
  const credit = booking?.walletCreditApplied || 0;

  const run = async (
    action: (item: BookingLike) => Promise<void>,
    errorText: string,
  ) => {
    if (!booking) return;
    try {
      await action(booking);
    } catch {
      showToast(errorText, "error");
    }
  };

  const goBookings = () => {
    if (user?.role === "owner") {
      router.replace("/(tabs)/dashboard" as any);
      return;
    }
    if (user?.role === "admin") {
      router.replace("/admin/(tabs)" as any);
      return;
    }
    router.replace("/(tabs)/bookings" as any);
  };

  const goHome = () => {
    if (user?.role === "owner") {
      router.replace("/(tabs)/dashboard" as any);
      return;
    }
    if (user?.role === "admin") {
      router.replace("/admin/(tabs)" as any);
      return;
    }
    router.replace("/(tabs)/home" as any);
  };

  const details: [string, string][] = booking
    ? [
        ["Services", formatServices(booking)],
        ...(credit > 0
          ? ([["Account credit", `−${formatMoney(credit)}`]] as [
              string,
              string,
            ][])
          : []),
        ["Payment", formatPayment(booking)],
      ]
    : [];

  const card = {
    backgroundColor: colors.card,
    borderColor: colors.border,
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + Spacing.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <ActivityIndicator color={colors.textMuted} style={styles.loader} />
        ) : !booking ? (
          <View>
            <Text style={[styles.title, { color: colors.text }]}>
              Booking placed
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              We couldn’t load the details here. Your ticket is in Bookings.
            </Text>
          </View>
        ) : (
          <FadeInView>
            <View style={styles.statusRow}>
              {isPending ? (
                <Clock size={20} color={colors.statusWarning} />
              ) : (
                <CheckCircle size={20} color={colors.statusSuccess} />
              )}
              <Text
                style={[
                  styles.status,
                  {
                    color: isPending
                      ? colors.statusWarning
                      : colors.statusSuccess,
                  },
                ]}
              >
                {isPending ? "Waiting for the salon" : "Booking confirmed"}
              </Text>
            </View>
            <Text
              style={[styles.title, { color: colors.text }]}
              accessibilityRole="header"
            >
              {formatRelativeDay(booking.date)}, {booking.startTime}
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              {formatBookingDay(booking.date)}
              {barberName ? ` with ${barberName}` : ""}
            </Text>

            <View style={[styles.card, styles.shopCard, card]}>
              <View style={styles.cardBody}>
                <Text style={[styles.shopName, { color: colors.text }]}>
                  {shop.name || "Your salon"}
                </Text>
                {!!shop.address && (
                  <Text style={[styles.body, { color: colors.textMuted }]}>
                    {shop.address}
                  </Text>
                )}
              </View>
              <BookingActionRow
                actions={[
                  {
                    label: "Directions",
                    icon: MapPin,
                    onPress: () => run(openDirections, "Could not open maps"),
                  },
                  {
                    label: "Add to calendar",
                    icon: CalendarPlus,
                    onPress: () =>
                      run(addToCalendar, "Could not open the calendar"),
                  },
                ]}
              />
            </View>

            <Text style={[styles.section, { color: colors.text }]}>
              {isPending ? "What happens next" : "When you arrive"}
            </Text>
            <View style={[styles.card, styles.cardBody, card]}>
              {isPending ? (
                <>
                  <Text style={[styles.next, { color: colors.text }]}>
                    The salon still has to accept this time. Check Bookings for
                    the answer before you travel.
                  </Text>
                  {!!booking.bookingKey && (
                    <Text style={[styles.pinNote, { color: colors.textMuted }]}>
                      Your PIN will be {booking.bookingKey}
                    </Text>
                  )}
                </>
              ) : (
                <BookingTicket
                  bookingId={booking._id || booking.id || bookingId}
                  bookingKey={booking.bookingKey}
                />
              )}
            </View>

            <CustomerNotificationCard pending={isPending} />

            <Text style={[styles.section, { color: colors.text }]}>
              Booking details
            </Text>
            <View style={[styles.card, styles.details, card]}>
              {details.map(([label, value], index) => (
                <View
                  key={label}
                  style={[
                    styles.detailRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.body, { color: colors.textMuted }]}>
                    {label}
                  </Text>
                  <Text style={[styles.detailValue, { color: colors.text }]}>
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          </FadeInView>
        )}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, Spacing.sm),
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.buttonBackground }]}
          onPress={goBookings}
          accessibilityRole="button"
        >
          <Text style={[styles.primaryBtnText, { color: colors.buttonText }]}>
            View in Bookings
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={goHome}
          accessibilityRole="button"
        >
          <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
            Back to home
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.xxl },
  loader: { marginTop: 120 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  status: { fontSize: 15, fontWeight: "600" },
  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700",
    letterSpacing: -0.6,
    marginTop: 6,
    marginBottom: Spacing.xs,
  },
  sub: { fontSize: 15, lineHeight: 21 },
  card: { borderWidth: 1, borderRadius: 18, overflow: "hidden" },
  shopCard: { marginTop: Spacing.xl },
  cardBody: { paddingVertical: 18, paddingHorizontal: Spacing.xl },
  shopName: { fontSize: 16, fontWeight: "600", marginBottom: 2 },
  body: { fontSize: 14, lineHeight: 20 },
  section: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: Spacing.xxl,
    marginBottom: 10,
  },
  next: { fontSize: 15, lineHeight: 22 },
  pinNote: { fontSize: 13, marginTop: 10 },
  details: { paddingHorizontal: Spacing.xl, paddingVertical: 6 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  detailValue: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    textAlign: "right",
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: 14,
    paddingHorizontal: Spacing.xl,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontWeight: "700", fontSize: 16 },
  secondaryBtn: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontWeight: "600", fontSize: 14 },
});
