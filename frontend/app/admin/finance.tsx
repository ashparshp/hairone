import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  TextInput,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X, CreditCard, DollarSign } from "lucide-react-native";
import { FadeInView } from "../../components/AnimatedViews";
import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminHeader,
  AdminScreen,
} from "../../components/admin/AdminUI";
import { Spacing } from "../../constants/Spacing";
import { format } from "date-fns";

export default function AdminFinance() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");
  const [generating, setGenerating] = useState(false);
  const [historyKey, setHistoryKey] = useState(0);

  const handleGenerateSettlements = async () => {
    setGenerating(true);
    try {
      const previewRes = await api.post("/finance/preview-settlements");
      const { cutoffDate, totalPayout, totalCollection, shopCount } =
        previewRes.data;

      Alert.alert(
        "Generate settlements",
        `Settle ${shopCount} shops up to ${cutoffDate}.\n\nPayout: ₹${totalPayout}\nCollection: ₹${totalCollection}\n\nCreate settlement records now?`,
        [
          {
            text: "Cancel",
            style: "cancel",
            onPress: () => setGenerating(false),
          },
          {
            text: "Confirm",
            onPress: async () => {
              try {
                const res = await api.post("/finance/generate-settlements");
                Alert.alert(
                  "Success",
                  res.data.message || "Settlements generated.",
                );
                setActiveTab("history");
                setHistoryKey((k) => k + 1);
              } catch (e: any) {
                Alert.alert(
                  "Error",
                  e.response?.data?.message ||
                    "Failed to generate settlements.",
                );
              } finally {
                setGenerating(false);
              }
            },
          },
        ],
      );
    } catch (e: any) {
      Alert.alert(
        "Error",
        e.response?.data?.message || "Failed to prepare settlements.",
      );
      setGenerating(false);
    }
  };

  return (
    <AdminScreen style={styles.screen}>
      <AdminHeader
        title="Finance (Settlements & Payouts)"
        onBack={() => router.back()}
      />

      <AdminFilterTabs
        tabs={[
          { key: "pending", label: "Pending" },
          { key: "history", label: "Settlements" },
        ]}
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as typeof activeTab)}
      />

      <View style={styles.content}>
        {activeTab === "pending" ? (
          <PendingSettlementsList />
        ) : (
          <SettlementHistoryList refreshKey={historyKey} />
        )}
      </View>

      <TouchableOpacity
        onPress={handleGenerateSettlements}
        disabled={generating}
        activeOpacity={0.9}
        style={[
          styles.fab,
          {
            backgroundColor: colors.tint,
            bottom: Math.max(insets.bottom, 12) + 8,
            shadowColor: colors.tint,
          },
        ]}
      >
        {generating ? (
          <ActivityIndicator color={colors.actionPrimaryText} />
        ) : (
          <Text
            style={[styles.fabText, { color: colors.actionPrimaryText }]}
          >
            Generate settlements
          </Text>
        )}
      </TouchableOpacity>
    </AdminScreen>
  );
}

function PendingSettlementsList() {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any[]>([]);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await api.get("/admin/finance");
      setData(res.data);
    } catch (e) {
      console.log("Error fetching pending stats:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const rows = data.filter((item) => Math.abs(item.totalPending || 0) > 0);

  const renderItem = ({ item, index }: { item: any; index: number }) => {
    const net = item.totalPending;
    const amount = Math.abs(net);
    const payout = net > 0;

    return (
      <FadeInView delay={index * 40}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.cardTop}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.shopName, { color: colors.text }]}>
                {item.shopName}
              </Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {item.details?.bookingCount ?? 0} live bookings
              </Text>
            </View>
            <View style={styles.amountBlock}>
              <Text
                style={[
                  styles.amount,
                  {
                    color: payout
                      ? colors.statusSuccess
                      : colors.statusDanger,
                  },
                ]}
              >
                ₹{amount.toFixed(0)}
              </Text>
              <Text
                style={[
                  styles.typeTag,
                  {
                    color: payout
                      ? colors.statusSuccess
                      : colors.statusDanger,
                  },
                ]}
              >
                {payout ? "Payout" : "Collect"}
              </Text>
            </View>
          </View>
        </View>
      </FadeInView>
    );
  };

  if (loading) {
    return (
      <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
    );
  }

  return (
    <FlatList
      data={rows}
      renderItem={renderItem}
      keyExtractor={(item: any) => item.shopId}
      contentContainerStyle={styles.listWithFab}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={
        <AdminEmptyState message="No pending balances" />
      }
    />
  );
}

function SettlementHistoryList({ refreshKey }: { refreshKey: number }) {
  const { colors } = useTheme();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any[]>([]);
  const [selectedSettlement, setSelectedSettlement] = useState<any>(null);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await api.get("/finance/settlements");
      setData(res.data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [refreshKey]);

  const renderItem = ({ item, index }: { item: any; index: number }) => {
    const isPayout = item.type === "PAYOUT";
    const isCompleted = item.status === "COMPLETED";

    return (
      <FadeInView delay={index * 40}>
        <TouchableOpacity
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => setSelectedSettlement(item)}
          activeOpacity={0.8}
        >
          <View style={styles.cardTop}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.shopName, { color: colors.text }]}>
                {item.shopId?.name || "Unknown shop"}
              </Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {format(new Date(item.createdAt), "dd MMM yyyy")}
              </Text>
              <View style={styles.statusRow}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isCompleted
                        ? colors.statusSuccess
                        : colors.statusWarning,
                    },
                  ]}
                />
                <Text style={[styles.meta, { color: colors.textMuted }]}>
                  {item.status.replace(/_/g, " ").toLowerCase()}
                </Text>
              </View>
            </View>
            <View style={styles.amountBlock}>
              <Text
                style={[
                  styles.amount,
                  {
                    color: isPayout
                      ? colors.statusSuccess
                      : colors.statusDanger,
                  },
                ]}
              >
                {isPayout ? "+" : "-"}₹{item.amount.toFixed(0)}
              </Text>
              <Text style={[styles.typeTag, { color: colors.textMuted }]}>
                {item.type}
              </Text>
            </View>
          </View>
        </TouchableOpacity>
      </FadeInView>
    );
  };

  if (loading) {
    return (
      <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
    );
  }

  return (
    <>
      <FlatList
        data={data}
        renderItem={renderItem}
        keyExtractor={(item: any) => item._id}
        contentContainerStyle={styles.listWithFab}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <AdminEmptyState message="No settlement history" />
        }
      />

      {selectedSettlement ? (
        <SettlementDetailModal
          settlement={selectedSettlement}
          visible
          onClose={() => {
            setSelectedSettlement(null);
            fetchHistory();
          }}
        />
      ) : null}
    </>
  );
}

function SettlementDetailModal({
  settlement,
  visible,
  onClose,
}: {
  settlement: any;
  visible: boolean;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [processing, setProcessing] = useState(false);
  const [details, setDetails] = useState<any>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [transactionId, setTransactionId] = useState("");

  useEffect(() => {
    if (!visible) return;
    setLoadingDetails(true);
    setTransactionId("");
    api
      .get(`/finance/settlements/${settlement._id}`)
      .then((res) => setDetails(res.data))
      .catch((e) => console.log("Failed to fetch details", e))
      .finally(() => setLoadingDetails(false));
  }, [visible, settlement._id]);

  const handleMarkComplete = async () => {
    const txn = transactionId.trim();
    if (txn.length < 4) {
      Alert.alert("Reference required", "Enter the bank/UPI transaction id before completing.");
      return;
    }
    setProcessing(true);
    try {
      await api.post(`/finance/settlements/${settlement._id}/complete`, {
        transactionId: txn,
      });
      Alert.alert("Done", "Settlement marked as completed.");
      onClose();
    } catch (e: any) {
      Alert.alert("Error", e.response?.data?.message || "Failed to update status.");
    } finally {
      setProcessing(false);
    }
  };

  const isPayout = settlement.type === "PAYOUT";
  const canComplete =
    settlement.status !== "COMPLETED" && settlement.status !== "FAILED";

  let totalOnlineRevenue = 0;
  let totalCashCommission = 0;
  if (details?.bookings) {
    details.bookings.forEach((b: any) => {
      if (b.amountCollectedBy === "ADMIN") {
        totalOnlineRevenue += b.barberNetRevenue || 0;
      } else {
        totalCashCommission += b.adminNetRevenue || 0;
      }
    });
  }

  const net = totalOnlineRevenue - totalCashCommission;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        style={[styles.modalRoot, { backgroundColor: colors.background }]}
      >
        <View style={styles.modalHeader}>
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            Settlement
          </Text>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <X size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.modalScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <View
              style={[
                styles.heroIcon,
                {
                  backgroundColor: isPayout
                    ? colors.statusSuccessSoft
                    : colors.statusDangerSoft,
                },
              ]}
            >
              {isPayout ? (
                <DollarSign color={colors.statusSuccess} size={26} />
              ) : (
                <CreditCard color={colors.statusDanger} size={26} />
              )}
            </View>
            <Text style={[styles.heroType, { color: colors.textMuted }]}>
              {settlement.type}
            </Text>
            <Text style={[styles.heroAmount, { color: colors.text }]}>
              ₹{settlement.amount.toFixed(2)}
            </Text>
            <Text style={[styles.meta, { color: colors.textMuted }]}>
              {format(new Date(settlement.createdAt), "dd MMM yyyy · hh:mm a")}
            </Text>
            <Text style={[styles.statusLabel, { color: colors.text }]}>
              {settlement.status.replace(/_/g, " ")}
            </Text>
          </View>

          <View
            style={[
              styles.infoCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <InfoRow
              label="Shop"
              value={settlement.shopId?.name || "—"}
              colors={colors}
            />
            <InfoRow
              label="Notes"
              value={settlement.notes || "Auto-generated"}
              colors={colors}
            />

            {!loadingDetails && details ? (
              <View
                style={[styles.calcBlock, { borderTopColor: colors.border }]}
              >
                <Text style={[styles.calcTitle, { color: colors.text }]}>
                  Breakdown
                </Text>
                <InfoRow
                  label="Online held"
                  value={`+₹${totalOnlineRevenue.toFixed(2)}`}
                  valueColor={colors.statusSuccess}
                  colors={colors}
                />
                <InfoRow
                  label="Cash commission"
                  value={`-₹${totalCashCommission.toFixed(2)}`}
                  valueColor={colors.statusDanger}
                  colors={colors}
                />
                <InfoRow
                  label="Net"
                  value={`${net >= 0 ? "+" : "-"}₹${Math.abs(net).toFixed(2)}`}
                  bold
                  colors={colors}
                />
              </View>
            ) : null}
          </View>

          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            Bookings
          </Text>

          {loadingDetails ? (
            <ActivityIndicator color={colors.tint} style={{ marginTop: 16 }} />
          ) : details?.bookings?.length ? (
            details.bookings.map((b: any, i: number) => (
              <View
                key={b._id || i}
                style={[
                  styles.bookingRow,
                  { borderColor: colors.border, backgroundColor: colors.card },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.bookingDate, { color: colors.text }]}>
                    {format(new Date(b.date), "dd MMM")} · {b.startTime}
                  </Text>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>
                    ₹{b.finalPrice}
                  </Text>
                </View>
                <Text
                  style={[styles.meta, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {b.serviceNames?.join(", ")}
                </Text>
                <View style={[styles.cardTop, { marginTop: 4 }]}>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color:
                        b.amountCollectedBy === "ADMIN"
                          ? colors.statusSuccess
                          : colors.statusWarning,
                    }}
                  >
                    {b.amountCollectedBy === "ADMIN" ? "Online" : "Cash"}
                  </Text>
                  <Text style={[styles.meta, { color: colors.textMuted }]}>
                    Net ₹
                    {b.amountCollectedBy === "ADMIN"
                      ? b.barberNetRevenue
                      : b.adminNetRevenue}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <Text
              style={[
                styles.meta,
                { color: colors.textMuted, textAlign: "center" },
              ]}
            >
              No booking details
            </Text>
          )}
        </ScrollView>

        {canComplete ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.background,
                borderTopColor: colors.border,
              },
            ]}
          >
            <TextInput
              value={transactionId}
              onChangeText={setTransactionId}
              placeholder="Transaction / UPI reference"
              placeholderTextColor={colors.textMuted}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                color: colors.text,
                borderRadius: 10,
                paddingHorizontal: 14,
                paddingVertical: 12,
                marginBottom: 10,
              }}
              autoCapitalize="characters"
            />
            {details?.paymentReference ? (
              <Text style={{ color: colors.textMuted, marginBottom: 8, fontSize: 12 }}>
                Shop submitted: {details.paymentReference}
              </Text>
            ) : null}
            <TouchableOpacity
              style={[styles.fullBtn, { backgroundColor: colors.tint }]}
              onPress={handleMarkComplete}
              disabled={processing}
            >
              {processing ? (
                <ActivityIndicator color={colors.actionPrimaryText} />
              ) : (
                <Text
                  style={[
                    styles.fullBtnText,
                    { color: colors.actionPrimaryText },
                  ]}
                >
                  {isPayout ? "Mark payout sent" : "Confirm collection received"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function InfoRow({
  label,
  value,
  valueColor,
  bold,
  colors,
}: {
  label: string;
  value: string;
  valueColor?: string;
  bold?: boolean;
  colors: any;
}) {
  return (
    <View style={styles.infoRow}>
      <Text style={[styles.meta, { color: colors.textMuted, flex: 1 }]}>
        {label}
      </Text>
      <Text
        style={{
          color: valueColor || colors.text,
          fontWeight: bold ? "800" : "600",
          fontSize: 13,
          maxWidth: "58%",
          textAlign: "right",
        }}
        numberOfLines={2}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  fab: {
    position: "absolute",
    alignSelf: "center",
    left: Spacing.xl,
    right: Spacing.xl,
    minHeight: 54,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 10,
  },
  fabText: {
    fontWeight: "800",
    fontSize: 16,
  },
  listWithFab: {
    paddingBottom: 100,
  },
  card: {
    padding: Spacing.lg,
    borderRadius: Spacing.round.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  shopName: {
    fontWeight: "700",
    fontSize: 16,
  },
  meta: {
    fontSize: 12,
    marginTop: 2,
  },
  amountBlock: {
    alignItems: "flex-end",
  },
  amount: {
    fontSize: 17,
    fontWeight: "800",
  },
  typeTag: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 2,
    textTransform: "uppercase",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  modalRoot: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "800",
  },
  modalScroll: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 120,
  },
  hero: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  heroType: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: "800",
    marginTop: 4,
  },
  statusLabel: {
    marginTop: Spacing.sm,
    fontSize: 13,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  infoCard: {
    borderWidth: 1,
    borderRadius: Spacing.round.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
    gap: 12,
  },
  calcBlock: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  calcTitle: {
    fontWeight: "700",
    marginBottom: Spacing.sm,
    fontSize: 13,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  bookingRow: {
    borderWidth: 1,
    borderRadius: Spacing.round.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  bookingDate: {
    fontWeight: "700",
    fontSize: 13,
  },
  footer: {
    padding: Spacing.xl,
    borderTopWidth: 1,
  },
  fullBtn: {
    minHeight: 52,
    borderRadius: Spacing.round.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  fullBtnText: {
    fontWeight: "700",
    fontSize: 16,
  },
});
