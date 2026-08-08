import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { AlertCircle, CheckCircle2, Percent } from "lucide-react-native";
import {
  AdminHeader,
  AdminScreen,
  AdminSectionLabel,
} from "../../components/admin/AdminUI";
import { Spacing } from "../../constants/Spacing";

type SaveState = "idle" | "saving" | "saved" | "error";

type PaymentsStatus = {
  connected: boolean;
  keyIdMasked?: string | null;
  mode?: "live" | "test" | null;
};

function SettingField({
  label,
  hint,
  value,
  onChangeText,
  placeholder,
  prefix,
}: {
  label: string;
  hint?: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  prefix?: React.ReactNode;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          {
            backgroundColor: colors.surfaceSoft,
            borderColor: colors.border,
          },
        ]}
      >
        {prefix}
        <TextInput
          style={[styles.input, { color: colors.text }]}
          value={value}
          onChangeText={onChangeText}
          keyboardType="numeric"
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
        />
      </View>
      {hint ? (
        <Text style={[styles.hint, { color: colors.textMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export default function AdminSettings() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveLabel, setSaveLabel] = useState("Save changes");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [adminCommission, setAdminCommission] = useState("");
  const [userDiscount, setUserDiscount] = useState("");
  const [maxCashBookings, setMaxCashBookings] = useState("");
  const [payments, setPayments] = useState<PaymentsStatus | null>(null);

  useEffect(() => {
    fetchConfig();
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const flashSaveState = (state: "saved" | "error", label: string) => {
    setSaveState(state);
    setSaveLabel(label);
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => {
      setSaveState("idle");
      setSaveLabel("Save changes");
    }, 2200);
  };

  const fetchConfig = async () => {
    try {
      const res = await api.get("/admin/config");
      if (res.data) {
        setAdminCommission(String(res.data.adminCommissionRate ?? ""));
        setUserDiscount(String(res.data.userDiscountRate ?? ""));
        setMaxCashBookings(String(res.data.maxCashBookingsPerMonth || 5));
        if (res.data.payments) {
          setPayments(res.data.payments);
        }
      }
    } catch {
      // Keep screen usable; values stay empty until retry.
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (saveState === "saving") return;

    const commission = parseFloat(adminCommission);
    const discount = parseFloat(userDiscount);

    if (
      Number.isFinite(commission) &&
      Number.isFinite(discount) &&
      discount > commission
    ) {
      flashSaveState("error", "Discount can’t exceed commission");
      return;
    }

    setSaveState("saving");
    setSaveLabel("Saving…");
    try {
      await api.put("/admin/config", {
        adminCommissionRate: commission,
        userDiscountRate: discount,
        maxCashBookingsPerMonth: parseInt(maxCashBookings, 10),
      });
      flashSaveState("saved", "Saved");
    } catch (e: any) {
      flashSaveState(
        "error",
        e.response?.data?.message || "Couldn’t save",
      );
    }
  };

  const buttonBg =
    saveState === "saved"
      ? colors.statusSuccess
      : saveState === "error"
        ? colors.statusDanger
        : colors.tint;

  const buttonTextColor =
    saveState === "saved" || saveState === "error"
      ? colors.white
      : colors.actionPrimaryText;

  if (loading) {
    return (
      <AdminScreen style={styles.center}>
        <ActivityIndicator color={colors.tint} />
      </AdminScreen>
    );
  }

  return (
    <AdminScreen style={styles.screen}>
      <AdminHeader
        title="System Settings"
        onBack={() => router.back()}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: 100 + insets.bottom },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <AdminSectionLabel>Rates</AdminSectionLabel>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <SettingField
            label="Admin commission"
            hint="Taken from the total booking price"
            value={adminCommission}
            onChangeText={setAdminCommission}
            placeholder="10"
            prefix={<Percent size={16} color={colors.textMuted} />}
          />
          <SettingField
            label="User discount"
            hint="Funded from commission — cannot exceed commission %"
            value={userDiscount}
            onChangeText={setUserDiscount}
            placeholder="0"
            prefix={<Percent size={16} color={colors.textMuted} />}
          />
        </View>

        <AdminSectionLabel>Limits</AdminSectionLabel>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <SettingField
            label="Max cash bookings / month"
            hint="Per user — helps reduce no-shows"
            value={maxCashBookings}
            onChangeText={setMaxCashBookings}
            placeholder="5"
            prefix={
              <Text style={[styles.hash, { color: colors.textMuted }]}>#</Text>
            }
          />
        </View>

        <AdminSectionLabel>Payments</AdminSectionLabel>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.paymentRow}>
            <View
              style={[
                styles.paymentIcon,
                {
                  backgroundColor: payments?.connected
                    ? colors.statusSuccessSoft
                    : colors.statusDangerSoft,
                },
              ]}
            >
              {payments?.connected ? (
                <CheckCircle2 size={20} color={colors.statusSuccess} />
              ) : (
                <AlertCircle size={20} color={colors.statusDanger} />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.paymentTitle, { color: colors.text }]}>
                Razorpay
              </Text>
              <Text
                style={[
                  styles.paymentStatus,
                  {
                    color: payments?.connected
                      ? colors.statusSuccess
                      : colors.statusDanger,
                  },
                ]}
              >
                {payments?.connected ? "Connected" : "Not connected"}
              </Text>
            </View>
            {payments?.connected && payments.mode ? (
              <View
                style={[
                  styles.modePill,
                  { backgroundColor: colors.surfaceSoft },
                ]}
              >
                <Text style={[styles.modeText, { color: colors.textMuted }]}>
                  {payments.mode}
                </Text>
              </View>
            ) : null}
          </View>

          {payments?.connected ? (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              Online checkout is enabled
              {payments.keyIdMasked ? ` · ${payments.keyIdMasked}` : ""}.
            </Text>
          ) : (
            <Text style={[styles.note, { color: colors.textMuted }]}>
              Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the backend
              environment, then restart the server.
            </Text>
          )}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={[
          styles.saveFab,
          {
            backgroundColor: buttonBg,
            bottom: Math.max(insets.bottom, 12) + 8,
            shadowColor: buttonBg,
          },
        ]}
        onPress={handleSave}
        disabled={saveState === "saving"}
        activeOpacity={0.9}
      >
        {saveState === "saving" ? (
          <ActivityIndicator color={buttonTextColor} />
        ) : (
          <View style={styles.saveInner}>
            {saveState === "saved" ? (
              <CheckCircle2 size={18} color={buttonTextColor} />
            ) : null}
            {saveState === "error" ? (
              <AlertCircle size={18} color={buttonTextColor} />
            ) : null}
            <Text style={[styles.saveText, { color: buttonTextColor }]}>
              {saveLabel}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
  },
  scroll: {
    paddingBottom: Spacing.xxl,
  },
  card: {
    borderWidth: 1,
    borderRadius: Spacing.round.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  field: {
    marginBottom: Spacing.lg,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: Spacing.sm,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: Spacing.lg,
    minHeight: 52,
    gap: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
    paddingVertical: Spacing.md,
  },
  hash: {
    fontSize: 16,
    fontWeight: "700",
  },
  hint: {
    fontSize: 12,
    marginTop: 6,
    lineHeight: 17,
  },
  note: {
    fontSize: 13,
    lineHeight: 20,
    marginTop: Spacing.md,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  paymentIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  paymentTitle: {
    fontSize: 16,
    fontWeight: "700",
  },
  paymentStatus: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  modePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  modeText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  saveFab: {
    position: "absolute",
    left: Spacing.xl,
    right: Spacing.xl,
    minHeight: 54,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 10,
  },
  saveInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  saveText: {
    fontSize: 16,
    fontWeight: "800",
  },
});
