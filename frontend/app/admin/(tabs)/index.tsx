import React, { useRef } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { Settings } from "lucide-react-native";
import { useTheme } from "../../../context/ThemeContext";
import {
  useAdminData,
  useAdminFetch,
  useLoadOnFocus,
} from "../../../components/admin/AdminData";
import {
  AdminError,
  AdminGroup,
  AdminHeader,
  AdminInfo,
  AdminRow,
  AdminScreen,
  AdminSection,
  AdminSkeleton,
  AdminStale,
  TAB_BAR_SPACE,
} from "../../../components/admin/AdminUI";
import { NotLoaded } from "../../../components/ui/NotLoaded";
import { IconButton } from "../../../components/ui/Kit";
import {
  formatAgo,
  formatCount,
  formatRupees,
  getSettlementStage,
  needsReply,
  plural,
  sumAmounts,
} from "../../../utils/adminDisplay";

type Task = {
  key: string;
  title: string;
  detail: string;
  open: () => void;
};

const oldest = (items: any[], field: (item: any) => string | undefined) =>
  items
    .map(field)
    .filter(Boolean)
    .sort()[0];

export default function AdminHome() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const router = useRouter();
  const { requests, tickets, settlements } = useAdminData();
  const stats = useAdminFetch<any>("/admin/stats", null);

  useLoadOnFocus(requests.load, tickets.load, settlements.load, stats.load);

  const queues = [requests, tickets, settlements];
  const loading = queues.some((q) => q.loading);
  const failed = queues.some((q) => q.failed);
  const stale = queues.some((q) => q.stale) || stats.stale;
  const reload = () =>
    [...queues, stats].forEach((q) => {
      q.load();
    });

  const toConfirm = settlements.data.filter(
    (s) => getSettlementStage(s) === "confirm",
  );
  const toPay = settlements.data.filter((s) => getSettlementStage(s) === "pay");
  const toAnswer = tickets.data.filter(needsReply);

  // The changing param puts the tab back on its "to do" list.
  const openQueue = (pathname: string) =>
    router.navigate({
      pathname,
      params: { focus: String(Date.now()) },
    } as any);

  const tasks: Task[] = [];
  if (requests.data.length) {
    const since = oldest(requests.data, (r) => r.applicationSubmittedAt);
    tasks.push({
      key: "requests",
      title: `Review ${plural(requests.data.length, "partner request")}`,
      detail:
        requests.data.length === 1
          ? requests.data[0].businessName || requests.data[0].name || ""
          : since
            ? `Oldest: ${formatAgo(since).toLowerCase()}`
            : "",
      open: () => openQueue("/admin/approvals"),
    });
  }
  if (toConfirm.length) {
    tasks.push({
      key: "confirm",
      title: `Confirm ${plural(toConfirm.length, "payment")} from shops`,
      detail: `${formatRupees(sumAmounts(toConfirm))} to check in your bank`,
      open: () => openQueue("/admin/finance"),
    });
  }
  if (toPay.length) {
    tasks.push({
      key: "pay",
      title: `Pay ${plural(toPay.length, "shop")}`,
      detail: `${formatRupees(sumAmounts(toPay))} to send`,
      open: () => openQueue("/admin/finance"),
    });
  }
  if (toAnswer.length) {
    tasks.push({
      key: "support",
      title: `Answer ${plural(toAnswer.length, "message")}`,
      detail:
        toAnswer.length === 1
          ? toAnswer[0].subject
          : `Oldest: ${formatAgo(
              oldest(toAnswer, (t) => t.updatedAt),
            ).toLowerCase()}`,
      open: () => openQueue("/admin/support"),
    });
  }

  return (
    <AdminScreen>
      <AdminHeader
        title="Home"
        right={
          <IconButton
            icon={Settings}
            label="Settings"
            onPress={() => router.push("/admin/settings")}
            style={styles.settings}
          />
        }
      />
      <ScrollView
        ref={list}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={stats.refreshing}
            onRefresh={() => {
              queues.forEach((q) => q.load());
              stats.refresh();
            }}
            tintColor={colors.textMuted}
          />
        }
      >
        {stale ? <AdminStale onRetry={reload} /> : null}

        {loading ? (
          <AdminSkeleton rows={3} />
        ) : (
          <>
            {tasks.length ? (
              <>
                <Text style={[styles.lead, { color: colors.textMuted }]}>
                  Waiting for you
                </Text>
                <AdminGroup>
                  {tasks.map((task) => (
                    <AdminRow
                      key={task.key}
                      title={task.title}
                      subtitle={task.detail}
                      onPress={task.open}
                    />
                  ))}
                </AdminGroup>
              </>
            ) : !failed ? (
              <AdminGroup>
                <View style={styles.clear}>
                  <Text style={[styles.clearTitle, { color: colors.text }]}>
                    You are all caught up
                  </Text>
                  <Text style={[styles.clearText, { color: colors.textMuted }]}>
                    New requests, payments and messages will show here.
                  </Text>
                </View>
              </AdminGroup>
            ) : null}
            {failed ? (
              <AdminError
                title="Some of your work did not load"
                onRetry={reload}
              />
            ) : null}
          </>
        )}

        <AdminSection title="All time" />
        {stats.loading ? (
          <AdminSkeleton rows={2} />
        ) : stats.failed ? (
          <AdminGroup>
            <View style={styles.failed}>
              <NotLoaded text="The totals did not load." onRetry={stats.load} />
            </View>
          </AdminGroup>
        ) : (
          <AdminGroup>
            <View style={styles.hero}>
              <Text style={[styles.heroLabel, { color: colors.textMuted }]}>
                Value of completed bookings
              </Text>
              <Text
                style={[styles.heroValue, { color: colors.text }]}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {formatRupees(stats.data?.totalRevenue)}
              </Text>
            </View>
            <AdminInfo
              label="Bookings completed"
              value={`${formatCount(stats.data?.completedBookings)} of ${formatCount(stats.data?.totalBookings)}`}
            />
            <AdminInfo label="Shops" value={formatCount(stats.data?.shops)} />
            <AdminInfo
              label="Shop owners"
              value={formatCount(stats.data?.owners)}
            />
            <AdminInfo
              label="Customers"
              value={formatCount(stats.data?.users)}
            />
          </AdminGroup>
        )}
      </ScrollView>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  settings: { marginRight: -10 },
  failed: { padding: 16 },
  lead: { fontSize: 15, paddingHorizontal: 20, paddingBottom: 12 },
  clear: { paddingHorizontal: 16, paddingVertical: 20 },
  clearTitle: { fontSize: 18, fontWeight: "700" },
  clearText: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  hero: { paddingHorizontal: 16, paddingVertical: 18 },
  heroLabel: { fontSize: 14 },
  heroValue: {
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -0.8,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
});
