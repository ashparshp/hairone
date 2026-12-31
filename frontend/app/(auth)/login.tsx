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
import { GoogleLogin } from "../../components/auth/GoogleLogin";
import OtpCodeInput from "../../components/auth/OtpCodeInput";
import PhoneNumberField from "../../components/auth/PhoneNumberField";
import Logo from "../../components/Logo";
import { Button, once, PRESSED, TextButton } from "../../components/ui/Kit";
import { FadeInView, SlideInView } from "../../components/AnimatedViews";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { getServerFeatures, ServerFeatures } from "../../services/features";
import { canUseGoogle } from "../../services/google";
import { normalizeIndianPhone, phoneProblem, typedPhone } from "../../utils/phone";

/** Google where the server and this build have it, else a code by text. */
export default function LoginScreen() {
  const [features, setFeatures] = useState<ServerFeatures | null>(null);
  const [byPhone, setByPhone] = useState(false);
  const [review, setReview] = useState(false);

  useEffect(() => {
    if (canUseGoogle) void getServerFeatures().then(setFeatures);
  }, []);

  const google = canUseGoogle && features?.googleLogin !== false;
  if (!google || byPhone) return <PhoneLogin />;
  if (review) return <PhoneLogin onLeaveReview={() => setReview(false)} />;
  return (
    <GoogleLogin
      onUsePhone={features?.otpLogin ? () => setByPhone(true) : undefined}
      onReview={features?.reviewLogin ? () => setReview(true) : undefined}
    />
  );
}

/**
 * With onLeaveReview it is the login of the store's reviewers: they have a
 * longer code already, and no text message is sent.
 */
function PhoneLogin({ onLeaveReview }: { onLeaveReview?: () => void }) {
  const review = Boolean(onLeaveReview);
  const codeLength = review ? 6 : 4;
  const { login } = useAuth();
  const { colors } = useTheme();
  const { showToast } = useToast();

  const [step, setStep] = useState<1 | 2>(1);
  const [seenCode, setSeenCode] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [loading, setLoading] = useState(false);

  const [resendIn, setResendIn] = useState(0);

  const verifyingRef = useRef(false);
  const phoneValid = Boolean(normalizeIndianPhone(phone));
  const phoneError = phoneProblem(phone);
  const canSubmit =
    !loading && (step === 1 ? phoneValid : otp.length === codeLength);

  useEffect(() => {
    if (
      step === 2 &&
      otp.length === codeLength &&
      !loading &&
      !verifyingRef.current
    ) {
      handleLogin();
    }
  }, [otp, step]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn(resendIn - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const handlePhoneChange = (text: string) => setPhone(typedPhone(text));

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
      setSeenCode(true);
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
    if (otp.length !== codeLength || verifyingRef.current) return;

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
      const msg = String(
        e.response?.data?.message ||
          "Could not check the code. Check your connection and try again.",
      );
      if (msg.toLowerCase().includes("suspended")) {
        showToast(msg, "error");
        setStep(1);
      } else {
        setOtpError(
          msg === "Invalid OTP" ? "That code is not right. Try again." : msg,
        );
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
          <FadeInView duration={380}>
            <View style={styles.top}>
              {step === 1 && !review ? (
                <View style={styles.logo}>
                  <Logo width={LOGO_WIDTH} height={(LOGO_WIDTH * 200) / 512} />
                </View>
              ) : (
                <TouchableOpacity
                  onPress={once(
                    step === 1 && onLeaveReview
                      ? onLeaveReview
                      : handleChangeNumber,
                  )}
                  disabled={loading}
                  style={styles.back}
                  activeOpacity={PRESSED}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <ChevronLeft size={26} color={colors.text} />
                </TouchableOpacity>
              )}
            </View>

            <SlideInView
              key={step}
              from={step === 2 ? "right" : seenCode ? "left" : "none"}
            >
              <Text
                style={[styles.title, { color: colors.text }]}
                accessibilityRole="header"
              >
                {step === 2
                  ? "Enter the code"
                  : review
                    ? "App review"
                    : "Log in or sign up"}
              </Text>
              <Text style={[styles.text, { color: colors.textMuted }]}>
                {review
                  ? step === 1
                    ? "Enter the phone number from the review notes."
                    : "Enter the 6-digit code from the review notes."
                  : step === 1
                    ? "We will send a 4-digit code to your phone."
                    : `We sent 4 digits to ${shownPhone}.`}
              </Text>

              {step === 1 ? (
                <PhoneNumberField
                  value={phone}
                  onChangeText={handlePhoneChange}
                  error={phoneError}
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
                  length={codeLength}
                />
              )}

              <Button
                label="Continue"
                onPress={() => (step === 1 ? handleSendOtp() : handleLogin())}
                busy={loading}
                disabled={!canSubmit}
                style={styles.button}
              />

              {step === 2 && !review ? (
                <View style={styles.links}>
                  <TextButton
                    label={
                      resendIn > 0 ? `New code in ${resendIn}s` : "Send a new code"
                    }
                    onPress={handleSendOtp}
                    disabled={loading || resendIn > 0}
                  />
                  <TextButton
                    label="Change number"
                    onPress={handleChangeNumber}
                    disabled={loading}
                  />
                </View>
              ) : null}
            </SlideInView>
          </FadeInView>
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
});
