import React, { useCallback, useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Constants from "expo-constants";
import {
  Bell,
  Heart,
  HelpCircle,
  LogOut,
  Moon,
  Store,
  Wallet,
} from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useTheme } from "../../context/ThemeContext";
import { SwitchRow } from "../../components/notifications/SwitchRow";
import { DeleteAccountSheet } from "../../components/profile/DeleteAccountSheet";
import { EditProfileSheet } from "../../components/profile/EditProfileSheet";
import { PartnerSheet } from "../../components/profile/PartnerSheet";
import { PartnerStatus } from "../../components/profile/PartnerStatus";
import { Sheet } from "../../components/ui/Sheet";
import {
  Group,
  Header,
  Row,
  Screen,
  Section,
  TAB_BAR_SPACE,
} from "../../components/ui/Kit";
import { UserAvatar } from "../../components/UserAvatar";
import { formatMoney } from "../../utils/money";

type Open = "edit" | "apply" | "logout" | "delete" | null;

export default function ProfileScreen() {
  const { user, logout, refreshUser } = useAuth();
  const router = useRouter();
  const { colors, theme, toggleTheme } = useTheme();
  const { features, permission, refresh } = useNotifications();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  useEffect(() => refresh(), [refresh]);

  // An approval or rejection made meanwhile shows up when the tab is opened.
  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser]),
  );

  const isCustomer = user?.role === "user";
  const saved = user?.favorites?.length || 0;

  return (
    <Screen>
      <Header title="Profile" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Group>
          <TouchableOpacity
            style={styles.person}
            onPress={() => setOpen("edit")}
            activeOpacity={0.6}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
          >
            <UserAvatar uri={user?.avatar} name={user?.name} size={60} />
            <View style={styles.personText}>
              <Text
                style={[styles.name, { color: colors.text }]}
                numberOfLines={2}
              >
                {user?.name || "Add your name"}
              </Text>
              {[user?.phone, user?.email].filter(Boolean).map((line) => (
                <Text
                  key={line}
                  style={[styles.line, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {line}
                </Text>
              ))}
            </View>
            <Text style={[styles.edit, { color: colors.text }]}>Edit</Text>
          </TouchableOpacity>
        </Group>

        <PartnerStatus onCorrect={() => setOpen("apply")} />

        <Section title="Account" />
        <Group>
          {isCustomer ? (
            <Row
              icon={Wallet}
              title="Account credit"
              right={<Quiet>{formatMoney(user?.walletBalance || 0)}</Quiet>}
              onPress={() => router.push("/wallet" as any)}
            />
          ) : null}
          {isCustomer ? (
            <Row
              icon={Heart}
              title="Saved salons"
              right={<Quiet>{String(saved)}</Quiet>}
              onPress={() => router.navigate("/(tabs)/favorites" as any)}
            />
          ) : null}
          {features?.notifications && user?.role !== "admin" ? (
            <Row
              icon={Bell}
              title="Notifications"
              right={
                permission && permission !== "unavailable" ? (
                  <Quiet>{permission === "on" ? "On" : "Off"}</Quiet>
                ) : undefined
              }
              onPress={() => router.push("/notifications" as any)}
            />
          ) : null}
          <SwitchRow
            icon={Moon}
            title="Dark mode"
            value={theme === "dark"}
            onChange={toggleTheme}
            style={styles.row}
          />
        </Group>

        <Section title="More" />
        <Group>
          {isCustomer && user?.applicationStatus === "none" ? (
            <Row
              icon={Store}
              title="List your shop"
              subtitle="Get bookings through HairOne"
              onPress={() => setOpen("apply")}
            />
          ) : null}
          <Row
            icon={HelpCircle}
            title="Help and support"
            onPress={() => router.push("/support")}
          />
          <Row
            icon={LogOut}
            title="Log out"
            onPress={() => setOpen("logout")}
            chevron={false}
          />
        </Group>

        <TouchableOpacity
          style={styles.delete}
          onPress={() => setOpen("delete")}
          accessibilityRole="button"
        >
          <Text style={[styles.deleteText, { color: colors.statusDanger }]}>
            Delete account
          </Text>
        </TouchableOpacity>
        <Text style={[styles.version, { color: colors.textMuted }]}>
          Version {Constants.expoConfig?.version ?? "–"}
        </Text>
      </ScrollView>

      <EditProfileSheet visible={open === "edit"} onClose={close} />
      <PartnerSheet visible={open === "apply"} onClose={close} />
      <DeleteAccountSheet visible={open === "delete"} onClose={close} />
      <Sheet
        visible={open === "logout"}
        title="Log out?"
        text="You will need a new code to log in again."
        confirmLabel="Log out"
        onConfirm={() => {
          close();
          logout();
        }}
        onClose={close}
      />
    </Screen>
  );
}

function Quiet({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text style={[styles.quiet, { color: colors.textMuted }]}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
  },
  personText: { flex: 1 },
  name: {
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  line: { fontSize: 14, lineHeight: 20, marginTop: 1 },
  edit: { fontSize: 15, fontWeight: "600" },
  row: { paddingHorizontal: 16 },
  quiet: { fontSize: 15, fontVariant: ["tabular-nums"] },
  delete: {
    alignSelf: "center",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 20,
    marginTop: 16,
  },
  deleteText: { fontSize: 15, fontWeight: "600" },
  version: { fontSize: 13, textAlign: "center", marginTop: 2 },
});
