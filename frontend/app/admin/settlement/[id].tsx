import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../../context/ThemeContext";
import { useToast } from "../../../context/ToastContext";
import api from "../../../services/api";
import {
  useAdminData,
  useAdminFetch,
  useLoadOnFocus,
} from "../../../components/admin/AdminData";
import {
  AdminButton,
  AdminGroup,
  AdminHeader,
  AdminInfo,
  AdminRow,
  AdminScreen,
  AdminSection,
  AdminStates,
  useToneColor,
  type Tone,
} from "../../../components/admin/AdminUI";
import { AdminSheet } from "../../../components/admin/AdminSheet";
import {
  formatDate,
  formatRupees,
  getErrorMessage,
  getSettlementStage,
  type Settlement,
  type SettlementStage,
} from "../../../utils/adminDisplay";
import {
  formatBookingDay,
  formatServices,
  getPrice,
} from "../../../utils/bookingDisplay";
import { parseDay } from "../../../utils/date";

const FIRST_ROWS = 10;

const STAGES: Record<SettlementStage, { label: string; tone: Tone }> = {
  confirm: { label: "Shop says it paid", tone: "warning" },
  pay: { label: "You need to pay this", tone: "warning" },
  wait: { label: "Waiting for the shop to pay you", tone: "muted" },
  done: { label: "Done", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

export default function AdminSettlement() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { settlements } = useAdminData();
  const details = useAdminFetch<Settlement | null>(
    `/finance/settlements/${id}`,
    null,
  );
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useLoadOnFocus(details.load);

  const item = details.data;
  const stage = item ? getSettlementStage(item) : null;
  const isPayout = item?.type === "PAYOUT";
  const shopName = item?.shopId?.name || "Deleted shop";
  const canFinish = stage === "pay" || stage === "confirm" || stage === "wait";

  const ask = () => {
    setReference(item?.paymentReference || "");
    setError("");
    setOpen(true);
  };

  const finish = async () => {
    setBusy(true);
    setError("");
    try {
      await api.post(`/finance/settlements/${id}/complete`, {
        transactionId: reference.trim(),
      });
      setOpen(false);
      showToast(
        isPayout ? "Marked as paid" : `Payment from ${shopName} confirmed`,
      );
      await Promise.all([details.load(), settlements.load()]);
    } catch (e) {
      setError(getErrorMessage(e, "That was not saved. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminScreen>
      <AdminHeader
        title={isPayout ? "Payment to shop" : item ? "Payment from shop" : ""}
        onBack={() => router.back()}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <AdminStates list={details}>
          {item && stage ? (
            <>
              <Summary item={item} stage={stage} shopName={shopName} />
              <Bookings
                item={item}
                showAll={showAll}
                onShowAll={() => setShowAll(true)}
              />
            </>
          ) : null}
        </AdminStates>
      </ScrollView>

      {canFinish ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.background,
              borderTopColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <AdminButton
            label={isPayout ? "I have paid this" : "The money arrived"}
            onPress={ask}
          />
        </View>
      ) : null}

      <AdminSheet
        visible={open}
        title={
          isPayout
            ? `Paid ${formatRupees(item?.amount)} to ${shopName}?`
            : `Got ${formatRupees(item?.amount)} from ${shopName}?`
        }
        text={
          isPayout
            ? "Send the money first. This only records it and cannot be undone."
            : "Check your bank first. This closes the bill and cannot be undone."
        }
        confirmLabel={isPayout ? "Mark as paid" : "Confirm"}
        busy={busy}
        disabled={reference.trim().length < 4}
        error={error}
        input={{
          label: "Bank or UPI reference",
          value: reference,
          onChange: setReference,
          placeholder: "At least 4 characters",
          maxLength: 120,
        }}
        onConfirm={finish}
        onClose={() => setOpen(false)}
      />
    </AdminScreen>
  );
}

function Summary({
  item,
  stage,
  shopName,
}: {
  item: Settlement;
  stage: SettlementStage;
  shopName: string;
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const { label, tone } = STAGES[stage];
  const isPayout = item.type === "PAYOUT";
  const bookings = item.bookings || [];

  // The bill is the shop's share minus the cash it already holds, so the cash
  // is worked back from the billed amount and the lines always add up.
  const share = bookings.reduce(
    (sum: number, b: any) => sum + (b.barberNetRevenue || 0),
    0,
  );
  const cashHeld = share - (isPayout ? item.amount : -item.amount);

  const start = formatDate(parseDay(item.dateRange?.start));
  const end = formatDate(parseDay(item.dateRange?.end));

  return (
    <>
      <View style={styles.hero}>
        <Text style={[styles.shop, { color: colors.text }]}>{shopName}</Text>
        <Text style={[styles.amount, { color: colors.text }]}>
          {formatRupees(item.amount)}
        </Text>
        <Text style={[styles.stage, { color: toneColor(tone) }]}>{label}</Text>
      </View>

      {bookings.length ? (
        <AdminGroup>
          <AdminInfo
            label="Shop's share of bookings"
            value={formatRupees(share)}
          />
          <AdminInfo
            label="Cash the shop already took"
            value={formatRupees(cashHeld)}
          />
          <AdminInfo
            label={isPayout ? "You pay the shop" : "The shop pays you"}
            value={formatRupees(item.amount)}
            strong
          />
        </AdminGroup>
      ) : null}

      <AdminSection title="Details" />
      <AdminGroup>
        {start ? (
          <AdminInfo
            label="Bookings from"
            value={start === end ? start : `${start} to ${end}`}
          />
        ) : null}
        <AdminInfo label="Billed on" value={formatDate(item.createdAt)} />
        {item.paymentReference ? (
          <AdminInfo label="Shop's reference" value={item.paymentReference} />
        ) : null}
        {item.paymentSubmittedAt ? (
          <AdminInfo
            label="Shop says it paid"
            value={formatDate(item.paymentSubmittedAt)}
          />
        ) : null}
        {item.transactionId ? (
          <AdminInfo label="Your reference" value={item.transactionId} />
        ) : null}
        {item.completedAt ? (
          <AdminInfo label="Closed on" value={formatDate(item.completedAt)} />
        ) : null}
        {item.shopId?._id ? (
          <AdminRow
            title="Open shop"
            subtitle="Owner's phone and earnings"
            onPress={() =>
              router.push(`/admin/shop/${item.shopId?._id}` as any)
            }
          />
        ) : null}
      </AdminGroup>
    </>
  );
}

function Bookings({
  item,
  showAll,
  onShowAll,
}: {
  item: Settlement;
  showAll: boolean;
  onShowAll: () => void;
}) {
  const bookings = item.bookings || [];
  if (!bookings.length) return null;
  const visible = showAll ? bookings : bookings.slice(0, FIRST_ROWS);
  return (
    <>
      <AdminSection title="Bookings" right={String(bookings.length)} />
      <AdminGroup>
        {visible.map((b: any) => (
          <AdminRow
            key={b._id}
            title={formatServices(b) || "Booking"}
            subtitle={`${formatBookingDay(b.date)}, ${b.startTime}`}
            value={formatRupees(getPrice(b))}
            valueNote={
              b.amountCollectedBy === "ADMIN" ? "Paid online" : "Paid at shop"
            }
          />
        ))}
      </AdminGroup>
      {visible.length < bookings.length ? (
        <AdminButton
          label={`Show all ${bookings.length}`}
          kind="outline"
          onPress={onShowAll}
          style={styles.more}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 32 },
  hero: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 22 },
  shop: { fontSize: 17, fontWeight: "600" },
  amount: {
    fontSize: 40,
    lineHeight: 48,
    fontWeight: "700",
    letterSpacing: -1,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
  stage: { fontSize: 15, fontWeight: "600", marginTop: 2 },
  more: { marginHorizontal: 20, marginTop: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1 },
});
