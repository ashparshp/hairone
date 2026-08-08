import React from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { Spacing } from "../../constants/Spacing";

type AdminScreenProps = {
  children: React.ReactNode;
  style?: ViewStyle;
};

export function AdminScreen({ children, style }: AdminScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.background }, style]}
      edges={["top"]}
    >
      {children}
    </SafeAreaView>
  );
}

type AdminHeaderProps = {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onBack?: () => void;
  titleSize?: number;
};

export function AdminHeader({
  title,
  subtitle,
  right,
  onBack,
  titleSize,
}: AdminHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={[
            styles.backBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          hitSlop={8}
        >
          <ChevronLeft size={22} color={colors.text} />
        </TouchableOpacity>
      ) : null}
      <View style={styles.headerText}>
        <Text
          style={[
            styles.title,
            { color: colors.text },
            titleSize ? { fontSize: titleSize } : null,
          ]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[styles.subtitle, { color: colors.textMuted }]}
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

type SummaryItem = {
  label: string;
  value: string | number;
  tone?: "default" | "success" | "danger" | "warning";
};

type AdminSummaryRowProps = {
  items: SummaryItem[];
};

export function AdminSummaryRow({ items }: AdminSummaryRowProps) {
  const { colors } = useTheme();

  const valueColor = (tone?: SummaryItem["tone"]) => {
    if (tone === "success") return colors.statusSuccess;
    if (tone === "danger") return colors.statusDanger;
    if (tone === "warning") return colors.statusWarning;
    return colors.text;
  };

  return (
    <View style={styles.summaryRow}>
      {items.map((item) => (
        <View
          key={item.label}
          style={[
            styles.summaryCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
            {item.label}
          </Text>
          <Text style={[styles.summaryValue, { color: valueColor(item.tone) }]}>
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

type FilterTab = {
  key: string;
  label: string;
};

type AdminFilterTabsProps = {
  tabs: FilterTab[];
  activeKey: string;
  onChange: (key: string) => void;
};

export function AdminFilterTabs({
  tabs,
  activeKey,
  onChange,
}: AdminFilterTabsProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.filtersRow, { borderBottomColor: colors.border }]}>
      {tabs.map((tab) => {
        const active = tab.key === activeKey;
        return (
          <TouchableOpacity
            key={tab.key}
            style={[
              styles.filterTab,
              active && { borderBottomColor: colors.tint },
            ]}
            onPress={() => onChange(tab.key)}
          >
            <Text
              style={[
                styles.filterText,
                { color: active ? colors.tint : colors.textMuted },
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function AdminSectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
      {children}
    </Text>
  );
}

export function AdminEmptyState({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.lg,
    gap: Spacing.md,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    lineHeight: 18,
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  summaryCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Spacing.round.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "800",
  },
  filtersRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    marginBottom: Spacing.lg,
  },
  filterTab: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  filterText: {
    fontSize: 13,
    fontWeight: "700",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: Spacing.sm,
  },
  empty: {
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
  },
});
