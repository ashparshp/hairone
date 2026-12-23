import React, { useCallback } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { Bell, BellOff, ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SwitchRow } from "../components/notifications/SwitchRow";
import { useMessageSettings } from "../components/notifications/useMessageSettings";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationsContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { Spacing } from "../constants/Spacing";
import type { PushPermission } from "../services/notifications";

const getStatus = (permission: PushPermission, isOwner: boolean) => {
  const what = isOwner
    ? "new bookings, changes and cancellations"
    : "changes to your bookings, and get a reminder before each visit";
  return {
    on: {
      title: "Notifications are on",
      text: `You hear about ${what}.`,
      button: "",
    },
    ask: {
      title: "Notifications are off",
      text: `Turn them on to hear about ${what}.`,
      button: "Turn on notifications",
    },
    refused: {
      title: "Notifications are off",
      text: `Allow them in your phone’s settings to hear about ${what}.`,
      button: "Open phone settings",
    },
    unavailable: {
      title: "Only in the app on your phone",
      text: `Open HairOne on your phone to hear about ${what}.`,
      button: "",
    },
  }[permission];
};

export default function NotificationsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { user } = useAuth();
  const { features, permission, refresh, turnOn } = useNotifications();
  const { whatsapp, haircuts, change } = useMessageSettings();

  useFocusEffect(useCallback(() => refresh(), [refresh]));

  if (features && !features.notifications) return <Redirect href="/" />;

  const isOwner = user?.role === "owner";
  const status = permission ? getStatus(permission, isOwner) : null;
  const StatusIcon = permission === "on" ? Bell : BellOff;
  const card = {
    backgroundColor: colors.card,
    borderColor: colors.border,
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile" as any);
  };

  const openSettings = () =>
    Linking.openSettings().catch(() =>
      showToast("Could not open your phone’s settings", "error"),
    );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={goBack}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ChevronLeft size={26} color={colors.text} />
        </TouchableOpacity>
        <Text
          style={[styles.headerTitle, { color: colors.text }]}
          accessibilityRole="header"
        >
          Notifications
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {features && status ? (
          <>
            <View style={[styles.card, styles.cardBody, card]}>
              <View style={styles.titleRow}>
                <StatusIcon
                  size={20}
                  color={permission === "on" ? colors.tint : colors.textMuted}
                />
                <Text style={[styles.title, { color: colors.text }]}>
                  {status.title}
                </Text>
              </View>
              <Text style={[styles.text, { color: colors.textMuted }]}>
                {status.text}
              </Text>
              {status.button ? (
                <TouchableOpacity
                  style={[
                    styles.button,
                    { backgroundColor: colors.buttonBackground },
                  ]}
                  onPress={permission === "ask" ? turnOn : openSettings}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.buttonText, { color: colors.buttonText }]}
                  >
                    {status.button}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {user?.role === "user" ? (
              <>
                <Text style={[styles.section, { color: colors.text }]}>
                  What you get
                </Text>
                <View style={[styles.card, card]}>
                  {features.whatsapp ? (
                    <View
                      style={{
                        borderBottomWidth: 1,
                        borderBottomColor: colors.border,
                      }}
                    >
                      <SwitchRow
                        title="Booking updates on WhatsApp"
                        text={`Sent to ${user.phone}`}
                        value={whatsapp}
                        onChange={(value) => change("whatsapp", value)}
                      />
                    </View>
                  ) : null}
                  <SwitchRow
                    title="Haircut reminder"
                    text="About 4 weeks after your last visit"
                    value={haircuts}
                    onChange={(value) => change("haircuts", value)}
                  />
                </View>
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingLeft: Spacing.sm,
    paddingRight: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: "700" },
  scroll: { paddingHorizontal: Spacing.xl, paddingBottom: 40 },
  card: { borderWidth: 1, borderRadius: 20, overflow: "hidden" },
  cardBody: { paddingVertical: 18, paddingHorizontal: Spacing.xl },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  text: { fontSize: 14, lineHeight: 20, marginTop: Spacing.xs },
  button: {
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.lg,
  },
  buttonText: { fontSize: 16, fontWeight: "700" },
  section: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: Spacing.xxl,
    marginBottom: 10,
  },
});
