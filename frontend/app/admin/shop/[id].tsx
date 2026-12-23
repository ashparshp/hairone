import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { startOfMonth, startOfWeek, startOfYear, subMonths } from "date-fns";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import api from "../../../services/api";
import {
  useAdminFetch,
  useLoadOnFocus,
} from "../../../components/admin/AdminData";
import {
  AdminButton,
  AdminEmpty,
  AdminGroup,
  AdminHeader,
  AdminInfo,
  AdminRow,
  AdminScreen,
  AdminSection,
  AdminStates,
  CallButton,
  type Tone,
} from "../../../components/admin/AdminUI";
import { AdminSheet } from "../../../components/admin/AdminSheet";
import { RemoteImage } from "../../../components/RemoteImage";
import {
  formatDate,
  formatRupees,
  getErrorMessage,
  plural,
} from "../../../utils/adminDisplay";
import {
  formatBookingDay,
  formatServices,
  getPrice,
} from "../../../utils/bookingDisplay";
import {
  formatLocalDate,
  getIndiaDay,
  indiaToday,
  parseDay,
} from "../../../utils/date";

const FIRST_ROWS = 5;

const TYPES: Record<string, string> = {
  male: "Men",
  female: "Women",
  unisex: "Everyone",
};

const BOOKING_STATUS: Record<string, { label: string; tone: Tone }> = {
  upcoming: { label: "Upcoming", tone: "muted" },
  pending: { label: "Not accepted yet", tone: "warning" },
  "checked-in": { label: "In the chair", tone: "success" },
  completed: { label: "Completed", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "muted" },
  "no-show": { label: "Did not come", tone: "muted" },
  missed: { label: "Missed", tone: "muted" },
  blocked: { label: "Blocked time", tone: "muted" },
};

export default function AdminShop() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();

  // The public shop endpoint hides suspended shops, so read the admin list.
  const shops = useAdminFetch<any[]>("/admin/shops", []);
  const bookings = useAdminFetch<any[]>(`/admin/shops/${id}/bookings`, []);
  const [showAll, setShowAll] = useState(false);
  const [refreshes, setRefreshes] = useState(0);

  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLoadOnFocus(shops.load, bookings.load);

  const shop = shops.data.find((s) => s._id === id);
  const owner = shop?.ownerId;
  const suspended = Boolean(shop?.isDisabled);

  const ask = () => {
    setReason("");
    setError("");
    setOpen(true);
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      if (suspended) {
        await api.post(`/admin/shops/${id}/activate`);
        showToast(`${shop.name} is live again`);
      } else {
        const res = await api.post(`/admin/shops/${id}/suspend`, {
          reason: reason.trim(),
        });
        const cancelled = res.data?.cancelledBookings || 0;
        showToast(
          cancelled
            ? `${shop.name} suspended, ${plural(cancelled, "booking")} cancelled`
            : `${shop.name} suspended`,
        );
      }
      setOpen(false);
      await Promise.all([shops.load(), bookings.load()]);
    } catch (e) {
      setError(getErrorMessage(e, "That did not go through. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const rows = showAll ? bookings.data : bookings.data.slice(0, FIRST_ROWS);

  return (
    <AdminScreen>
      <AdminHeader title="" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={shops.refreshing}
            onRefresh={() => {
              bookings.load();
              shops.refresh();
              setRefreshes((n) => n + 1);
            }}
            tintColor={colors.textMuted}
          />
        }
      >
        <AdminStates list={shops}>
          {!shop ? (
            <AdminEmpty title="This shop no longer exists" />
          ) : (
            <>
              <View style={styles.hero}>
                <RemoteImage uri={shop.image} style={styles.image} />
                <View style={styles.heroText}>
                  <Text
                    style={[styles.name, { color: colors.text }]}
                    accessibilityRole="header"
                  >
                    {shop.name}
                  </Text>
                  <Text style={[styles.body, { color: colors.textMuted }]}>
                    {shop.address}
                  </Text>
                  <Text
                    style={[
                      styles.status,
                      {
                        color: suspended
                          ? colors.statusDanger
                          : colors.statusSuccess,
                      },
                    ]}
                  >
                    {suspended ? "Suspended" : "Live"}
                    {shop.reviewCount ? (
                      <Text
                        style={[styles.rating, { color: colors.textMuted }]}
                      >
                        {`   Rated ${Number(shop.rating).toFixed(1)} (${shop.reviewCount})`}
                      </Text>
                    ) : null}
                  </Text>
                </View>
              </View>

              <AdminGroup>
                <AdminRow
                  title={owner?.name || "Owner"}
                  subtitle={owner?.phone || "No phone number"}
                  note={owner?.email}
                  right={<CallButton phone={owner?.phone} name={owner?.name} />}
                />
              </AdminGroup>

              <Earnings
                shopId={id}
                createdAt={shop.createdAt}
                refreshes={refreshes}
              />

              <AdminSection
                title="Latest bookings"
                right={
                  bookings.data.length > FIRST_ROWS && !showAll
                    ? `${FIRST_ROWS} of ${bookings.data.length === 50 ? "last 50" : bookings.data.length}`
                    : undefined
                }
              />
              <AdminStates list={bookings}>
                {rows.length ? (
                  <AdminGroup>
                    {rows.map((b) => {
                      const status = BOOKING_STATUS[b.status];
                      const blocked = b.status === "blocked";
                      return (
                        <AdminRow
                          key={b._id}
                          title={
                            blocked
                              ? "Time blocked by shop"
                              : b.userId?.name ||
                                (b.type === "online"
                                  ? "Deleted account"
                                  : "Walk-in customer")
                          }
                          subtitle={formatServices(b) || b.notes}
                          note={`${formatBookingDay(b.date)}, ${b.startTime}`}
                          value={blocked ? undefined : formatRupees(getPrice(b))}
                          valueNote={blocked ? undefined : status?.label || b.status}
                          valueNoteTone={status?.tone}
                        />
                      );
                    })}
                  </AdminGroup>
                ) : (
                  <Text style={[styles.none, { color: colors.textMuted }]}>
                    No bookings yet
                  </Text>
                )}
                {rows.length < bookings.data.length ? (
                  <AdminButton
                    label="Show more"
                    kind="outline"
                    onPress={() => setShowAll(true)}
                    style={styles.wide}
                  />
                ) : null}
              </AdminStates>

              <AdminSection title="Setup" />
              <AdminGroup>
                <AdminInfo label="For" value={TYPES[shop.type] || "Everyone"} />
                <AdminInfo
                  label="Gap between bookings"
                  value={shop.bufferTime ? `${shop.bufferTime} min` : "None"}
                />
                <AdminInfo
                  label="New bookings"
                  value={
                    shop.autoApproveBookings
                      ? "Accepted automatically"
                      : "Accepted by the shop"
                  }
                />
                {shop.createdAt ? (
                  <AdminInfo
                    label="Joined"
                    value={formatDate(shop.createdAt)}
                  />
                ) : null}
                {suspended ? null : (
                  <AdminRow
                    title="Photos"
                    subtitle={
                      shop.gallery?.length
                        ? plural(shop.gallery.length, "photo")
                        : "None added"
                    }
                    onPress={() =>
                      router.push({
                        pathname: "/salon/manage-gallery",
                        params: { shopId: id },
                      } as any)
                    }
                  />
                )}
              </AdminGroup>

              <AdminButton
                label={suspended ? "Bring shop back" : "Suspend shop"}
                kind={suspended ? "primary" : "dangerOutline"}
                onPress={ask}
                style={styles.suspend}
              />
            </>
          )}
        </AdminStates>
      </ScrollView>

      <AdminSheet
        visible={open}
        title={
          suspended
            ? `Bring ${shop?.name} back?`
            : `Suspend ${shop?.name || "shop"}?`
        }
        text={
          suspended
            ? "Customers can find and book it again. Bookings that were cancelled stay cancelled."
            : "Customers will not see it, and its upcoming bookings are cancelled. You can bring the shop back later, but not those bookings."
        }
        confirmLabel={suspended ? "Bring back" : "Suspend"}
        danger={!suspended}
        busy={busy}
        disabled={!suspended && !reason.trim()}
        error={error}
        input={
          suspended
            ? undefined
            : {
                label: "Reason",
                value: reason,
                onChange: setReason,
                placeholder: "For example: repeated complaints",
                multiline: true,
                maxLength: 200,
              }
        }
        onConfirm={submit}
        onClose={() => setOpen(false)}
      />
    </AdminScreen>
  );
}

type RangeKey = "week" | "month" | "lastMonth" | "year" | "all" | "custom";

const RANGES: { key: RangeKey; label: string }[] = [
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "lastMonth", label: "Last month" },
  { key: "year", label: "This year" },
  { key: "all", label: "All time" },
  { key: "custom", label: "Pick dates" },
];

const getRange = (key: RangeKey, createdAt?: string): [Date, Date] => {
  const now = parseDay(getIndiaDay()) || new Date();
  const month = startOfMonth(now);
  switch (key) {
    case "week":
      return [startOfWeek(now, { weekStartsOn: 1 }), now];
    case "lastMonth":
      return [
        subMonths(month, 1),
        new Date(now.getFullYear(), now.getMonth(), 0),
      ];
    case "year":
      return [startOfYear(now), now];
    case "all":
      return [
        (createdAt && parseDay(indiaToday(Date.parse(createdAt)))) ||
          new Date(2020, 0, 1),
        now,
      ];
    default:
      return [month, now];
  }
};

function Earnings({
  shopId,
  createdAt,
  refreshes,
}: {
  shopId: string;
  createdAt?: string;
  /** Goes up each time the page is pulled down. */
  refreshes: number;
}) {
  const { colors } = useTheme();
  const [range, setRange] = useState<RangeKey>("month");
  const [dates, setDates] = useState<[Date, Date]>(() => getRange("month"));
  const [picking, setPicking] = useState<0 | 1 | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);

  const startDate = formatLocalDate(dates[0]);
  const endDate = formatLocalDate(dates[1]);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setFailed(false);
    setStats(null);
    try {
      const res = await api.get(`/shops/${shopId}/revenue`, {
        params: { startDate, endDate },
      });
      if (request === latest.current) setStats(res.data);
    } catch {
      if (request === latest.current) setFailed(true);
    }
  }, [shopId, startDate, endDate]);

  useEffect(() => {
    load();
  }, [load, refreshes]);

  const choose = (key: RangeKey) => {
    setRange(key);
    setPicking(null);
    if (key !== "custom") setDates(getRange(key, createdAt));
  };

  const pickDate = (index: 0 | 1, date: Date) =>
    setDates(([start, end]) => {
      // Keep the two dates in order whichever one is moved.
      if (index === 0) return [date, date > end ? date : end];
      return [date < start ? date : start, date];
    });

  // Positive means the shop owes the platform.
  const owed = stats?.pendingSettlement || 0;

  return (
    <>
      <AdminSection title="Shop earnings" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        {RANGES.map(({ key, label }) => {
          const active = key === range;
          return (
            <TouchableOpacity
              key={key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.buttonBackground : colors.card,
                  borderColor: active ? colors.buttonBackground : colors.border,
                },
              ]}
              onPress={() => choose(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: active ? colors.buttonText : colors.text },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <AdminGroup>
        <View style={styles.earned}>
          {range === "custom" ? (
            <View style={styles.dates}>
              {([0, 1] as const).map((index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.date,
                    {
                      borderColor:
                        picking === index ? colors.text : colors.borderSoft,
                    },
                  ]}
                  onPress={() => setPicking(picking === index ? null : index)}
                  accessibilityRole="button"
                >
                  <Text style={[styles.dateLabel, { color: colors.textMuted }]}>
                    {index === 0 ? "From" : "To"}
                  </Text>
                  <Text style={[styles.dateText, { color: colors.text }]}>
                    {formatDate(dates[index])}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          {picking !== null ? (
            <DateTimePicker
              value={dates[picking]}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              maximumDate={new Date()}
              onChange={(event, date) => {
                const index = picking;
                if (Platform.OS !== "ios") setPicking(null);
                if (event.type !== "dismissed" && date) pickDate(index, date);
              }}
            />
          ) : null}
          {failed ? (
            <TouchableOpacity
              style={styles.failed}
              onPress={load}
              accessibilityRole="button"
            >
              <Text style={[styles.body, { color: colors.statusDanger }]}>
                Did not load. Tap to try again.
              </Text>
            </TouchableOpacity>
          ) : (
            <>
              <Text
                style={[
                  styles.earnedValue,
                  { color: stats ? colors.text : colors.iconInactive },
                ]}
              >
                {stats ? formatRupees(stats.custom) : "₹ –"}
              </Text>
              <Text style={[styles.body, { color: colors.textMuted }]}>
                After your commission
              </Text>
            </>
          )}
        </View>
        {stats && Math.abs(owed) >= 0.01 ? (
          <AdminInfo
            label={
              owed > 0 ? "Owes you, not billed yet" : "You owe, not billed yet"
            }
            value={formatRupees(Math.abs(owed))}
          />
        ) : null}
      </AdminGroup>
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 48 },
  hero: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  image: { width: 84, height: 84, borderRadius: 18 },
  heroText: { flex: 1 },
  name: { fontSize: 22, lineHeight: 27, fontWeight: "700", letterSpacing: -0.4 },
  body: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  status: { fontSize: 14, fontWeight: "600", marginTop: 6 },
  rating: { fontWeight: "400" },
  none: { fontSize: 15, paddingHorizontal: 20 },
  wide: { marginHorizontal: 20, marginTop: 12 },
  suspend: { marginHorizontal: 20, marginTop: 28 },
  chips: { paddingHorizontal: 20, gap: 8, paddingBottom: 12 },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: { fontSize: 14, fontWeight: "600" },
  earned: { padding: 16 },
  earnedValue: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700",
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
  },
  dates: { flexDirection: "row", gap: 10, marginBottom: 14 },
  date: {
    flex: 1,
    minHeight: 54,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  dateLabel: { fontSize: 12 },
  dateText: { fontSize: 15, fontWeight: "600", marginTop: 1 },
  failed: { minHeight: 44, justifyContent: "center" },
});
