import React, { useState } from "react";
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Share2, X } from "lucide-react-native";
import { useTheme } from "../context/ThemeContext";
import {
  BookingLike,
  formatBookingDay,
  formatPayment,
  formatRelativeDay,
  formatServices,
  getBarberName,
  getShop,
} from "../utils/bookingDisplay";
import { TicketQr } from "./BookingTicket";

type TicketModalProps = {
  booking: BookingLike | null;
  visible: boolean;
  onClose: () => void;
};

const NOTCH = 24;
const DASHES = Array.from({ length: 60 }, (_, i) => i);

/** Full-screen ticket. The paper stays white in both themes for scanning. */
export function TicketModal({ booking, visible, onClose }: TicketModalProps) {
  const { colors, theme } = useTheme();
  const [shareFailed, setShareFailed] = useState(false);
  const insets = useSafeAreaInsets();

  if (!booking) return null;

  const backdrop =
    theme === "dark" ? colors.background : colors.surfaceStrong;
  const shop = getShop(booking);
  const barberName = getBarberName(booking);
  const pin = (booking.bookingKey || "").toString().trim();

  const sharePin = async () => {
    setShareFailed(false);
    try {
      await Share.share({
        message: [
          `HairOne booking${shop.name ? ` at ${shop.name}` : ""}`,
          `PIN: ${pin}`,
          `${formatBookingDay(booking.date)}, ${booking.startTime}`,
        ].join("\n"),
      });
    } catch {
      setShareFailed(true);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.screen,
          { backgroundColor: backdrop, paddingTop: insets.top },
        ]}
      >
        <TouchableOpacity
          style={styles.close}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close ticket"
        >
          <X size={24} color={colors.text} />
        </TouchableOpacity>

        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingBottom: insets.bottom + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.paper}>
            <View style={styles.details}>
              <Text style={styles.shop}>{shop.name || "Your salon"}</Text>
              <Text style={styles.when} accessibilityRole="header">
                {formatRelativeDay(booking.date)}, {booking.startTime}
              </Text>
              <Text style={styles.muted}>
                {formatBookingDay(booking.date)}
                {barberName ? ` with ${barberName}` : ""}
              </Text>
              <View style={styles.order}>
                <Text style={styles.line}>{formatServices(booking)}</Text>
                <Text style={styles.line}>{formatPayment(booking)}</Text>
              </View>
            </View>

            <View style={styles.tear}>
              <View
                style={[
                  styles.notch,
                  { left: -NOTCH / 2, backgroundColor: backdrop },
                ]}
              />
              <View style={styles.dashes}>
                {DASHES.map((i) => (
                  <View key={i} style={styles.dash} />
                ))}
              </View>
              <View
                style={[
                  styles.notch,
                  { right: -NOTCH / 2, backgroundColor: backdrop },
                ]}
              />
            </View>

            <View style={styles.stub}>
              <TicketQr
                bookingId={booking._id || booking.id}
                bookingKey={pin}
                size={196}
              />
              <Text style={[styles.muted, styles.pinLabel]}>
                Scan, or give this PIN
              </Text>
              <Text style={styles.pin}>{pin || "––––"}</Text>
            </View>
          </View>

          {!!pin && (
            <TouchableOpacity
              style={styles.share}
              onPress={sharePin}
              accessibilityRole="button"
            >
              <Share2 size={18} color={colors.text} />
              <Text style={[styles.shareText, { color: colors.text }]}>
                Share PIN
              </Text>
            </TouchableOpacity>
          )}
          {shareFailed && (
            <Text style={[styles.shareError, { color: colors.statusDanger }]}>
              Could not share the PIN
            </Text>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const INK = "#18181b";
const INK_MUTED = "#63636b";

const styles = StyleSheet.create({
  screen: { flex: 1 },
  close: {
    width: 48,
    height: 48,
    marginTop: 8,
    marginRight: 12,
    alignSelf: "flex-end",
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  paper: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: "#ffffff",
    borderRadius: 24,
    overflow: "hidden",
  },
  details: { paddingHorizontal: 28, paddingTop: 28, paddingBottom: 16 },
  shop: { color: INK, fontSize: 16, fontWeight: "600" },
  when: {
    color: INK,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.6,
    marginTop: 10,
    marginBottom: 2,
  },
  muted: { color: INK_MUTED, fontSize: 15, lineHeight: 21 },
  order: { marginTop: 18, gap: 2 },
  line: { color: INK, fontSize: 15, lineHeight: 21 },
  tear: { height: NOTCH, justifyContent: "center" },
  notch: {
    position: "absolute",
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
  },
  dashes: {
    flexDirection: "row",
    gap: 6,
    marginHorizontal: 24,
    overflow: "hidden",
  },
  dash: { width: 6, height: 1.5, flexShrink: 0, backgroundColor: "#d4d4d8" },
  stub: { alignItems: "center", paddingTop: 20, paddingBottom: 26 },
  pinLabel: { marginTop: 22 },
  pin: {
    color: INK,
    fontSize: 42,
    lineHeight: 50,
    fontWeight: "700",
    letterSpacing: 8,
    paddingLeft: 8,
    fontVariant: ["tabular-nums"],
  },
  share: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 20,
    marginTop: 12,
  },
  shareText: { fontSize: 16, fontWeight: "600" },
  shareError: { fontSize: 14, textAlign: "center" },
});
