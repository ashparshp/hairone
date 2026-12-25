import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { CalendarDays, Plus } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AppState,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { AddSlotSheet } from "../../components/owner/AddSlotSheet";
import { VisitRow } from "../../components/owner/VisitRow";
import { VisitSheet, type VisitStep } from "../../components/owner/VisitSheet";
import {
  canCheckIn,
  formatVisitDay,
  isBlock,
  isWalkIn,
  type Visit,
} from "../../components/owner/visits";
import { MonthPicker } from "../../components/shop/MonthPicker";
import {
  Empty,
  Failed,
  Header,
  ListItem,
  ListSkeleton,
  PRESSED,
  Screen,
  Section,
  Segments,
  Stale,
  TextButton,
} from "../../components/ui/Kit";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { formatRupees, plural } from "../../utils/adminDisplay";
import { formatBookingDay, isActiveBooking } from "../../utils/bookingDisplay";
import { getIndiaDay, indiaMoment } from "../../utils/date";
import { done } from "../../utils/haptics";
import { getMyShopId } from "../../utils/shop";
import { useNow } from "../../utils/useNow";

type Filter = "today" | "upcoming" | "history" | "custom";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "upcoming", label: "Upcoming" },
  { key: "history", label: "History" },
  { key: "custom", label: "Dates" },
];

const EMPTY: Record<Filter, { title: string; text: string }> = {
  today: {
    title: "No visits today",
    text: "New bookings show here.",
  },
  upcoming: {
    title: "No visits coming up",
    text: "New bookings show here.",
  },
  history: {
    title: "No visits yet",
    text: "Visits from the last 30 days show here.",
  },
  custom: { title: "No visits on these days", text: "Choose other dates." },
};

const DONE_TEXT: Record<string, string> = {
  upcoming: "Booking accepted",
  "checked-in": "Checked in",
  completed: "Visit completed",
  "no-show": "Marked as no-show",
};

type DaySection = { key: string; title: string; count: string; data: Visit[] };

const countVisits = (visits: Visit[]) => {
  const count = visits.filter(
    (visit) => !isBlock(visit) && visit.status !== "cancelled",
  ).length;
  return count ? plural(count, "visit") : "";
};

const isOver = (visit: Visit, now: number) =>
  isBlock(visit)
    ? visit.status !== "blocked" ||
      indiaMoment(visit.date || "", visit.endTime || visit.startTime || "") < now
    : !isActiveBooking(visit);

const makeSection = (key: string, title: string, data: Visit[]) => ({
  key,
  title,
  count: countVisits(data),
  data,
});

/** Today starts with what is still to do. Other lists have one part per day. */
const groupVisits = (
  visits: Visit[],
  filter: Filter,
  now: number,
): DaySection[] => {
  if (filter === "today") {
    return [
      makeSection(
        "open",
        formatBookingDay(getIndiaDay()),
        visits.filter((visit) => !isOver(visit, now)),
      ),
      makeSection(
        "over",
        "Earlier today",
        visits.filter((visit) => isOver(visit, now)),
      ),
    ].filter((section) => section.data.length);
  }
  const days = new Map<string, Visit[]>();
  const today = getIndiaDay();
  for (const visit of visits) {
    if (filter === "upcoming" && isOver(visit, now)) continue;
    // A past day keeps its unfinished visits, so they are not forgotten.
    if (filter === "history" && visit.date === today && !isOver(visit, now)) {
      continue;
    }
    const day = visit.date || "";
    days.set(day, [...(days.get(day) || []), visit]);
  }
  const dates = [...days.keys()].sort();
  if (filter === "history") dates.reverse();
  return dates.map((day) =>
    makeSection(day, formatVisitDay(day), days.get(day) || []),
  );
};

export default function ShopScheduleScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { news } = useNotifications();
  const { filter, add } = useLocalSearchParams<{
    filter?: string;
    add?: string;
  }>();
  const shopId = getMyShopId(user);
  const now = useNow();

  const [bookings, setBookings] = useState<Visit[]>([]);
  // null until they are loaded.
  const [barbers, setBarbers] = useState<any[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [activeFilter, setActiveFilter] = useState<Filter>(
    filter === "upcoming" ? "upcoming" : "today",
  );
  const [startDate, setStartDate] = useState(() => getIndiaDay());
  const [endDate, setEndDate] = useState(() => getIndiaDay());
  const [picking, setPicking] = useState<"start" | "end" | null>(null);

  const [adding, setAdding] = useState(add === "1");

  // The visit stays set while the sheet fades out.
  const [sheet, setSheet] = useState<{
    visit: Visit;
    step: VisitStep;
    fromDetails: boolean;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [sheetError, setSheetError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  // The visit the sheet is open for, so a late reply lands in the right place.
  const sheetFor = useRef<string | null>(null);

  // Counts the requests, so a slow answer never replaces a newer one.
  const latest = useRef(0);

  const fetchSchedule = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const request = ++latest.current;

    try {
      const params = new URLSearchParams();
      const today = getIndiaDay();

      if (activeFilter === "today") {
        params.append("date", today);
      } else if (activeFilter === "upcoming") {
        params.append("startDate", today);
      } else if (activeFilter === "history") {
        params.append("startDate", getIndiaDay(-30));
        params.append("endDate", today);
      } else {
        params.append("startDate", startDate);
        params.append("endDate", endDate);
      }

      const res = await api.get(`/bookings/shop/${shopId}?${params.toString()}`);
      if (request !== latest.current) return;
      setBookings(res.data || []);
      setHasMore(res.headers?.["x-has-more"] === "true");
      setFailed(false);
    } catch (e) {
      console.log(e);
      if (request === latest.current) setFailed(true);
    }
    if (request === latest.current) {
      setLoading(false);
      setRefreshing(false);
    }
  }, [shopId, activeFilter, startDate, endDate]);

  const fetchBarbers = useCallback(async () => {
    if (!shopId) return;
    try {
      const res = await api.get(`/shops/${shopId}`);
      setBarbers(res.data.barbers || []);
    } catch (e) {
      console.log(e);
    }
  }, [shopId]);

  // Always the schedule of the filter on screen, also for a change that
  // answers after the filter was switched.
  const reload = useRef(fetchSchedule);
  useEffect(() => {
    reload.current = fetchSchedule;
  }, [fetchSchedule]);

  // A notification about a booking arrived while the schedule is open.
  const seenNews = useRef(news);
  useEffect(() => {
    if (seenNews.current === news) return;
    seenNews.current = news;
    reload.current();
  }, [news]);

  useFocusEffect(
    useCallback(() => {
      fetchSchedule();
      const watch = AppState.addEventListener("change", (state) => {
        if (state === "active") fetchSchedule();
      });
      return () => watch.remove();
    }, [fetchSchedule]),
  );

  useFocusEffect(
    useCallback(() => {
      fetchBarbers();
    }, [fetchBarbers]),
  );

  const startOver = () => {
    setBookings([]);
    setHasMore(false);
    setFailed(false);
    setLoading(true);
  };

  const chooseFilter = (next: Filter) => {
    if (next === activeFilter) return;
    startOver();
    setActiveFilter(next);
    setPicking(null);
  };

  /** The other side moves along when From would end up after To. */
  const chooseDate = (day: string) => {
    const start = picking === "start" || day < startDate ? day : startDate;
    const end = picking === "end" || day > endDate ? day : endDate;
    setPicking(null);
    if (start === startDate && end === endDate) return;
    startOver();
    setStartDate(start);
    setEndDate(end);
  };

  const openSheet = (visit: Visit, step: VisitStep, fromDetails = false) => {
    sheetFor.current = visit._id;
    setSheet({ visit, step, fromDetails });
    setPin("");
    setSheetError("");
    setSheetOpen(true);
  };

  const closeSheet = () => {
    sheetFor.current = null;
    setSheetOpen(false);
  };

  const move = async (visit: Visit, status: string, withPin?: string) => {
    if (busyId === visit._id) return;
    setBusyId(visit._id);
    try {
      const payload: any = { status };
      if (withPin) payload.bookingKey = withPin;
      // The customer may change the time while the salon is looking.
      if (status === "upcoming") {
        Object.assign(payload, { date: visit.date, startTime: visit.startTime });
      }
      const res = await api.patch(`/bookings/${visit._id}/status`, payload);
      reload.current();
      if (status === "checked-in") done();
      if (sheetFor.current === visit._id) closeSheet();
      const credit = Number(res.data?.walletCreditIssued) || 0;
      showToast(
        status !== "cancelled"
          ? DONE_TEXT[status]
          : isBlock(visit)
            ? "This time is open for bookings again"
            : credit > 0
              ? `Cancelled. ${formatRupees(credit)} went back to the customer's account credit.`
              : visit.status === "pending"
                ? "Request declined"
                : "Visit cancelled",
        "success",
      );
    } catch (e: any) {
      const answer = e.response?.data?.message || "This was not saved. Try again.";
      const message = /^Invalid PIN\.?$/.test(answer)
        ? "This PIN is not right. Check the ticket."
        : answer;
      // A toast would be hidden behind the sheet.
      if (sheetFor.current === visit._id) setSheetError(message);
      else showToast(message, "error");
      // The booking may have changed on another phone.
      if (e.response) reload.current();
    } finally {
      setBusyId((current) => (current === visit._id ? null : current));
    }
  };

  const checkIn = (visit: Visit, fromDetails = false) => {
    // Only app bookings come with a PIN.
    if (isWalkIn(visit)) move(visit, "checked-in");
    else openSheet(visit, "pin", fromDetails);
  };

  const submitPin = (visit: Visit) => {
    if (pin.length < 4) {
      setSheetError("Enter the customer's PIN");
      return;
    }
    move(visit, "checked-in", pin);
  };

  const sections = useMemo(
    () => groupVisits(bookings, activeFilter, now),
    [bookings, activeFilter, now],
  );
  // Elsewhere the actions are one tap away, behind the visit.
  const hasActions = (visit: Visit) =>
    activeFilter !== "history" &&
    (visit.status === "pending" ||
      visit.status === "checked-in" ||
      canCheckIn(visit, now));
  const firstToDo = sections.flatMap((section) => section.data).find(hasActions);
  // The list may have a newer version of the visit in the sheet.
  const shown = sheet
    ? bookings.find((visit) => visit._id === sheet.visit._id) || sheet.visit
    : null;

  return (
    <Screen>
      <Header
        title="Schedule"
        onBack={() => router.back()}
        right={
          <TextButton
            icon={Plus}
            label="Add"
            accessibilityLabel="Add walk-in or block time"
            onPress={() => setAdding(true)}
            style={styles.add}
          />
        }
      />

      <Segments items={FILTERS} value={activeFilter} onChange={chooseFilter} />

      {activeFilter === "custom" ? (
        <View style={styles.dates}>
          {(["start", "end"] as const).map((side) => (
            <TouchableOpacity
              key={side}
              onPress={() => setPicking(picking === side ? null : side)}
              style={[
                styles.date,
                {
                  backgroundColor: colors.card,
                  borderColor: picking === side ? colors.text : colors.border,
                },
              ]}
              activeOpacity={PRESSED}
              accessibilityRole="button"
              accessibilityState={{ expanded: picking === side }}
            >
              <Text style={[styles.dateLabel, { color: colors.textMuted }]}>
                {side === "start" ? "From" : "To"}
              </Text>
              <Text style={[styles.dateText, { color: colors.text }]}>
                {formatBookingDay(side === "start" ? startDate : endDate)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {picking ? (
        <View style={styles.picker}>
          <MonthPicker
            key={picking}
            value={picking === "start" ? startDate : endDate}
            onChange={chooseDate}
            allowPast
          />
        </View>
      ) : null}

      {loading ? (
        <ListSkeleton />
      ) : failed && !bookings.length ? (
        <Failed
          title="The schedule did not load"
          onRetry={() => {
            startOver();
            fetchSchedule();
          }}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(visit) => visit._id}
          renderItem={({ item, index, section }) => (
            <ListItem index={index} count={section.data.length}>
              <VisitRow
                visit={item}
                first={item._id === firstToDo?._id}
                withActions={hasActions(item)}
                busy={busyId === item._id}
                onAccept={() => move(item, "upcoming")}
                onCheckIn={() => checkIn(item)}
                onOpen={(step) => openSheet(item, step)}
              />
            </ListItem>
          )}
          renderSectionHeader={({ section }) => (
            <View style={section.key === sections[0].key && styles.firstSection}>
              <Section title={section.title} right={section.count} />
            </View>
          )}
          ListHeaderComponent={
            <>
              {failed ? <Stale onRetry={fetchSchedule} /> : null}
              {hasMore ? (
                <Text style={[styles.more, { color: colors.textMuted }]}>
                  {activeFilter === "upcoming"
                    ? "Only the next visits are shown"
                    : "Only the latest visits are shown"}
                </Text>
              ) : null}
            </>
          }
          ListEmptyComponent={
            <Empty
              icon={CalendarDays}
              {...EMPTY[activeFilter]}
              action={
                activeFilter === "today" || activeFilter === "upcoming"
                  ? "Add walk-in"
                  : undefined
              }
              onAction={() => setAdding(true)}
            />
          }
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchSchedule();
              }}
              tintColor={colors.textMuted}
            />
          }
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
        />
      )}

      <VisitSheet
        visible={sheetOpen}
        visit={shown}
        step={sheet?.step || "details"}
        pin={pin}
        error={sheetError}
        busy={Boolean(shown && busyId === shown._id)}
        now={now}
        onPin={(text) => {
          setPin(text);
          setSheetError("");
        }}
        onStep={(step) => shown && openSheet(shown, step, true)}
        onBack={
          shown && sheet?.fromDetails
            ? () => openSheet(shown, "details")
            : undefined
        }
        onAccept={() => shown && move(shown, "upcoming")}
        onCheckIn={() => shown && checkIn(shown, true)}
        onSubmitPin={() => shown && submitPin(shown)}
        onMove={(status) => shown && move(shown, status)}
        onClose={closeSheet}
      />

      <AddSlotSheet
        visible={adding}
        shopId={shopId}
        barbers={barbers}
        onReloadBarbers={fetchBarbers}
        onAdded={(kind) => {
          setAdding(false);
          reload.current();
          showToast(
            kind === "walk-in" ? "Walk-in added" : "Time blocked",
            "success",
          );
        }}
        onClose={() => setAdding(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  add: { paddingLeft: 12 },
  dates: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginBottom: 12 },
  date: {
    flex: 1,
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  dateLabel: { fontSize: 13 },
  dateText: { fontSize: 15, fontWeight: "600", marginTop: 1 },
  picker: { paddingHorizontal: 20, marginBottom: 12 },
  list: { paddingBottom: 48 },
  firstSection: { marginTop: -20 },
  more: { fontSize: 14, paddingHorizontal: 20, paddingBottom: 24 },
});
