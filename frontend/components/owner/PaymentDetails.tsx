import React, { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import {
  formatDate,
  formatRupees,
  type Settlement,
} from "../../utils/adminDisplay";
import {
  formatBookingDay,
  formatServices,
  getPrice,
} from "../../utils/bookingDisplay";
import {
  Button,
  Failed,
  Field,
  Group,
  InfoRow,
  ListSkeleton,
  Row,
  Section,
  useToneColor,
} from "../ui/Kit";
import {
  canSendReference,
  formatPeriod,
  getPaymentStatus,
  isPayout,
} from "./payments";

const FIRST_ROWS = 10;

type PaymentDetailsProps = {
  payment: Settlement;
  onClose: () => void;
};

/** One payment between HairOne and the shop, with the visits it is for. */
export function PaymentDetails({ payment, onClose }: PaymentDetailsProps) {
  const { colors } = useTheme();
  const toneColor = useToneColor();
  const insets = useSafeAreaInsets();
  const [details, setDetails] = useState<Settlement | null>(null);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);

  const paymentId = payment._id;
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/finance/settlements/${paymentId}`);
      setDetails(res.data);
    } catch (e) {
      console.log("Failed to fetch details", e);
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    load();
  }, [load]);

  const status = getPaymentStatus(payment);
  const mine = isPayout(payment);
  const bookings = details?.bookings || [];
  const visible = showAll ? bookings : bookings.slice(0, FIRST_ROWS);

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.page,
          {
            backgroundColor: colors.background,
            // On iOS the sheet starts below the status bar.
            paddingTop: Platform.OS === "ios" ? 8 : insets.top,
          },
        ]}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {mine ? "Payment to you" : "Payment to HairOne"}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            style={styles.close}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <X size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, 16) + 24,
          }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Text style={[styles.amount, { color: colors.text }]}>
              {formatRupees(payment.amount)}
            </Text>
            <Text style={[styles.status, { color: toneColor(status.tone) }]}>
              {status.label}
            </Text>
          </View>

          {canSendReference(payment) ? (
            <ReferenceForm paymentId={paymentId} onSent={onClose} />
          ) : null}
          {payment.status === "PAYMENT_SUBMITTED" ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              Thank you. We check your transfer and then mark this as paid.
            </Text>
          ) : null}

          {bookings.length ? (
            <Sums payment={payment} bookings={bookings} />
          ) : null}

          <Section title="Details" />
          <Group>
            <InfoRow label="Visits from" value={formatPeriod(payment)} />
            <InfoRow label="Billed on" value={formatDate(payment.createdAt)} />
            {payment.paymentReference ? (
              <InfoRow label="Your reference" value={payment.paymentReference} />
            ) : null}
            {payment.transactionId ? (
              <InfoRow label="Our reference" value={payment.transactionId} />
            ) : null}
            {payment.completedAt ? (
              <InfoRow label="Paid on" value={formatDate(payment.completedAt)} />
            ) : null}
          </Group>

          {loading ? (
            <View style={styles.loading}>
              <ListSkeleton rows={3} />
            </View>
          ) : !details ? (
            <Failed title="The visits did not load" onRetry={load} />
          ) : bookings.length ? (
            <>
              <Section title="Visits" right={String(bookings.length)} />
              <Group>
                {visible.map((booking: any) => (
                  <Row
                    key={booking._id}
                    title={formatServices(booking) || "Visit"}
                    subtitle={`${formatBookingDay(booking.date)}, ${booking.startTime}`}
                    value={formatRupees(getPrice(booking))}
                    valueNote={
                      booking.amountCollectedBy === "ADMIN"
                        ? "Paid online"
                        : "Paid at salon"
                    }
                  />
                ))}
              </Group>
              {visible.length < bookings.length ? (
                <Button
                  label={`Show all ${bookings.length}`}
                  kind="outline"
                  onPress={() => setShowAll(true)}
                  style={styles.more}
                />
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/**
 * The payment is the shop's share minus the cash it already holds. The cash is
 * worked back from the amount, so the lines always add up.
 */
function Sums({
  payment,
  bookings,
}: {
  payment: Settlement;
  bookings: any[];
}) {
  const share = bookings.reduce((sum, b) => sum + (b.barberNetRevenue || 0), 0);
  const taken = share - (isPayout(payment) ? payment.amount : -payment.amount);
  return (
    <Group>
      <InfoRow label="Your share of the visits" value={formatRupees(share)} />
      {Math.abs(taken) >= 0.01 ? (
        <InfoRow label="You already took" value={formatRupees(-taken)} />
      ) : null}
      <InfoRow
        label={isPayout(payment) ? "You get" : "You pay"}
        value={formatRupees(payment.amount)}
        strong
      />
    </Group>
  );
}

function ReferenceForm({
  paymentId,
  onSent,
}: {
  paymentId: string;
  onSent: () => void;
}) {
  const { showToast } = useToast();
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const send = async () => {
    const trimmed = reference.trim();
    if (trimmed.length < 4) {
      setError("Enter your bank or UPI reference, at least 4 characters");
      return;
    }
    setError("");
    setSending(true);
    try {
      const res = await api.post(`/finance/settlements/${paymentId}/pay`, {
        reference: trimmed,
      });
      onSent();
      showToast(
        res.data?.message || "Payment sent. We confirm it after checking.",
        "success",
      );
    } catch (e: any) {
      setError(e.response?.data?.message || "This was not saved. Try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.form}>
      <Field
        label="Reference of your transfer"
        hint="From your bank or UPI app, after you have paid."
        error={error}
        value={reference}
        onChangeText={(text) => {
          setReference(text);
          setError("");
        }}
        placeholder="UPI/REF1234"
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!sending}
      />
      <Button label="I have paid" busy={sending} onPress={send} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingLeft: 20,
    paddingRight: 8,
  },
  title: { flex: 1, fontSize: 18, fontWeight: "700" },
  close: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 },
  amount: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },
  status: { fontSize: 15, fontWeight: "600" },
  note: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 20,
    marginTop: -8,
    marginBottom: 20,
  },
  form: { gap: 14, paddingHorizontal: 20, paddingBottom: 24 },
  loading: { marginTop: 24 },
  more: { marginHorizontal: 20, marginTop: 12 },
});
