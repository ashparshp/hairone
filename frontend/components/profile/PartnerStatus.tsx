import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Store } from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import { getMyShopId } from "../../utils/shop";
import { Button, Group, Row } from "../ui/Kit";

/** Where the person's own shop stands: in review, refused, stopped or open. */
export function PartnerStatus({ onCorrect }: { onCorrect: () => void }) {
  const { user, login, token } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();
  const [sending, setSending] = useState(false);

  const reapply = async () => {
    setSending(true);
    try {
      const res = await api.post("/admin/reapply");
      if (token) login(token, res.data.user);
      showToast("Application sent again", "success");
    } catch (e) {
      showToast(
        getErrorMessage(e, "Your application was not sent. Try again."),
        "error",
      );
    } finally {
      setSending(false);
    }
  };

  const status = user?.applicationStatus;

  if (user?.role === "owner" && status === "approved") {
    return (
      <Group style={styles.gap}>
        <Row
          icon={Store}
          title={user.businessName || "Your shop"}
          subtitle="Partner account active"
          onPress={() => router.navigate("/(tabs)/dashboard" as any)}
        />
      </Group>
    );
  }

  if (status !== "pending" && status !== "rejected" && status !== "suspended") {
    return null;
  }

  const refused = status !== "pending";
  const title = {
    pending: "Application in review",
    rejected: "Application not accepted",
    suspended: "Account suspended",
  }[status];
  const text =
    status === "pending"
      ? "Our team is checking your details."
      : (status === "rejected"
          ? user?.applicationRejectionReason
          : user?.suspensionReason) ||
        "Please contact support for more details.";

  return (
    <Group style={styles.gap}>
      <View style={styles.card}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {user?.businessName ? (
          <Text style={[styles.text, { color: colors.text }]}>
            {user.businessName}
          </Text>
        ) : null}
        <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
        {refused ? (
          <Button
            label="Apply again"
            // Refused without a shop yet: the details can be corrected first.
            onPress={() =>
              status === "rejected" && !getMyShopId(user)
                ? onCorrect()
                : reapply()
            }
            busy={sending}
            style={styles.button}
          />
        ) : null}
      </View>
    </Group>
  );
}

const styles = StyleSheet.create({
  gap: { marginTop: 12 },
  card: { padding: 16 },
  title: { fontSize: 16, fontWeight: "700" },
  text: { fontSize: 14, lineHeight: 20, marginTop: 4 },
  button: { marginTop: 14 },
});
