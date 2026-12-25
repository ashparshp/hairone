import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import {
  Empty,
  Failed,
  Group,
  Header,
  ListItem,
  ListSkeleton,
  Row,
  Screen,
  Section,
  Stale,
} from "../components/ui/Kit";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { getWalletHistory } from "../services/wallet";
import { WalletTransaction } from "../types/wallet";
import { formatClock, formatDate } from "../utils/adminDisplay";
import { formatBookingDay } from "../utils/bookingDisplay";
import { formatLocalDate } from "../utils/date";
import { formatMoney } from "../utils/money";

/** "Sat 26 Dec, 11:30", or "26 Dec 2025, 11:30" for another year. */
const formatWhen = (iso: string) => {
  const date = new Date(iso);
  const day =
    date.getFullYear() === new Date().getFullYear()
      ? formatBookingDay(formatLocalDate(date))
      : formatDate(iso);
  return `${day}, ${formatClock(iso)}`;
};

export default function WalletScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();

  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);

  const loadWallet = async (pageNum = 1, append = false) => {
    try {
      const data = await getWalletHistory(pageNum);
      setBalance(data.balance);
      setHasMore(data.pagination.hasMore);
      setPage(data.pagination.page);
      setTransactions((prev) =>
        append ? [...prev, ...data.transactions] : data.transactions,
      );
      setFailed(false);
      await refreshUser();
    } catch (e) {
      console.log("Wallet fetch error", e);
      if (!append) setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadWallet(1, false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []),
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile" as any);
  };

  const retry = () => {
    if (balance === null) setLoading(true);
    loadWallet(1, false);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadWallet(1, false);
  };

  const loadMore = () => {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    loadWallet(page + 1, true);
  };

  if (user && user.role !== "user") {
    return (
      <Screen>
        <Header title="Account credit" onBack={goBack} />
        <Empty
          title="Only for customers"
          text="Account credit is only available for customer accounts."
          action="Go back"
          onAction={goBack}
        />
      </Screen>
    );
  }

  const loaded = !loading && balance !== null;

  return (
    <Screen>
      <Header title="Account credit" onBack={goBack} />
      <FlatList
        data={loaded ? transactions : []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.textMuted}
          />
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        ListHeaderComponent={
          loaded ? (
            <>
              {failed ? <Stale onRetry={retry} /> : null}
              <Group>
                <View style={styles.balance}>
                  <Text style={[styles.quiet, { color: colors.textMuted }]}>
                    Available
                  </Text>
                  <Text style={[styles.amount, { color: colors.text }]}>
                    {formatMoney(balance)}
                  </Text>
                  {balance > 0 ? (
                    <Text style={[styles.quiet, { color: colors.textMuted }]}>
                      Use it when you pay for your next booking.
                    </Text>
                  ) : null}
                </View>
              </Group>
              <Section title="History" />
              {transactions.length ? null : (
                <Group>
                  <View style={styles.none}>
                    <Text style={[styles.noneTitle, { color: colors.text }]}>
                      Nothing here yet
                    </Text>
                    <Text style={[styles.quiet, { color: colors.textMuted }]}>
                      Credit from cancelled or failed bookings shows here.
                    </Text>
                  </View>
                </Group>
              )}
            </>
          ) : loading ? (
            <ListSkeleton rows={4} />
          ) : (
            <Failed onRetry={retry} />
          )
        }
        renderItem={({ item, index }) => (
          <ListItem index={index} count={transactions.length}>
            <Row
              title={item.reasonLabel}
              subtitle={item.note || undefined}
              note={formatWhen(item.createdAt)}
              value={`${item.type === "credit" ? "+" : "−"}${formatMoney(item.amount)}`}
              valueNote={`${formatMoney(item.balanceAfter)} left`}
            />
          </ListItem>
        )}
        ListFooterComponent={
          loadingMore ? (
            <ActivityIndicator style={styles.more} color={colors.textMuted} />
          ) : null
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: 8, paddingBottom: 40 },
  balance: { padding: 16 },
  amount: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.6,
    marginVertical: 2,
    fontVariant: ["tabular-nums"],
  },
  quiet: { fontSize: 14, lineHeight: 20 },
  none: { padding: 16, gap: 4 },
  noneTitle: { fontSize: 16, fontWeight: "600" },
  more: { marginVertical: 16 },
});
