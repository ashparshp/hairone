import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { LogOut, Moon } from "lucide-react-native";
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
import { BottomBar, SwitchRow } from "../../components/ui/Kit";
import { AdminSheet } from "../../components/admin/AdminSheet";
import { afterSheet } from "../../components/ui/Sheet";
import { formatRupees, getErrorMessage } from "../../utils/adminDisplay";
import { formatPhone } from "../../utils/phone";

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

type Problem = { field: keyof Rates; text: string };

const getProblem = ({
  commission,
  discount,
  cash,
  walkIns,
}: Form): Problem | null => {
  const rate = toNumber(commission);
  const off = toNumber(discount);
  const limit = toNumber(cash);
  const least = walkIns === undefined ? 1 : 0;
  if (!(rate >= 0 && rate <= 100)) {
    return { field: "commission", text: "Commission must be from 0 to 100." };
  }
  if (!(off >= 0 && off <= 100)) {
    return { field: "discount", text: "Discount must be from 0 to 100." };
  }
  if (off > rate) {
    return {
      field: "discount",
      text: "The discount comes out of your commission, so it cannot be higher.",
    };
  }
  if (!(Number.isInteger(limit) && limit >= least && limit <= 100)) {
    return {
      field: "cash",
      text: `Pay at salon limit must be a whole number from ${least} to 100.`,
    };
  }
  return null;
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
  const problem = form ? getProblem(form) : null;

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
    wrong: problem?.field === key,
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
                    <SwitchRow
                      title="Commission on walk-ins"
                      text={
                        form.walkIns
                          ? "Shops pay it on walk-ins too"
                          : "Shops keep the full price of walk-ins"
                      }
                      value={form.walkIns}
                      onChange={(walkIns) =>
                        setForm((current) => current && { ...current, walkIns })
                      }
                    />
                  ) : null}
                </AdminGroup>
                {problem ? (
                  <Text
                    style={[styles.note, { color: colors.statusDanger }]}
                    accessibilityLiveRegion="polite"
                  >
                    {problem.text}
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
                    : "Add the Razorpay keys on the server"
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
                    ? "muted"
                    : payments.mode === "test"
                      ? "warning"
                      : "success"
                }
              />
            </AdminGroup>
          </AdminStates>

          <AdminSection title="This phone" />
          <AdminGroup>
            <SwitchRow
              icon={Moon}
              title="Dark mode"
              value={theme === "dark"}
              onChange={toggleTheme}
            />
          </AdminGroup>
          <AdminButton
            label="Log out"
            kind="outline"
            icon={LogOut}
            onPress={() => setAskLogout(true)}
            style={styles.logout}
          />
          <Text style={[styles.account, { color: colors.textMuted }]}>
            {[user?.name, formatPhone(user?.phone)].filter(Boolean).join(", ")}
          </Text>
        </ScrollView>

        {changed ? (
          <BottomBar>
            <View style={styles.actions}>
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
          </BottomBar>
        ) : null}
      </KeyboardAvoidingView>

      <AdminSheet
        visible={askLogout}
        title="Log out?"
        text="You will need a new code to log in again."
        confirmLabel="Log out"
        onConfirm={() => {
          setAskLogout(false);
          afterSheet(logout);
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
  wrong,
  onChange,
}: {
  label: string;
  hint: string;
  unit?: string;
  value: string;
  wrong: boolean;
  onChange: (text: string) => void;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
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
              borderColor: wrong
                ? colors.statusDanger
                : focused
                  ? colors.text
                  : colors.borderSoft,
            },
          ]}
        >
          <TextInput
            style={[styles.input, webNoOutline, { color: colors.text }]}
            value={value}
            onChangeText={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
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
  actions: { flexDirection: "row", gap: 10 },
  undo: { minWidth: 96 },
});
