import React from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../context/ThemeContext";
import { AdminButton, webNoOutline } from "./AdminUI";

type AdminSheetProps = {
  visible: boolean;
  title: string;
  text?: string;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
  error?: string;
  input?: {
    label: string;
    value: string;
    onChange: (text: string) => void;
    placeholder?: string;
    multiline?: boolean;
    maxLength?: number;
  };
  onConfirm: () => void;
  onClose: () => void;
};

/** Bottom sheet that asks before anything a shop or customer will notice. */
export function AdminSheet({
  visible,
  title,
  text,
  confirmLabel,
  danger,
  busy,
  disabled,
  error,
  input,
  onConfirm,
  onClose,
}: AdminSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.fill}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          style={styles.scrim}
          onPress={close}
          accessibilityLabel="Close"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              paddingBottom: Math.max(insets.bottom, 12) + 12,
            },
          ]}
          accessibilityViewIsModal
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            bounces={false}
            showsVerticalScrollIndicator={false}
          >
            <Text
              style={[styles.title, { color: colors.text }]}
              accessibilityRole="header"
            >
              {title}
            </Text>
            {text ? (
              <Text style={[styles.text, { color: colors.textMuted }]}>
                {text}
              </Text>
            ) : null}
            {input ? (
              <View style={styles.field}>
                <Text style={[styles.label, { color: colors.text }]}>
                  {input.label}
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    input.multiline && styles.multiline,
                    webNoOutline,
                    {
                      color: colors.text,
                      backgroundColor: colors.background,
                      borderColor: colors.borderSoft,
                    },
                  ]}
                  value={input.value}
                  onChangeText={input.onChange}
                  placeholder={input.placeholder}
                  placeholderTextColor={colors.textMuted}
                  multiline={input.multiline}
                  maxLength={input.maxLength}
                  autoCorrect={Boolean(input.multiline)}
                  autoCapitalize={input.multiline ? "sentences" : "characters"}
                  accessibilityLabel={input.label}
                  editable={!busy}
                />
              </View>
            ) : null}
            {error ? (
              <Text
                style={[styles.error, { color: colors.statusDanger }]}
                accessibilityLiveRegion="polite"
              >
                {error}
              </Text>
            ) : null}
          </ScrollView>
          <View style={styles.actions}>
            <AdminButton
              label="Cancel"
              kind="plain"
              onPress={close}
              disabled={busy}
              style={styles.action}
            />
            <AdminButton
              label={confirmLabel}
              kind={danger ? "danger" : "primary"}
              onPress={onConfirm}
              busy={busy}
              disabled={disabled}
              style={styles.action}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  sheet: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "90%",
    alignSelf: "center",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 26,
  },
  title: { fontSize: 21, fontWeight: "700", letterSpacing: -0.3 },
  text: { fontSize: 15, lineHeight: 22, marginTop: 8 },
  field: { marginTop: 18 },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 8 },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  multiline: { minHeight: 96, textAlignVertical: "top" },
  error: { fontSize: 14, lineHeight: 20, marginTop: 12 },
  actions: { flexDirection: "row", gap: 10, marginTop: 22 },
  action: { flex: 1, paddingHorizontal: 12 },
});
