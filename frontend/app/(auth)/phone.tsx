import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import PhoneNumberField from "../../components/auth/PhoneNumberField";
import { FadeInView } from "../../components/AnimatedViews";
import { Button, TextButton } from "../../components/ui/Kit";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import api from "../../services/api";
import { getErrorMessage } from "../../utils/adminDisplay";
import {
  normalizeIndianPhone,
  phoneProblem,
  typedPhone,
} from "../../utils/phone";

/** Everyone needs a number, so there is no way past this screen. */
export default function PhoneScreen() {
  const { phoneAdded, logout } = useAuth();
  const { colors } = useTheme();
  const [phone, setPhone] = useState("");
  const [refused, setRefused] = useState("");
  const [saving, setSaving] = useState(false);
  const number = normalizeIndianPhone(phone);

  const save = async () => {
    if (!number || saving) return;
    setSaving(true);
    try {
      const { data } = await api.put("/auth/phone", { phone: number });
      await phoneAdded(data);
    } catch (e) {
      setRefused(getErrorMessage(e, "Your number was not saved. Try again."));
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.fill, { backgroundColor: colors.background }]}
      edges={["top", "bottom"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.fill}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <FadeInView duration={380}>
            <Text
              style={[styles.title, { color: colors.text }]}
              accessibilityRole="header"
            >
              Add your mobile number
            </Text>
            <Text style={[styles.text, { color: colors.textMuted }]}>
              The salon calls this number if your booking changes.
            </Text>
            <PhoneNumberField
              value={phone}
              onChangeText={(text) => {
                setPhone(typedPhone(text));
                setRefused("");
              }}
              error={refused || phoneProblem(phone)}
              editable={!saving}
              autoFocus
              onSubmitEditing={save}
            />
            <Button
              label="Continue"
              onPress={save}
              busy={saving}
              disabled={!number}
              style={styles.button}
            />
            <TextButton
              label="Use another account"
              tone="muted"
              onPress={logout}
              disabled={saving}
              style={styles.other}
            />
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 24,
  },
  title: { fontSize: 28, fontWeight: "bold", letterSpacing: -0.4 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 28 },
  button: { marginTop: 16 },
  other: { alignSelf: "center", marginTop: 8 },
});
