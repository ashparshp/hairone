import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import api from "../../../services/api";
import { FadeInView } from "../../../components/AnimatedViews";
import Logo from "../../../components/Logo";
import {
  AdminScreen,
  AdminSectionLabel,
} from "../../../components/admin/AdminUI";
import { ChevronRight, DollarSign } from "lucide-react-native";
import { Spacing } from "../../../constants/Spacing";

export default function AdminHome() {
  const { colors } = useTheme();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const res = await api.get("/admin/stats");
      setStats(res.data);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  const metrics = stats
    ? [
        { label: "Revenue", value: `₹${stats.totalRevenue}` },
        { label: "Bookings", value: String(stats.totalBookings ?? 0) },
        { label: "Shops", value: String(stats.shops ?? 0) },
        { label: "Customers", value: String(stats.users ?? 0) },
      ]
    : [];

  return (
    <AdminScreen>
      <View style={styles.brandHeader}>
        <Logo width={140} height={54} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <TouchableOpacity
          style={[
            styles.financeRow,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={() => router.push("/admin/finance")}
          activeOpacity={0.8}
        >
          <View
            style={[
              styles.financeIcon,
              { backgroundColor: colors.statusSuccessSoft },
            ]}
          >
            <DollarSign size={20} color={colors.statusSuccess} />
          </View>
          <View style={styles.financeText}>
            <Text style={[styles.financeTitle, { color: colors.text }]}>
              Finance
            </Text>
            <Text style={[styles.financeSub, { color: colors.textMuted }]}>
              Settlements & revenue
            </Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </TouchableOpacity>

        <AdminSectionLabel>Key metrics</AdminSectionLabel>

        {loading ? (
          <ActivityIndicator color={colors.tint} style={{ marginTop: 32 }} />
        ) : (
          <FadeInView>
            <View style={styles.metricsGrid}>
              {metrics.map((m) => (
                <View
                  key={m.label}
                  style={[
                    styles.metricCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text
                    style={[styles.metricValue, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {m.value}
                  </Text>
                  <Text
                    style={[styles.metricLabel, { color: colors.textMuted }]}
                  >
                    {m.label}
                  </Text>
                </View>
              ))}
            </View>

            {(stats?.owners != null || stats?.completedBookings != null) && (
              <View
                style={[
                  styles.secondaryRow,
                  { backgroundColor: colors.surfaceSoft },
                ]}
              >
                <Text style={[styles.secondaryText, { color: colors.textMuted }]}>
                  {stats.owners ?? 0} owners · {stats.completedBookings ?? 0}{" "}
                  completed
                </Text>
              </View>
            )}
          </FadeInView>
        )}
      </ScrollView>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    alignItems: "flex-start",
    justifyContent: "center",
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
  },
  scroll: {
    paddingBottom: Spacing.xxl,
  },
  financeRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: Spacing.round.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.xxl,
    gap: Spacing.md,
  },
  financeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  financeText: {
    flex: 1,
  },
  financeTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  financeSub: {
    fontSize: 12,
    marginTop: 2,
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  metricCard: {
    width: "47%",
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: Spacing.round.lg,
    padding: Spacing.lg,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  secondaryRow: {
    marginTop: Spacing.lg,
    borderRadius: Spacing.round.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: "500",
    textAlign: "center",
  },
});
