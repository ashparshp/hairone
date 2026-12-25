import React, { useCallback, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, useFocusEffect, useRouter } from "expo-router";
import { Bell, BellOff } from "lucide-react-native";
import { useMessageSettings } from "../components/notifications/useMessageSettings";
import {
  Button,
  Group,
  Header,
  ListSkeleton,
  Screen,
  Section,
  SwitchRow,
} from "../components/ui/Kit";
import { useAuth } from "../context/AuthContext";
import { useNotifications } from "../context/NotificationsContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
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
  const [asking, setAsking] = useState(false);

  useFocusEffect(useCallback(() => refresh(), [refresh]));

  if (features && !features.notifications) return <Redirect href="/" />;

  const isOwner = user?.role === "owner";
  const status = permission ? getStatus(permission, isOwner) : null;
  const StatusIcon = permission === "on" ? Bell : BellOff;
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile" as any);
  };

  const ask = async () => {
    setAsking(true);
    await turnOn();
    setAsking(false);
  };

  const openSettings = () =>
    Linking.openSettings().catch(() =>
      showToast("Could not open your phone’s settings", "error"),
    );

  return (
    <Screen>
      <Header title="Notifications" onBack={goBack} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {features && status ? (
          <>
            <Group>
              <View style={styles.status}>
                <View style={styles.titleRow}>
                  <StatusIcon
                    size={20}
                    color={
                      permission === "on"
                        ? colors.statusSuccess
                        : colors.textMuted
                    }
                  />
                  <Text style={[styles.title, { color: colors.text }]}>
                    {status.title}
                  </Text>
                </View>
                <Text style={[styles.text, { color: colors.textMuted }]}>
                  {status.text}
                </Text>
                {status.button ? (
                  <Button
                    label={status.button}
                    onPress={permission === "ask" ? ask : openSettings}
                    busy={asking}
                    style={styles.button}
                  />
                ) : null}
              </View>
            </Group>

            {user?.role === "user" ? (
              <>
                <Section title="What you get" />
                <Group>
                  {features.whatsapp ? (
                    <SwitchRow
                      title="Booking updates on WhatsApp"
                      text={`Sent to ${user.phone}`}
                      value={whatsapp}
                      onChange={(value) => change("whatsapp", value)}
                    />
                  ) : null}
                  <SwitchRow
                    title="Haircut reminder"
                    text="About 4 weeks after your last visit"
                    value={haircuts}
                    onChange={(value) => change("haircuts", value)}
                  />
                </Group>
              </>
            ) : null}
          </>
        ) : (
          <ListSkeleton rows={2} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingTop: 8, paddingBottom: 40 },
  status: { padding: 16 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  text: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  button: { marginTop: 16 },
});
