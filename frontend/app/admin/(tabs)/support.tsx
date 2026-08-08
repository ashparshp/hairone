import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import api from "../../../services/api";
import { FadeInView } from "../../../components/AnimatedViews";
import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminHeader,
  AdminScreen,
  AdminSummaryRow,
} from "../../../components/admin/AdminUI";
import { Spacing } from "../../../constants/Spacing";

export default function AdminSupport() {
  const { colors } = useTheme();
  const router = useRouter();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"open" | "all">("open");

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, []),
  );

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get("/support/all");
      setTickets(res.data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const openCount = tickets.filter(
    (ticket: any) => ticket.status === "open",
  ).length;
  const closedCount = tickets.length - openCount;

  const filteredTickets =
    filter === "open"
      ? tickets.filter((ticket: any) => ticket.status === "open")
      : tickets;

  const renderTicket = ({ item, index }: { item: any; index: number }) => {
    const isOpen = item.status === "open";
    const lastMessage = item.messages?.[item.messages.length - 1]?.text;

    return (
      <FadeInView delay={index * 40}>
        <TouchableOpacity
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push(`/support/${item._id}` as any)}
          activeOpacity={0.8}
        >
          <View style={styles.cardTop}>
            <Text
              style={[styles.subject, { color: colors.text }]}
              numberOfLines={1}
            >
              {item.subject}
            </Text>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: isOpen
                    ? colors.statusSuccessSoft
                    : colors.surfaceSoft,
                },
              ]}
            >
              <Text
                style={{
                  color: isOpen ? colors.statusSuccess : colors.textMuted,
                  fontSize: 10,
                  fontWeight: "700",
                  textTransform: "uppercase",
                }}
              >
                {item.status}
              </Text>
            </View>
          </View>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {item.userId?.name}
            {item.userId?.phone ? ` · ${item.userId.phone}` : ""}
          </Text>
          {lastMessage ? (
            <Text
              style={[styles.preview, { color: colors.text }]}
              numberOfLines={1}
            >
              {lastMessage}
            </Text>
          ) : null}
        </TouchableOpacity>
      </FadeInView>
    );
  };

  return (
    <AdminScreen>
      <AdminHeader title="Support" subtitle="Customer & owner tickets" />

      <AdminSummaryRow
        items={[
          { label: "Open", value: openCount, tone: "success" },
          { label: "Closed", value: closedCount },
        ]}
      />

      <AdminFilterTabs
        tabs={[
          { key: "open", label: "Open" },
          { key: "all", label: "All" },
        ]}
        activeKey={filter}
        onChange={(key) => setFilter(key as typeof filter)}
      />

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredTickets}
          renderItem={renderTicket}
          keyExtractor={(item: any) => item._id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={<AdminEmptyState message="No tickets" />}
        />
      )}
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: Spacing.xxl,
  },
  card: {
    padding: Spacing.lg,
    borderRadius: Spacing.round.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  subject: {
    fontWeight: "700",
    fontSize: 15,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  meta: {
    fontSize: 12,
    marginBottom: 6,
  },
  preview: {
    fontSize: 13,
  },
});
