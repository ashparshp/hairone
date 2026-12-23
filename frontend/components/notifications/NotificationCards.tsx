import React, { useEffect, useState } from "react";
import {
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import { Bell, X } from "lucide-react-native";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { Spacing } from "../../constants/Spacing";
import { readFlag, writeFlag } from "../../utils/phoneFlags";
import { OwnerCard } from "../owner/OwnerUI";
import { SwitchRow } from "./SwitchRow";
import { useMessageSettings } from "./useMessageSettings";

/** A card that has been put away never comes back on this phone. */
function usePutAway(key: string) {
  const [away, setAway] = useState(true);

  useEffect(() => {
    let mounted = true;
    void readFlag(key).then((value) => {
      if (mounted) setAway(value !== null);
    });
    return () => {
      mounted = false;
    };
  }, [key]);

  const putAway = () => {
    setAway(true);
    void writeFlag(key);
  };
  return [away, putAway] as const;
}

type CloseButtonProps = {
  onPress: () => void;
  style: StyleProp<ViewStyle>;
};

function CloseButton({ onPress, style }: CloseButtonProps) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[styles.close, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Do not show this again"
    >
      <X size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

type TurnOnProps = {
  title: string;
  text: string;
  onPutAway?: () => void;
};

function TurnOn({ title, text, onPutAway }: TurnOnProps) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const { turnOn } = useNotifications();
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    setAsking(true);
    const answer = await turnOn();
    setAsking(false);
    if (answer === "on") showToast("Notifications are on for this phone");
  };

  return (
    <View>
      <View style={styles.titleRow}>
        <Bell size={20} color={colors.tint} style={styles.bell} />
        <Text
          style={[styles.title, { color: colors.text }]}
          accessibilityRole="header"
        >
          {title}
        </Text>
        {onPutAway ? (
          <CloseButton onPress={onPutAway} style={styles.closeCorner} />
        ) : null}
      </View>
      <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: colors.buttonBackground }]}
        onPress={ask}
        disabled={asking}
        accessibilityRole="button"
      >
        <Text style={[styles.buttonText, { color: colors.buttonText }]}>
          Turn on notifications
        </Text>
      </TouchableOpacity>
    </View>
  );
}

/** For the booking confirmed screen. */
export function CustomerNotificationCard({ pending }: { pending: boolean }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { features, permission, refresh } = useNotifications();
  const { whatsapp, change } = useMessageSettings();
  const [whatsappAway, putWhatsappAway] = usePutAway("hairone_whatsapp_card_v1");
  // The switch stays where it is after it has been turned on.
  const [offered, setOffered] = useState(false);

  useEffect(() => refresh(), [refresh]);

  const isCustomer = user?.role === "user";
  const canAsk =
    isCustomer && Boolean(features?.notifications) && permission === "ask";
  const canOffer =
    isCustomer &&
    Boolean(features?.whatsapp) &&
    permission !== null &&
    !whatsapp &&
    (canAsk || !whatsappAway);

  useEffect(() => {
    if (canOffer) setOffered(true);
  }, [canOffer]);

  const showWhatsapp = canOffer || offered;
  if (!canAsk && !showWhatsapp) return null;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {canAsk ? (
        <View style={styles.body}>
          <TurnOn
            title="Get a reminder before your visit"
            text={
              pending
                ? "You will also hear at once what the salon answers."
                : "You will also hear at once if the salon moves or cancels it."
            }
          />
        </View>
      ) : null}
      {showWhatsapp ? (
        <View
          style={
            canAsk
              ? { borderTopWidth: 1, borderTopColor: colors.border }
              : styles.alone
          }
        >
          <View style={styles.grow}>
            <SwitchRow
              title="Booking updates on WhatsApp"
              text={`Sent to ${user?.phone}`}
              value={whatsapp}
              onChange={(value) => change("whatsapp", value)}
            />
          </View>
          {!canAsk && !whatsapp ? (
            <CloseButton
              style={styles.closeRow}
              onPress={() => {
                setOffered(false);
                putWhatsappAway();
              }}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** For the salon owner's dashboard. */
export function OwnerNotificationCard() {
  const { features, permission, refresh } = useNotifications();
  const [away, putAway] = usePutAway("hairone_owner_card_v1");

  useEffect(() => refresh(), [refresh]);

  if (away || !features?.notifications || permission !== "ask") return null;

  return (
    <OwnerCard>
      <TurnOn
        title="Know about new bookings at once"
        text="This phone also tells you when a customer moves or cancels a visit."
        onPutAway={putAway}
      />
    </OwnerCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: Spacing.md,
    borderWidth: 1,
    borderRadius: 20,
    overflow: "hidden",
  },
  body: { paddingVertical: 18, paddingHorizontal: Spacing.xl },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  bell: { marginTop: 1 },
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  text: { fontSize: 14, lineHeight: 20, marginTop: Spacing.xs },
  button: {
    minHeight: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  buttonText: { fontSize: 15, fontWeight: "700" },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  // The icon lines up with the card, the area to touch reaches further.
  closeCorner: { marginTop: -11, marginRight: -13, marginLeft: -20 },
  closeRow: { marginLeft: -Spacing.lg, marginRight: Spacing.xs },
  alone: { flexDirection: "row", alignItems: "center" },
  grow: { flex: 1 },
});
