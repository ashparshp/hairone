import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import api from "../../../services/api";
import { Check, X } from "lucide-react-native";
import { FadeInView } from "../../../components/AnimatedViews";
import {
  AdminEmptyState,
  AdminFilterTabs,
  AdminHeader,
  AdminScreen,
  AdminSummaryRow,
} from "../../../components/admin/AdminUI";
import { Spacing } from "../../../constants/Spacing";

export default function AdminApprovals() {
  const { colors } = useTheme();
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"pending" | "history">("pending");

  const pendingCount = applicants.filter(
    (item: any) => item.applicationStatus === "pending",
  ).length;

  useFocusEffect(
    React.useCallback(() => {
      fetchData();
    }, [activeTab]),
  );

  const fetchData = async () => {
    setLoading(true);
    try {
      const endpoint =
        activeTab === "pending"
          ? "/admin/applications"
          : "/admin/applications?status=history";
      const res = await api.get(endpoint);
      setApplicants(res.data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const handleProcess = async (
    userId: string,
    action: "approve" | "reject",
  ) => {
    try {
      await api.post("/admin/process", { userId, action });
      Alert.alert("Success", `User ${action}d successfully.`);
      fetchData();
    } catch (e) {
      Alert.alert("Error", "Action failed");
    }
  };

  const renderApplicant = ({ item, index }: { item: any; index: number }) => {
    const isPending = item.applicationStatus === "pending";
    const statusColor =
      item.applicationStatus === "approved"
        ? colors.statusSuccess
        : item.applicationStatus === "rejected"
          ? colors.statusDanger
          : colors.statusWarning;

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
              <Text style={[styles.bizName, { color: colors.text }]}>
                {item.businessName || "Untitled Shop"}
              </Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>
                {item.name || "Unknown"} · {item.phone}
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                {
                  backgroundColor:
                    item.applicationStatus === "approved"
                      ? colors.statusSuccessSoft
                      : item.applicationStatus === "rejected"
                        ? colors.statusDangerSoft
                        : colors.surfaceSoft,
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: statusColor }]}>
                {item.applicationStatus}
              </Text>
            </View>
          </View>

          {isPending && (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[
                  styles.rejectBtn,
                  {
                    backgroundColor: colors.statusDangerSoft,
                    borderColor: colors.statusDangerBorder,
                  },
                ]}
                onPress={() => handleProcess(item._id, "reject")}
              >
                <X size={16} color={colors.statusDanger} />
                <Text
                  style={[styles.btnLabel, { color: colors.statusDanger }]}
                >
                  Reject
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.approveBtn, { backgroundColor: colors.tint }]}
                onPress={() => handleProcess(item._id, "approve")}
              >
                <Check size={16} color={colors.actionPrimaryText} />
                <Text
                  style={[
                    styles.btnLabel,
                    { color: colors.actionPrimaryText },
                  ]}
                >
                  Approve
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </FadeInView>
    );
  };

  return (
    <AdminScreen>
      <AdminHeader title="Approvals" subtitle="Partner applications" />

      <AdminSummaryRow
        items={[
          { label: "Shown", value: applicants.length },
          {
            label: "Pending",
            value: pendingCount,
            tone: "warning",
          },
        ]}
      />

      <AdminFilterTabs
        tabs={[
          { key: "pending", label: `Pending` },
          { key: "history", label: "History" },
        ]}
        activeKey={activeTab}
        onChange={(key) => setActiveTab(key as "pending" | "history")}
      />

      {loading ? (
        <ActivityIndicator color={colors.tint} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={applicants}
          renderItem={renderApplicant}
          keyExtractor={(item: any) => item._id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <AdminEmptyState message="No applications found" />
          }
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
    alignItems: "flex-start",
  },
  bizName: {
    fontWeight: "700",
    fontSize: 16,
  },
  meta: {
    fontSize: 13,
    marginTop: 4,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  actionRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  approveBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: Spacing.round.md,
    gap: 6,
  },
  rejectBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: Spacing.round.md,
    gap: 6,
    borderWidth: 1,
  },
  btnLabel: {
    fontWeight: "700",
    fontSize: 14,
  },
});
