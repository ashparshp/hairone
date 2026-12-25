import React, { useRef, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import api from "../../../services/api";
import {
  useAdminData,
  useAdminFetch,
  useLoadOnFocus,
  useQueueTab,
} from "../../../components/admin/AdminData";
import {
  AdminButton,
  AdminEmpty,
  AdminGroup,
  AdminHeader,
  AdminListItem,
  AdminRow,
  AdminScreen,
  AdminSection,
  AdminSegments,
  AdminStates,
  TAB_BAR_SPACE,
} from "../../../components/admin/AdminUI";
import { AdminSheet } from "../../../components/admin/AdminSheet";
import {
  formatDate,
  formatRupees,
  getErrorMessage,
  getSettlementStage,
  isSettlementOpen,
  plural,
  sumAmounts,
  type Settlement,
} from "../../../utils/adminDisplay";
import { formatBookingDay } from "../../../utils/bookingDisplay";

type Tab = "todo" | "building" | "done";

type Preview = {
  cutoffDate: string;
  shopCount: number;
  totalPayout: number;
  totalCollection: number;
};

export default function AdminMoney() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { settlements, counts } = useAdminData();
  const unsettled = useAdminFetch<any[]>("/admin/finance", []);
  const [tab, setTab] = useQueueTab<Tab>("todo");

  const [preview, setPreview] = useState<Preview | null>(null);
  const [checking, setChecking] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useLoadOnFocus(settlements.load, unsettled.load);

  const checkBills = async () => {
    setChecking(true);
    try {
      const res = await api.post("/finance/preview-settlements");
      if (!res.data.shopCount) {
        showToast(
          `No completed bookings from before ${formatBookingDay(res.data.cutoffDate)} are left to bill`,
          "info",
        );
        return;
      }
      setPreview(res.data);
      setError("");
      setOpen(true);
    } catch (e) {
      showToast(getErrorMessage(e, "Could not work out the bills"), "error");
    } finally {
      setChecking(false);
    }
  };

  const createBills = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.post("/finance/generate-settlements", undefined);
      const { count = 0, errors, message } = res.data;
      setOpen(false);
      if (errors?.length) {
        showToast(
          `${plural(count, "bill")} created. ${plural(errors.length, "shop")} failed, try again.`,
          "error",
        );
      } else if (count) {
        showToast(`${plural(count, "bill")} created`);
      } else {
        showToast(message || "Nothing was created", "info");
      }
      await Promise.all([settlements.load(), unsettled.load()]);
      if (count) setTab("todo");
    } catch (e) {
      setError(getErrorMessage(e, "The bills were not created. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminScreen>
      <AdminHeader title="Money" />
      <AdminSegments
        items={[
          { key: "todo", label: "To do", count: counts.money },
          { key: "building", label: "Not billed" },
          { key: "done", label: "Done" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "todo" ? (
        <TodoList />
      ) : tab === "building" ? (
        <ScrollView
          ref={list}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={unsettled.refreshing}
              onRefresh={unsettled.refresh}
              tintColor={colors.textMuted}
            />
          }
        >
          <AdminStates list={unsettled}>
            <Unbilled
              shops={unsettled.data}
              checking={checking}
              onCreate={checkBills}
            />
          </AdminStates>
        </ScrollView>
      ) : (
        <DoneList />
      )}

      <AdminSheet
        visible={open}
        title={preview ? `Bill ${plural(preview.shopCount, "shop")} now?` : ""}
        text={
          preview
            ? `This covers completed bookings before ${formatBookingDay(preview.cutoffDate)}.\n\nYou will pay out ${formatRupees(preview.totalPayout)} and collect ${formatRupees(preview.totalCollection)}. No money moves until you send it.`
            : ""
        }
        confirmLabel="Create bills"
        busy={busy}
        error={error}
        onConfirm={createBills}
        onClose={() => setOpen(false)}
      />
    </AdminScreen>
  );
}

function SettlementRow({ item }: { item: Settlement }) {
  const router = useRouter();
  const stage = getSettlementStage(item);
  const note =
    stage === "confirm"
      ? `Says it paid on ${formatDate(item.paymentSubmittedAt)}`
      : stage === "done"
        ? `${item.type === "PAYOUT" ? "You paid" : "They paid"} on ${formatDate(item.completedAt || item.createdAt)}`
        : stage === "failed"
          ? "Failed"
          : `Billed ${formatDate(item.createdAt)}`;
  return (
    <AdminRow
      title={item.shopId?.name || "Deleted shop"}
      titleLines={2}
      subtitle={note}
      value={formatRupees(item.amount)}
      onPress={() => router.push(`/admin/settlement/${item._id}` as any)}
    />
  );
}

function TodoList() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const { settlements } = useAdminData();
  const byStage = (stage: string) =>
    settlements.data.filter((s) => getSettlementStage(s) === stage);
  const groups = [
    { title: "Check this money arrived", items: byStage("confirm") },
    { title: "Pay these shops", items: byStage("pay") },
    { title: "Waiting for shops to pay you", items: byStage("wait") },
  ].filter((group) => group.items.length);

  return (
    <ScrollView
      ref={list}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={settlements.refreshing}
          onRefresh={settlements.refresh}
          tintColor={colors.textMuted}
        />
      }
    >
      <AdminStates list={settlements}>
        {groups.length ? (
          groups.map((group, index) => (
            <View key={group.title} style={index === 0 && styles.firstGroup}>
              <AdminSection
                title={group.title}
                right={formatRupees(sumAmounts(group.items))}
              />
              <AdminGroup>
                {group.items.map((item) => (
                  <SettlementRow key={item._id} item={item} />
                ))}
              </AdminGroup>
            </View>
          ))
        ) : (
          <AdminEmpty
            title="No payments to handle"
            text="Shops are billed every night for bookings from past weeks."
          />
        )}
      </AdminStates>
    </ScrollView>
  );
}

function Unbilled({
  shops,
  checking,
  onCreate,
}: {
  shops: any[];
  checking: boolean;
  onCreate: () => void;
}) {
  const { colors } = useTheme();
  const rows = shops
    .filter((shop) => shop.details?.bookingCount)
    .sort((a, b) => Math.abs(b.totalPending) - Math.abs(a.totalPending));

  if (!rows.length) {
    return (
      <AdminEmpty
        title="Nothing building up"
        text="Completed bookings show here until they are billed."
      />
    );
  }

  return (
    <>
      <Text style={[styles.help, { color: colors.textMuted }]}>
        Completed bookings that are not on a bill yet. Past weeks are billed
        every night, and this week is billed after Sunday.
      </Text>
      <AdminGroup>
        {rows.map((shop) => (
          <AdminRow
            key={shop.shopId}
            title={shop.shopName}
            titleLines={2}
            subtitle={plural(shop.details.bookingCount, "booking")}
            value={formatRupees(Math.abs(shop.totalPending))}
            valueNote={
              shop.totalPending > 0
                ? "You owe"
                : shop.totalPending < 0
                  ? "Owes you"
                  : "Even"
            }
          />
        ))}
      </AdminGroup>
      <AdminButton
        label="Bill past weeks now"
        kind="outline"
        onPress={onCreate}
        busy={checking}
        style={styles.create}
      />
    </>
  );
}

function DoneList() {
  const list = useRef<FlatList<any>>(null);
  useScrollToTop(list);
  const { colors } = useTheme();
  const { settlements } = useAdminData();
  const rows = settlements.data
    .filter((s) => !isSettlementOpen(s))
    .sort((a, b) =>
      (b.completedAt || b.createdAt || "").localeCompare(
        a.completedAt || a.createdAt || "",
      ),
    );
  return (
    <FlatList
      ref={list}
      data={settlements.loading || settlements.failed ? [] : rows}
      keyExtractor={(item) => item._id}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={settlements.refreshing}
          onRefresh={settlements.refresh}
          tintColor={colors.textMuted}
        />
      }
      ListHeaderComponent={
        <AdminStates list={settlements}>
          {rows.length ? null : <AdminEmpty title="No finished payments yet" />}
        </AdminStates>
      }
      renderItem={({ item, index }) => (
        <AdminListItem index={index} count={rows.length}>
          <SettlementRow item={item} />
        </AdminListItem>
      )}
    />
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  firstGroup: { marginTop: -16 },
  help: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 20,
    paddingBottom: 14,
  },
  create: { marginHorizontal: 20, marginTop: 16 },
});
