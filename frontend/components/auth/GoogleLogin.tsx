import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { useVideoPlayer, VideoView } from "expo-video";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import api from "../../services/api";
import { askGoogle } from "../../services/google";
import { getErrorMessage } from "../../utils/adminDisplay";
import { Press } from "../ui/Press";
import { TextButton } from "../ui/Kit";

// The logo comes in during the first six seconds. The rest repeats.
const LOOP_FROM = 6;

const PRIVACY_URL = "https://ashparshp.github.io/hairone/privacy.html";

type Props = {
  onUsePhone?: () => void;
  /** Only while the server has a login for the store's reviewers. */
  onReview?: () => void;
};

export function GoogleLogin({ onUsePhone, onReview }: Props) {
  const { login } = useAuth();
  const { showToast } = useToast();
  const focused = useIsFocused();
  const [busy, setBusy] = useState(false);

  const player = useVideoPlayer(
    require("../../assets/videos/signin.mp4"),
    (video) => {
      video.muted = true;
      video.audioMixingMode = "mixWithOthers";
      video.play();
    },
  );

  useEffect(() => {
    const ended = player.addListener("playToEnd", () => {
      player.currentTime = LOOP_FROM;
      player.play();
    });
    return () => ended.remove();
  }, [player]);

  const signIn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const idToken = await askGoogle();
      if (!idToken) return;
      const { data } = await api.post("/auth/google", { idToken });
      await login(data.token, data.user);
    } catch (e) {
      showToast(
        getErrorMessage(e, "Google sign-in did not work. Try again."),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      {focused ? <StatusBar style="light" /> : null}
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls={false}
        accessible={false}
      />
      <SafeAreaView style={styles.content} edges={["bottom"]}>
        <Press
          onPress={signIn}
          disabled={busy}
          style={styles.button}
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
        >
          {busy ? <ActivityIndicator color="#18181b" /> : <GoogleMark />}
          <Text style={styles.label}>Continue with Google</Text>
        </Press>
        {onUsePhone ? (
          <TextButton label="Use phone number" onPress={onUsePhone} />
        ) : null}
        <Text style={styles.terms}>
          By continuing you agree to our{" "}
          <Text
            style={styles.link}
            accessibilityRole="link"
            onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)}
          >
            Privacy Policy
          </Text>
          {onReview ? (
            <>
              {"  ·  "}
              <Text
                style={styles.link}
                accessibilityRole="link"
                onPress={onReview}
              >
                App review
              </Text>
            </>
          ) : null}
        </Text>
      </SafeAreaView>
    </View>
  );
}

function GoogleMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  content: {
    flex: 1,
    justifyContent: "flex-end",
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingBottom: 20,
  },
  button: {
    height: 54,
    borderRadius: 14,
    backgroundColor: "#ffffff",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  label: { fontSize: 16, fontWeight: "600", color: "#18181b" },
  link: { textDecorationLine: "underline", color: "#e4e4e7" },
  terms: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    color: "#a1a1aa",
    marginTop: 14,
  },
});
