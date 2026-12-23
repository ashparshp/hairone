import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { ChevronLeft, Clock } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FadeInView } from "../../components/AnimatedViews";
import { BookingDayRow } from "../../components/BookingDayRow";
import { BookingTimeGrid } from "../../components/BookingTimeGrid";
import { Spacing } from "../../constants/Spacing";
import { useAuth } from "../../context/AuthContext";
import { useBooking } from "../../context/BookingContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { Barber, Shop } from "../../types";
import {
  BookingLike,
  canChangeTime,
  formatBookingDay,
  formatServices,
  getBarberName,
  getPrice,
  getShop,
  isPrepaid,
} from "../../utils/bookingDisplay";
import { indiaToday, listDays } from "../../utils/date";
import { formatMoney } from "../../utils/money";
import { isTimeStillOpen } from "../../utils/shop";
import { useNow } from "../../utils/useNow";
import { describeProblem, useRequest } from "../../utils/useRequest";

type Change = {
  date: string;
  startTime: string;
  barberId: string;
  bookingMode: "earliest" | "schedule";
};

const ANYONE = "any";
const MAX_DAYS_AHEAD = 30;

/** The server said no, as opposed to an answer that never came. */
const wasRefused = (e: any) => e?.response?.status < 500;

const moveBooking = async (
  bookingId: string,
  change: Change,
  userId?: string,
): Promise<BookingLike> => {
  try {
    const res = await api.put(`/bookings/${bookingId}/reschedule`, change);
    return res.data;
  } catch (e) {
    if (wasRefused(e)) throw e;
    // Only the answer may have got lost, so look before saying it failed.
    const list = await api.get(`/bookings/user/${userId}`).catch(() => null);
    const found = list?.data?.find((b: BookingLike) => b._id === bookingId);
    const hasMoved =
      found?.date === change.date && found?.startTime === change.startTime;
    if (!hasMoved) throw e;
    return found;
  }
};

export default function RescheduleScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId?: string }>();
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { myBookings, bookingsError, fetchBookings } = useBooking();
  const now = useNow();
  const [searched, setSearched] = useState(false);
  const [movedFrom, setMovedFrom] = useState<BookingLike | null>(null);
  const searchedRef = useRef(false);

  // Once moved, the old visit stays on the screen until we have left it.
  const booking = movedFrom ?? myBookings.find((b) => b._id === bookingId);
  const missing = !booking;

  // Bookings has already loaded the visit. A link can open this screen first.
  useEffect(() => {
    if (!missing || searchedRef.current) return;
    searchedRef.current = true;
    fetchBookings().finally(() => setSearched(true));
  }, [missing, fetchBookings]);

  const searchAgain = () => {
    setSearched(false);
    fetchBookings().finally(() => setSearched(true));
  };

  const goToBookings = () => router.dismissTo("/(tabs)/bookings" as any);
  const goBack = () => (router.canGoBack() ? router.back() : goToBookings());

  const finish = async (moved: BookingLike) => {
    setMovedFrom(booking ?? null);
    await fetchBookings();
    const when = `${formatBookingDay(moved.date)}, ${moved.startTime}`;
    showToast(
      moved.status === "pending"
        ? `Sent to the salon: ${when}`
        : `Moved to ${when}`,
      "success",
    );
    // They may have gone elsewhere while waiting for the answer.
    if (navigation.isFocused()) goToBookings();
  };

  const renderBody = () => {
    if (booking && canChangeTime(booking, now)) {
      return <ChangeTimeForm booking={booking} now={now} onMoved={finish} />;
    }
    if (booking) {
      return (
        <Notice
          title="This visit can’t be moved any more"
          text="It starts soon or has already changed. If you can’t make it, please call the salon."
          action="Back to Bookings"
          onPress={goToBookings}
        />
      );
    }
    if (!searched) {
      return <ActivityIndicator color={colors.tint} style={styles.loader} />;
    }
    if (bookingsError) {
      return (
        <Notice
          title="Your booking did not load"
          text="Please check your internet and try again."
          action="Try again"
          onPress={searchAgain}
        />
      );
    }
    return (
      <Notice
        title="We can’t find this booking"
        text="Please open it again from Bookings."
        action="Back to Bookings"
        onPress={goToBookings}
      />
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.sm,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.headerSide}
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ChevronLeft size={24} color={colors.text} />
        </TouchableOpacity>
        <Text
          style={[styles.headerTitle, { color: colors.text }]}
          accessibilityRole="header"
        >
          Change time
        </Text>
        <View style={styles.headerSide} />
      </View>
      {renderBody()}
    </View>
  );
}

type ChangeTimeFormProps = {
  booking: BookingLike;
  now: number;
  onMoved: (moved: BookingLike) => Promise<void>;
};

function ChangeTimeForm({ booking, now, onMoved }: ChangeTimeFormProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { user } = useAuth();
  const { fetchBookings } = useBooking();

  const bookingId = booking._id || "";
  const shopId: string = getShop(booking)._id || booking.shopId;
  const ownBarberId: string = booking.barberId?._id || booking.barberId;

  const [barberId, setBarberId] = useState(ownBarberId);
  const [chosenDay, setChosenDay] = useState(booking.date || "");
  const [chosenTime, setChosenTime] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const savingRef = useRef(false);

  const salon = useRequest<{ shop: Shop; barbers: Barber[] }>({
    url: `/shops/${shopId}`,
  });
  const shop = salon.data?.shop;
  const daysAhead = Math.min(
    shop?.maxBookingNotice ?? MAX_DAYS_AHEAD,
    MAX_DAYS_AHEAD,
  );
  const days = listDays(indiaToday(now), daysAhead + 1);
  const day = days.includes(chosenDay) ? chosenDay : days[0];

  const free = useRequest<string[]>({
    method: "post",
    url: "/shops/slots",
    data: {
      shopId,
      barberId,
      date: day,
      duration: booking.totalDuration,
      bookingId,
    },
  });
  const times =
    shop && free.data && !free.loading
      ? free.data.filter((time) => isTimeStillOpen(shop, day, time, now))
      : [];

  // The visit's own time counts as free, but keeping it is not a change.
  const ownTime = day === booking.date ? booking.startTime : undefined;
  const earliestOnly = Boolean(shop?.blockCustomBookings);
  const choices = (earliestOnly ? times.slice(0, 1) : times).filter(
    (time) => time !== ownTime,
  );
  const newTime = earliestOnly
    ? choices[0]
    : choices.find((time) => time === chosenTime);

  const hasOtherBarbers = Boolean(
    salon.data?.barbers.some(
      (b) => b._id !== ownBarberId && b.isAvailable !== false,
    ),
  );

  const chooseBarber = (id: string) => {
    setBarberId(id);
    setChosenTime(null);
  };

  const chooseDay = (date: string) => {
    setChosenDay(date);
    setChosenTime(null);
  };

  const lookAgain = () => {
    setChosenTime(null);
    salon.reload();
    free.reload();
    fetchBookings();
  };

  const confirm = async () => {
    if (!newTime || savingRef.current) return;
    const change: Change = {
      date: day,
      startTime: newTime,
      barberId,
      bookingMode: earliestOnly ? "earliest" : "schedule",
    };
    savingRef.current = true;
    setSaving(true);
    try {
      const moved = await moveBooking(bookingId, change, user?._id);
      await onMoved(moved);
    } catch (e) {
      showToast(describeProblem(e), "error");
      // The time was taken, or something else changed at the salon.
      if (wasRefused(e)) lookAgain();
      savingRef.current = false;
      setSaving(false);
    }
  };

  const card = { backgroundColor: colors.card, borderColor: colors.border };
  const muted = { color: colors.textMuted };
  const strong = { color: colors.text };

  const renderTimes = () => {
    if (free.problem) {
      return <Problem text={free.problem} onRetry={free.reload} />;
    }
    if (free.loading) return <ActivityIndicator color={colors.tint} />;
    if (choices.length === 0) {
      const reason =
        times.length > 0
          ? "You already have the earliest time on this day."
          : "There is no free time on this day.";
      const canAskAnyone = hasOtherBarbers && barberId !== ANYONE;
      return (
        <Text style={[styles.body, muted]}>
          {reason} Please try another day{canAskAnyone ? " or anyone" : ""}.
        </Text>
      );
    }
    if (earliestOnly) {
      return (
        <View
          style={[
            styles.card,
            styles.earliest,
            card,
            { borderColor: colors.tint },
          ]}
        >
          <Clock size={22} color={colors.tint} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.footerTitle, strong]}>{newTime}</Text>
            <Text style={[styles.body, muted]}>
              This salon gives the earliest free time of the day.
            </Text>
          </View>
        </View>
      );
    }
    return (
      <BookingTimeGrid
        times={times}
        selected={newTime ?? null}
        onSelect={setChosenTime}
        current={ownTime}
      />
    );
  };

  const renderChoices = () => {
    if (salon.problem) {
      return (
        <View style={styles.gap}>
          <Problem text={salon.problem} onRetry={salon.reload} />
        </View>
      );
    }
    if (!shop) {
      return <ActivityIndicator color={colors.tint} style={styles.gap} />;
    }
    return (
      <>
        {hasOtherBarbers && (
          <>
            <Text style={[styles.section, strong]}>Barber</Text>
            <BarberChoice
              options={[
                [ownBarberId, getBarberName(booking) || "Same barber"],
                [ANYONE, "Anyone"],
              ]}
              selected={barberId}
              onSelect={chooseBarber}
            />
          </>
        )}

        <View style={styles.sectionRow}>
          <Text style={[styles.section, strong]}>Day</Text>
          <Text style={[styles.body, muted]}>{formatBookingDay(day)}</Text>
        </View>
        <BookingDayRow
          days={days}
          selected={day}
          onSelect={chooseDay}
          gutter={Spacing.xl}
          startAtSelected
        />

        <Text style={[styles.section, strong]}>Time</Text>
        {renderTimes()}
      </>
    );
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, pointerEvents: saving ? "none" : "auto" }}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: footerHeight + Spacing.xxl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <FadeInView duration={250}>
          <CurrentVisit booking={booking} />
          {renderChoices()}
        </FadeInView>
      </ScrollView>

      <View
        style={[
          styles.footer,
          card,
          { paddingBottom: Math.max(insets.bottom, Spacing.lg) + Spacing.xs },
        ]}
        onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
      >
        <View style={styles.footerRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.footerTitle, strong]} numberOfLines={1}>
              {newTime
                ? `${formatBookingDay(day)}, ${newTime}`
                : "Choose a new time"}
            </Text>
            <Text style={[styles.footerSub, muted]} numberOfLines={1}>
              {formatServices(booking)}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[styles.footerTitle, strong]}>
              {formatMoney(getPrice(booking))}
            </Text>
            <Text style={[styles.footerSub, muted]}>Same price</Text>
          </View>
        </View>
        {shop?.autoApproveBookings === false && (
          <Text style={[styles.footerNote, muted]}>
            The salon has to accept the new time. If it can’t, your visit is
            cancelled
            {isPrepaid(booking) ? " and your money becomes account credit" : ""}
            .
          </Text>
        )}
        <MainButton
          label="Move booking"
          onPress={confirm}
          disabled={!newTime}
          busy={saving}
        />
      </View>
    </>
  );
}

function CurrentVisit({ booking }: { booking: BookingLike }) {
  const { colors } = useTheme();
  const muted = { color: colors.textMuted };
  const barberName = getBarberName(booking);

  return (
    <View
      style={[
        styles.card,
        styles.visit,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.footerSub, muted]}>Your visit now</Text>
      <Text style={[styles.visitTime, { color: colors.text }]}>
        {formatBookingDay(booking.date)}, {booking.startTime}
      </Text>
      <Text style={[styles.body, muted]}>
        {barberName ? `With ${barberName} at ` : "At "}
        {getShop(booking).name || "your salon"}
      </Text>
      <Text style={[styles.body, muted]} numberOfLines={2}>
        {formatServices(booking)}
      </Text>
    </View>
  );
}

type BarberChoiceProps = {
  /** Pairs of id and name. */
  options: [string, string][];
  selected: string;
  onSelect: (id: string) => void;
};

function BarberChoice({ options, selected, onSelect }: BarberChoiceProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.toggle,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
      accessibilityRole="radiogroup"
    >
      {options.map(([id, name]) => {
        const isSelected = id === selected;
        return (
          <TouchableOpacity
            key={id}
            style={[
              styles.toggleOption,
              isSelected && { backgroundColor: colors.tint },
            ]}
            onPress={() => onSelect(id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
          >
            <Text
              style={[
                styles.toggleText,
                { color: isSelected ? "black" : colors.textMuted },
              ]}
              numberOfLines={1}
            >
              {name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

type MainButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
};

function MainButton({ label, onPress, disabled, busy }: MainButtonProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: colors.buttonBackground,
          opacity: disabled ? 0.4 : busy ? 0.7 : 1,
        },
      ]}
      onPress={onPress}
      disabled={disabled || busy}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
    >
      {busy ? (
        <ActivityIndicator color={colors.buttonText} />
      ) : (
        <Text style={[styles.buttonText, { color: colors.buttonText }]}>
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

/** One part of the screen did not load. */
function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View>
      <Text style={[styles.body, { color: colors.textMuted }]}>{text}</Text>
      <TouchableOpacity
        style={styles.link}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <Text style={[styles.linkText, { color: colors.text }]}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

type NoticeProps = {
  title: string;
  text: string;
  action: string;
  onPress: () => void;
};

/** Says why there is nothing to choose here, and where to go from here. */
function Notice({ title, text, action, onPress }: NoticeProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.notice}>
      <Text style={[styles.noticeTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.noticeText, { color: colors.textMuted }]}>
        {text}
      </Text>
      <MainButton label={action} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
  },
  headerSide: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "bold" },
  loader: { marginTop: 120 },
  scroll: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.xl },
  card: { borderWidth: 1, borderRadius: 20 },
  visit: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.xl },
  visitTime: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "700",
    letterSpacing: -0.2,
    marginVertical: 2,
  },
  body: { fontSize: 14, lineHeight: 20 },
  gap: { marginTop: Spacing.xxl },
  section: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: Spacing.xxl,
    marginBottom: 10,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  toggle: {
    flexDirection: "row",
    padding: Spacing.xs,
    borderRadius: 14,
    borderWidth: 1,
  },
  toggleOption: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: Spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleText: { fontSize: 14, fontWeight: "bold" },
  earliest: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: Spacing.lg,
  },
  link: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingRight: Spacing.lg,
  },
  linkText: {
    fontSize: 14,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xl,
    paddingTop: 18,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
    marginBottom: 14,
  },
  footerTitle: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
  footerSub: { fontSize: 13, marginTop: 2 },
  footerNote: { fontSize: 13, lineHeight: 18, marginBottom: 14 },
  button: {
    minHeight: 54,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 16, fontWeight: "700" },
  notice: { padding: Spacing.xl, paddingTop: 32 },
  noticeTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  noticeText: {
    fontSize: 15,
    lineHeight: 21,
    marginTop: 6,
    marginBottom: Spacing.xxl,
  },
});
