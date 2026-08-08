import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useTheme } from "../../../context/ThemeContext";
import { useAuth } from "../../../context/AuthContext";
import {
  Settings,
  LogOut,
  DollarSign,
  ChevronRight,
  Moon,
  Sun,
} from "lucide-react-native";
import {
  AdminHeader,
  AdminScreen,
  AdminSectionLabel,
} from "../../../components/admin/AdminUI";
import { Spacing } from "../../../constants/Spacing";

export default function AdminMenu() {
  const { colors, theme, toggleTheme } = useTheme();
  const { logout } = useAuth();
  const router = useRouter();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const askLogout = () => {
    setConfirmLogout(true);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setConfirmLogout(false), 4000);
  };

  const cancelLogout = () => {
    setConfirmLogout(false);
    if (resetTimer.current) clearTimeout(resetTimer.current);
  };

  const menuItems = [
    {
      label: "Finance (Settlements & Payouts)",
      icon: <DollarSign size={20} color={colors.text} />,
      action: () => router.push("/admin/finance"),
    },
    {
      label: "System Settings",
      icon: <Settings size={20} color={colors.text} />,
      action: () => router.push("/admin/settings"),
    },
  ];

  return (
    <AdminScreen>
      <AdminHeader title="Menu" subtitle="Tools and account" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <AdminSectionLabel>Operations</AdminSectionLabel>
        <View
          style={[
            styles.section,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {menuItems.map((item, index) => (
            <TouchableOpacity
              key={item.label}
              style={[
                styles.menuItem,
                index < menuItems.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                },
              ]}
              onPress={item.action}
            >
              <View style={styles.menuLeft}>
                {item.icon}
                <Text style={[styles.menuText, { color: colors.text }]}>
                  {item.label}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <AdminSectionLabel>Appearance</AdminSectionLabel>
        <View
          style={[
            styles.section,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.menuItem}>
            <View style={styles.menuLeft}>
              {theme === "dark" ? (
                <Moon size={20} color={colors.text} />
              ) : (
                <Sun size={20} color={colors.text} />
              )}
              <Text style={[styles.menuText, { color: colors.text }]}>
                Dark mode
              </Text>
            </View>
            <Switch
              value={theme === "dark"}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.surfaceStrong, true: colors.tint }}
              thumbColor="#fff"
            />
          </View>
        </View>

        {confirmLogout ? (
          <View style={styles.logoutConfirm}>
            <TouchableOpacity
              style={[
                styles.logoutHalf,
                {
                  backgroundColor: colors.surfaceSoft,
                  borderColor: colors.border,
                  borderWidth: 1,
                },
              ]}
              onPress={cancelLogout}
              activeOpacity={0.85}
            >
              <Text style={[styles.logoutText, { color: colors.text }]}>
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.logoutHalf,
                { backgroundColor: colors.statusDanger },
              ]}
              onPress={logout}
              activeOpacity={0.85}
            >
              <LogOut size={18} color={colors.actionOnDanger} />
              <Text
                style={[styles.logoutText, { color: colors.actionOnDanger }]}
              >
                Confirm
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={[
              styles.logoutBtn,
              { backgroundColor: colors.statusDanger },
            ]}
            onPress={askLogout}
            activeOpacity={0.85}
          >
            <LogOut size={18} color={colors.actionOnDanger} />
            <Text style={[styles.logoutText, { color: colors.actionOnDanger }]}>
              Log out
            </Text>
          </TouchableOpacity>
        )}
      </ScrollView>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingBottom: Spacing.xxl,
  },
  section: {
    borderRadius: Spacing.round.lg,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: Spacing.xl,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
  },
  menuLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  menuText: {
    fontSize: 15,
    fontWeight: "600",
  },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    borderRadius: Spacing.round.lg,
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  logoutConfirm: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  logoutHalf: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    borderRadius: Spacing.round.lg,
    gap: Spacing.sm,
  },
  logoutText: {
    fontWeight: "700",
    fontSize: 15,
  },
});
