import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useScrollToTop } from "@react-navigation/native";
import Constants from "expo-constants";
import {
  Bell,
  Heart,
  HelpCircle,
  LogOut,
  Moon,
  Store,
  Trash2,
  Wallet,
} from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useTheme } from "../../context/ThemeContext";
import { DeleteAccountSheet } from "../../components/profile/DeleteAccountSheet";
import { EditProfileSheet } from "../../components/profile/EditProfileSheet";
import { PartnerSheet } from "../../components/profile/PartnerSheet";
import { PartnerStatus } from "../../components/profile/PartnerStatus";
import { afterSheet, Sheet } from "../../components/ui/Sheet";
import {
  Button,
  Group,
  Header,
  IconTile,
  type KitIcon,
  once,
  Row,
  Screen,
  Section,
  SwitchRow,
  TAB_BAR_SPACE,
} from "../../components/ui/Kit";
import { Press } from "../../components/ui/Press";
import { UserAvatar } from "../../components/UserAvatar";
import { formatMoney } from "../../utils/money";
import { formatPhone } from "../../utils/phone";

type Open = "edit" | "apply" | "logout" | "delete" | null;

export default function ProfileScreen() {
  const list = useRef<ScrollView>(null);
  useScrollToTop(list);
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
        ref={list}
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.person}>
          <UserAvatar uri={user?.avatar} name={user?.name} size={68} />
          <View style={styles.personText}>
            <Text
              style={[styles.name, { color: colors.text }]}
              numberOfLines={2}
            >
              {user?.name || "Add your name"}
            </Text>
            {[formatPhone(user?.phone), user?.email]
              .filter(Boolean)
              .map((line) => (
                <Text
                  key={line}
                  style={[styles.contact, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {line}
                </Text>
              ))}
          </View>
          <Button
            kind="outline"
            size="small"
            label="Edit"
            onPress={() => setOpen("edit")}
          />
        </View>

        {isCustomer ? (
          <View style={styles.tiles}>
            <Tile
              icon={Wallet}
              label="Account credit"
              value={formatMoney(user?.walletBalance || 0)}
              onPress={() => router.push("/wallet" as any)}
            />
            <Tile
              icon={Heart}
              label={saved === 1 ? "Saved salon" : "Saved salons"}
              value={String(saved)}
              onPress={() => router.navigate("/(tabs)/favorites" as any)}
            />
          </View>
        ) : null}

        <PartnerStatus onCorrect={() => setOpen("apply")} />

        <Section title="Settings" />
        <Group>
          {features?.notifications && user?.role !== "admin" ? (
            <Row
              icon={Bell}
              title="Notifications"
              right={
                permission && permission !== "unavailable" ? (
                  <Text style={[styles.quiet, { color: colors.textMuted }]}>
                    {permission === "on" ? "On" : "Off"}
                  </Text>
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
          />
          <Row
            icon={HelpCircle}
            title="Help and support"
            onPress={() => router.push("/support")}
          />
          {isCustomer && user?.applicationStatus === "none" ? (
            <Row
              icon={Store}
              title="List your shop"
              subtitle="Get bookings through HairOne"
              onPress={() => setOpen("apply")}
            />
          ) : null}
        </Group>

        <View style={styles.leave}>
          <Button
            kind="outline"
            icon={LogOut}
            label="Log out"
            onPress={() => setOpen("logout")}
            style={styles.leaveButton}
          />
          <Button
            kind="outline"
            icon={Trash2}
            label="Delete account"
            onPress={() => setOpen("delete")}
            style={styles.leaveButton}
          />
        </View>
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
          afterSheet(logout);
        }}
        onClose={close}
      />
    </Screen>
  );
}

function Tile({
  icon,
  label,
  value,
  onPress,
}: {
  icon: KitIcon;
  label: string;
  value: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Press
      onPress={once(onPress)}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      style={[
        styles.tile,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <IconTile icon={icon} />
      <Text
        style={[styles.tileValue, { color: colors.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
      <Text style={[styles.tileLabel, { color: colors.textMuted }]}>
        {label}
      </Text>
    </Press>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: TAB_BAR_SPACE },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
  },
  personText: { flex: 1 },
  name: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  contact: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
  tiles: { flexDirection: "row", gap: 12, paddingHorizontal: 20 },
  tile: { flex: 1, borderRadius: 18, borderWidth: 1, padding: 16 },
  tileValue: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    letterSpacing: -0.3,
    marginTop: 14,
    fontVariant: ["tabular-nums"],
  },
  tileLabel: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  quiet: { fontSize: 15 },
  // One above the other where the phone is too narrow for both labels.
  leave: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingHorizontal: 20,
    marginTop: 24,
  },
  leaveButton: { flexGrow: 1, flexBasis: 150, paddingHorizontal: 6 },
  version: { fontSize: 13, textAlign: "center", marginTop: 16 },
});
