import React, { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import OtpCodeInput from "../../components/auth/OtpCodeInput";
import PhoneNumberField from "../../components/auth/PhoneNumberField";
import Logo from "../../components/Logo";
import { Button } from "../../components/ui/Kit";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { normalizeIndianPhone } from "../../utils/phone";

export default function LoginScreen() {
  const { login } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [loading, setLoading] = useState(false);

  const [resendIn, setResendIn] = useState(0);

  const verifyingRef = useRef(false);
  const phoneValid = Boolean(normalizeIndianPhone(phone));
  const canSubmit =
    !loading && (step === 1 ? phoneValid : otp.length === 4);

  useEffect(() => {
    if (step === 2 && otp.length === 4 && !loading && !verifyingRef.current) {
      handleLogin();
    }
  }, [otp, step]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const handlePhoneChange = (text: string) => {
    let digits = text.replace(/\D/g, "");
    // +91 is already shown — strip country/trunk prefix from paste, keep 10 digits.
    if (digits.length >= 12 && digits.startsWith("91")) {
      digits = digits.slice(2);
    } else if (digits.length >= 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    // Extra digits stay visible: cutting them could text a stranger.
    setPhone(digits.slice(0, 12));
  };

  const handleSendOtp = async () => {
    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
      showToast("Please enter a valid 10-digit mobile number", "error");
      return;
    }

    setPhone(normalized);
    setLoading(true);
    Keyboard.dismiss();

    try {
      await api.post("/auth/otp", { phone: normalized });
      setOtp("");
      setOtpError("");
      setStep(2);
      setResendIn(30);
    } catch (e: any) {
      console.log("OTP Error:", e);
      let msg = "Something went wrong.";
      if (e.response) msg = e.response.data.message || "Server Error";
      else if (e.request) msg = "Network Error.";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (otp.length !== 4 || verifyingRef.current) return;

    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
      showToast("Please enter a valid 10-digit mobile number", "error");
      setStep(1);
      return;
    }

    verifyingRef.current = true;
    setLoading(true);
    try {
      const res = await api.post("/auth/verify", { phone: normalized, otp });
      const { token, user } = res.data;
      await login(token, user);
    } catch (e: any) {
      console.log("Login Error", e);
      setOtp("");
      const msg = e.response?.data?.message || "Invalid OTP";
      if (typeof msg === "string" && msg.toLowerCase().includes("suspended")) {
        showToast(msg, "error");
        setStep(1);
      } else {
        setOtpError(String(msg));
      }
    } finally {
      setLoading(false);
      verifyingRef.current = false;
    }
  };

  const handleChangeNumber = () => {
    if (step !== 2 || loading) return;
    setStep(1);
    setOtp("");
    setOtpError("");
  };

  const shownPhone = `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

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
          <View style={styles.top}>
            {step === 1 ? (
              <View style={styles.logo}>
                <Logo width={LOGO_WIDTH} height={(LOGO_WIDTH * 200) / 512} />
              </View>
            ) : (
              <TouchableOpacity
                onPress={handleChangeNumber}
                disabled={loading}
                style={styles.back}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <ChevronLeft size={26} color={colors.text} />
              </TouchableOpacity>
            )}
          </View>

          <Text
            style={[styles.title, { color: colors.text }]}
            accessibilityRole="header"
          >
            {step === 1 ? "Log in or sign up" : "Enter the code"}
          </Text>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            {step === 1
              ? "We will send a 4-digit code to your phone."
              : `We sent 4 digits to ${shownPhone}.`}
          </Text>

          {step === 1 ? (
            <PhoneNumberField
              value={phone}
              onChangeText={handlePhoneChange}
              error={
                phone.length > 10
                  ? "This number is too long. Use 10 digits."
                  : undefined
              }
              editable={!loading}
              autoFocus
              onSubmitEditing={() => {
                if (phoneValid && !loading) handleSendOtp();
              }}
            />
          ) : (
            <OtpCodeInput
              value={otp}
              onChangeText={(text) => {
                setOtp(text);
                setOtpError("");
              }}
              error={otpError}
              editable={!loading}
            />
          )}

          <Button
            label="Continue"
            onPress={() => (step === 1 ? handleSendOtp() : handleLogin())}
            busy={loading}
            disabled={!canSubmit}
            style={styles.button}
          />

          {step === 2 ? (
            <View style={styles.links}>
              <TouchableOpacity
                onPress={handleSendOtp}
                disabled={loading || resendIn > 0}
                style={styles.link}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.linkText,
                    { color: resendIn > 0 ? colors.textMuted : colors.text },
                  ]}
                >
                  {resendIn > 0 ? `New code in ${resendIn}s` : "Send a new code"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleChangeNumber}
                disabled={loading}
                style={styles.link}
                accessibilityRole="button"
              >
                <Text style={[styles.linkText, { color: colors.text }]}>
                  Change number
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const LOGO_WIDTH = 150;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  // Same height on both steps, so the title does not jump.
  top: { height: 84, justifyContent: "center" },
  // The logo has some empty space of its own on the left.
  logo: { marginLeft: -3 },
  back: {
    width: 44,
    height: 44,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 28, fontWeight: "bold", letterSpacing: -0.4 },
  text: { fontSize: 15, lineHeight: 21, marginTop: 6, marginBottom: 28 },
  button: { marginTop: 16 },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: 16,
    marginTop: 8,
  },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: 15, fontWeight: "600" },
});
