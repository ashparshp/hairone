import { useRouter } from "expo-router";
import { Wallet } from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { PaymentDetails } from "../../components/owner/PaymentDetails";
import {
  formatPeriod,
  getPaymentStatus,
  isPayout,
  sumOpen,
} from "../../components/owner/payments";
import {
  Button,
  Empty,
  Failed,
  Group,
  Header,
  InfoRow,
  ListItem,
  ListSkeleton,
  Row,
  Screen,
  Section,
  Segments,
  Stale,
} from "../../components/ui/Kit";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { formatRupees, type Settlement } from "../../utils/adminDisplay";
import { getMyShopId } from "../../utils/shop";

type Tab = "overview" | "payments";

export default function ShopRevenueStats() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  return (
    <Screen>
      <Header title="Revenue" onBack={() => router.back()} />
      <Segments<Tab>
        items={[
          { key: "overview", label: "Overview" },
          { key: "payments", label: "Payments" },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />
      {activeTab === "overview" ? (
        <RevenueOverview onOpenPayments={() => setActiveTab("payments")} />
      ) : (
        <PaymentsList />
      )}
    </Screen>
  );
}

function RevenueOverview({ onOpenPayments }: { onOpenPayments: () => void }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const shopId = getMyShopId(user);
  const [stats, setStats] = useState<any>(null);
  // null when the payments could not be loaded.
  const [payments, setPayments] = useState<Settlement[] | null>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async () => {
    if (!shopId) {
      setLoading(false);
      return;
    }
    const [summary, settlements] = await Promise.all([
      api.get(`/shops/${shopId}/finance/summary`).then(
        (res) => res.data,
        () => null,
      ),
      api.get("/finance/settlements").then(
        (res) => res.data || [],
        () => null,
      ),
    ]);
    setStats(summary);
    setPayments(settlements);
    setLoading(false);
    setRefreshing(false);
  }, [shopId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  if (loading) return <ListSkeleton rows={3} />;

  if (!stats) {
    return (
      <Failed
        title="Your earnings did not load"
        onRetry={() => {
          setLoading(true);
          fetchStats();
        }}
      />
    );
  }

  const toGet = sumOpen(payments || [], "PAYOUT");
  const toPay = sumOpen(payments || [], "COLLECTION");

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            fetchStats();
          }}
          tintColor={colors.textMuted}
        />
      }
    >
      <Group>
        <View style={styles.total}>
          <Text style={[styles.quiet, { color: colors.textMuted }]}>
            Total earnings
          </Text>
          <Text style={[styles.amount, { color: colors.text }]}>
            {formatRupees(stats.totalEarnings)}
          </Text>
          <Text style={[styles.quiet, { color: colors.textMuted }]}>
            From completed visits, after commission
          </Text>
        </View>
      </Group>

      <Section title="Not billed yet" />
      <Group>
        <InfoRow
          label="You get"
          value={formatRupees(stats.details?.pendingPayout)}
        />
        <InfoRow
          label="You pay"
          value={formatRupees(stats.details?.pendingDues)}
        />
      </Group>
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        You get your share of visits paid online. You pay the commission on
        visits paid at your salon.
      </Text>

      {!payments ? (
        <Group style={styles.failed}>
          <Row
            title="Open payments did not load"
            right={
              <Button
                label="Try again"
                kind="plain"
                size="small"
                onPress={fetchStats}
              />
            }
          />
        </Group>
      ) : toGet > 0 || toPay > 0 ? (
        <>
          <Section title="Open payments" />
          <Group>
            <InfoRow label="You get" value={formatRupees(toGet)} />
            <InfoRow label="You pay" value={formatRupees(toPay)} />
            <Row title="See all payments" onPress={onOpenPayments} />
          </Group>
        </>
      ) : null}
    </ScrollView>
  );
}

function PaymentsList() {
  const { colors } = useTheme();
  const [payments, setPayments] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<Settlement | null>(null);

  const fetchPayments = useCallback(async () => {
    try {
      const res = await api.get("/finance/settlements");
      setPayments(res.data || []);
      setFailed(false);
    } catch (e) {
      console.log(e);
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  if (loading) return <ListSkeleton />;

  if (failed && !payments.length) {
    return (
      <Failed
        title="Your payments did not load"
        onRetry={() => {
          setLoading(true);
          fetchPayments();
        }}
      />
    );
  }

  return (
    <>
      <FlatList
        data={payments}
        keyExtractor={(payment) => payment._id}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchPayments();
            }}
            tintColor={colors.textMuted}
          />
        }
        ListHeaderComponent={failed ? <Stale onRetry={fetchPayments} /> : null}
        ListEmptyComponent={
          <Empty
            icon={Wallet}
            title="No payments yet"
            text="We bill completed visits after the week ends. The payments show here."
          />
        }
        renderItem={({ item, index }) => {
          const status = getPaymentStatus(item);
          return (
            <ListItem index={index} count={payments.length}>
              <Row
                title={isPayout(item) ? "You get" : "You pay"}
                subtitle={formatPeriod(item)}
                value={formatRupees(item.amount)}
                valueNote={status.label}
                valueNoteTone={status.tone}
                onPress={() => setSelected(item)}
              />
            </ListItem>
          );
        }}
      />
      {selected ? (
        <PaymentDetails
          payment={selected}
          onClose={() => {
            setSelected(null);
            fetchPayments();
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: 48 },
  total: { padding: 16 },
  failed: { marginTop: 24 },
  quiet: { fontSize: 14, lineHeight: 20 },
  amount: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.5,
    marginVertical: 2,
    fontVariant: ["tabular-nums"],
  },
  hint: { fontSize: 13, lineHeight: 18, paddingHorizontal: 20, paddingTop: 10 },
});
