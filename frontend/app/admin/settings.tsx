import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import {
  useAdminFetch,
  useLoadOnFocus,
} from "../../components/admin/AdminData";
import {
  AdminButton,
  AdminGroup,
  AdminHeader,
  AdminInfo,
  AdminRow,
  AdminScreen,
  AdminSection,
  AdminStates,
  webNoOutline,
} from "../../components/admin/AdminUI";
import { AdminSheet } from "../../components/admin/AdminSheet";
import { formatRupees, getErrorMessage } from "../../utils/adminDisplay";

type Rates = { commission: string; discount: string; cash: string };
// Missing when the server has no such setting.
type Form = Rates & { walkIns?: boolean };

const EXAMPLE = 500;

const toForm = (config: any): Form => ({
  commission: String(config?.adminCommissionRate ?? 10),
  discount: String(config?.userDiscountRate ?? 0),
  // Without the walk-in setting the server reads zero as 5.
  cash: String(
    (config?.chargeWalkIns === undefined
      ? config?.maxCashBookingsPerMonth || 5
      : config.maxCashBookingsPerMonth) ?? 5,
  ),
  walkIns: config?.chargeWalkIns,
});

const toNumber = (text: string) =>
  /^\d+(\.\d+)?$/.test(text.trim()) ? Number(text) : NaN;

const getProblem = ({ commission, discount, cash, walkIns }: Form) => {
  const rate = toNumber(commission);
  const off = toNumber(discount);
  const limit = toNumber(cash);
  const least = walkIns === undefined ? 1 : 0;
  if (!(rate >= 0 && rate <= 100)) return "Commission must be from 0 to 100.";
  if (!(off >= 0 && off <= 100)) return "Discount must be from 0 to 100.";
  if (off > rate) {
    return "The discount comes out of your commission, so it cannot be higher.";
  }
  if (!(Number.isInteger(limit) && limit >= least && limit <= 100)) {
    return `Pay at salon limit must be a whole number from ${least} to 100.`;
  }
  return "";
};

export default function AdminSettings() {
  const router = useRouter();
  const { colors, theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const config = useAdminFetch<any>("/admin/config", null);

  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [askLogout, setAskLogout] = useState(false);

  useLoadOnFocus(config.load);

  useEffect(() => {
    if (!config.data) return;
    const next = toForm(config.data);
    setSaved(next);
    // Do not wipe what is being typed when the screen reloads.
    setForm((current) => current ?? next);
  }, [config.data]);

  const changed =
    form && saved
      ? (Object.keys(form) as (keyof Form)[]).some(
          (key) => String(form[key]).trim() !== String(saved[key]),
        )
      : false;
  const problem = form ? getProblem(form) : "";

  const save = async () => {
    if (!form || problem) return;
    setSaving(true);
    try {
      await api.put("/admin/config", {
        adminCommissionRate: toNumber(form.commission),
        userDiscountRate: toNumber(form.discount),
        maxCashBookingsPerMonth: toNumber(form.cash),
        chargeWalkIns: form.walkIns,
      });
      const next: Form = {
        commission: String(toNumber(form.commission)),
        discount: String(toNumber(form.discount)),
        cash: String(toNumber(form.cash)),
        walkIns: form.walkIns,
      };
      setForm(next);
      setSaved(next);
      showToast("New bookings will use these rates");
    } catch (e) {
      showToast(getErrorMessage(e, "Your changes were not saved"), "error");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: keyof Rates) => ({
    value: form?.[key] || "",
    onChange: (text: string) =>
      setForm((current) => current && { ...current, [key]: text }),
  });

  const payments = config.data?.payments;

  return (
    <AdminScreen>
      <AdminHeader title="Settings" onBack={() => router.back()} />
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={insets.top + 56}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <AdminStates list={config}>
            {form ? (
              <>
                <View style={styles.first}>
                  <AdminSection title="Rates" />
                </View>
                <AdminGroup>
                  <NumberRow
                    label="Your commission"
                    hint={
                      form.walkIns === false
                        ? "Taken from each app booking"
                        : "Taken from each booking"
                    }
                    unit="%"
                    {...field("commission")}
                  />
                  <NumberRow
                    label="Customer discount"
                    hint="From your commission"
                    unit="%"
                    {...field("discount")}
                  />
                  <NumberRow
                    label="Pay at salon limit"
                    hint="Per customer, monthly"
                    {...field("cash")}
                  />
                  {form.walkIns !== undefined ? (
                    <AdminRow
                      title="Commission on walk-ins"
                      subtitle={
                        form.walkIns
                          ? "Shops pay it on walk-ins too"
                          : "Shops keep the full price of walk-ins"
                      }
                      right={
                        <Switch
                          value={form.walkIns}
                          onValueChange={(walkIns) =>
                            setForm((current) => current && { ...current, walkIns })
                          }
                          trackColor={{
                            false: colors.surfaceStrong,
                            true: colors.statusSuccess,
                          }}
                          thumbColor="#ffffff"
                          accessibilityLabel="Commission on walk-ins"
                        />
                      }
                    />
                  ) : null}
                </AdminGroup>
                {problem ? (
                  <Text
                    style={[styles.note, { color: colors.statusDanger }]}
                    accessibilityLiveRegion="polite"
                  >
                    {problem}
                  </Text>
                ) : (
                  <RateExample form={form} />
                )}
              </>
            ) : null}

            <AdminSection title="Online payments" />
            <AdminGroup>
              <AdminRow
                title="Razorpay"
                subtitle={
                  payments?.connected
                    ? payments.keyIdMasked
                    : "Add the Razorpay keys on the server to turn it on"
                }
                valueNote={
                  !payments?.connected
                    ? "Off"
                    : payments.mode === "test"
                      ? "Test mode"
                      : "On"
                }
                valueNoteTone={
                  !payments?.connected
                    ? "danger"
                    : payments.mode === "test"
                      ? "warning"
                      : "success"
                }
              />
            </AdminGroup>
          </AdminStates>

          <AdminSection title="This phone" />
          <AdminGroup>
            <AdminRow
              title="Dark mode"
              right={
                <Switch
                  value={theme === "dark"}
                  onValueChange={toggleTheme}
                  trackColor={{
                    false: colors.surfaceStrong,
                    true: colors.statusSuccess,
                  }}
                  thumbColor="#ffffff"
                  accessibilityLabel="Dark mode"
                />
              }
            />
          </AdminGroup>
          <AdminButton
            label="Log out"
            kind="dangerOutline"
            onPress={() => setAskLogout(true)}
            style={styles.logout}
          />
          <Text style={[styles.account, { color: colors.textMuted }]}>
            {[user?.name, user?.phone].filter(Boolean).join(", ")}
          </Text>
        </ScrollView>

        {changed ? (
          <View
            style={[
              styles.footer,
              {
                backgroundColor: colors.background,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <AdminButton
              label="Undo"
              kind="outline"
              onPress={() => setForm(saved)}
              disabled={saving}
              style={styles.undo}
            />
            <AdminButton
              label="Save changes"
              onPress={save}
              busy={saving}
              disabled={Boolean(problem)}
              style={styles.fill}
            />
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <AdminSheet
        visible={askLogout}
        title="Log out?"
        text="You will need a new code to sign in again."
        confirmLabel="Log out"
        danger
        onConfirm={() => {
          setAskLogout(false);
          logout();
        }}
        onClose={() => setAskLogout(false)}
      />
    </AdminScreen>
  );
}

function NumberRow({
  label,
  hint,
  unit,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  unit?: string;
  value: string;
  onChange: (text: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <AdminRow
      title={label}
      subtitle={hint}
      right={
        <View
          style={[
            styles.inputWrap,
            {
              backgroundColor: colors.background,
              borderColor: colors.borderSoft,
            },
          ]}
        >
          <TextInput
            style={[styles.input, webNoOutline, { color: colors.text }]}
            value={value}
            onChangeText={onChange}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxLength={5}
            accessibilityLabel={label}
          />
          {unit ? (
            <Text style={[styles.unit, { color: colors.textMuted }]}>
              {unit}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

/** What the rates mean in rupees, updated while typing. */
function RateExample({ form }: { form: Form }) {
  const commission = (EXAMPLE * toNumber(form.commission)) / 100;
  const discount = (EXAMPLE * toNumber(form.discount)) / 100;
  return (
    <>
      <AdminSection title={`On a ${formatRupees(EXAMPLE)} booking`} />
      <AdminGroup>
        <AdminInfo
          label="Customer pays"
          value={formatRupees(EXAMPLE - discount)}
        />
        <AdminInfo label="Shop gets" value={formatRupees(EXAMPLE - commission)} />
        <AdminInfo
          label="You keep"
          value={formatRupees(commission - discount)}
          strong
        />
      </AdminGroup>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { paddingBottom: 40 },
  first: { marginTop: -16 },
  note: {
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    width: 88,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 17,
    fontWeight: "600",
    textAlign: "right",
    paddingVertical: 8,
  },
  unit: { fontSize: 15, marginLeft: 4 },
  logout: { marginHorizontal: 20, marginTop: 16 },
  account: { fontSize: 13, textAlign: "center", marginTop: 14 },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  undo: { minWidth: 96 },
});
