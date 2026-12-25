import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { QrCode as QrIcon } from "lucide-react-native";
import { useTheme } from "../context/ThemeContext";
import { Spacing } from "../constants/Spacing";
import { buildTicketQrValue } from "../utils/ticket";

type TicketCodeProps = {
  bookingId?: string | null;
  bookingKey?: string | null;
};

/** Check-in QR. Always dark on white so scanners can read it. */
export function TicketQr({
  bookingId,
  bookingKey,
  size,
}: TicketCodeProps & { size: number }) {
  const [failed, setFailed] = useState(false);
  const pin = (bookingKey || "").toString().trim();

  if (failed || (!pin && !bookingId)) {
    return (
      <View style={[styles.fallback, { width: size, height: size }]}>
        <QrIcon size={size > 120 ? 48 : 28} color="#a1a1aa" />
        <Text style={styles.fallbackText}>
          {pin ? "Use your PIN" : "Loading ticket"}
        </Text>
      </View>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Check-in QR code"
    >
      <QRCode
        value={buildTicketQrValue(bookingId, pin)}
        size={size}
        backgroundColor="#ffffff"
        color="#18181b"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

/** Small QR beside the PIN, for use inside a booking card. */
export function BookingTicket({ bookingId, bookingKey }: TicketCodeProps) {
  const { colors } = useTheme();
  const pin = (bookingKey || "").toString().trim();

  return (
    <View style={styles.row}>
      <View style={[styles.qrCard, { borderColor: colors.border }]}>
        <TicketQr bookingId={bookingId} bookingKey={bookingKey} size={92} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          Booking PIN
        </Text>
        <Text style={[styles.pin, { color: colors.text }]}>
          {pin || "––––"}
        </Text>
        <Text style={[styles.label, { color: colors.textMuted }]}>
          Show either one at the counter
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 18 },
  rowText: { flex: 1, gap: 2 },
  qrCard: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    padding: Spacing.sm,
    borderRadius: Spacing.round.md,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  fallbackText: { color: "#71717a", fontSize: 12, textAlign: "center" },
  label: { fontSize: 13, lineHeight: 18 },
  pin: {
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: 4,
    fontVariant: ["tabular-nums"],
  },
});
