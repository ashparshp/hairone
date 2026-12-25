import type { ErrorBoundaryProps } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from "react-native";

/**
 * It takes the place of the whole app, theme included, so it follows the
 * phone's own light or dark setting.
 */
export default function CrashScreen({ retry }: ErrorBoundaryProps) {
  const dark = useColorScheme() === "dark";
  const ink = dark ? "#ffffff" : "#18181b";
  const paper = dark ? "#000000" : "#ffffff";

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: paper }]}>
      <Text style={[styles.title, { color: ink }]}>Something went wrong</Text>
      <Text style={styles.text}>Your bookings are safe. Please try again.</Text>
      <TouchableOpacity
        accessibilityRole="button"
        style={[styles.button, { backgroundColor: ink }]}
        onPress={retry}
      >
        <Text style={[styles.label, { color: paper }]}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: "700", textAlign: "center" },
  text: { fontSize: 15, color: "#71717a", textAlign: "center" },
  button: {
    marginTop: 12,
    minHeight: 48,
    paddingHorizontal: 32,
    borderRadius: 24,
    justifyContent: "center",
  },
  label: { fontSize: 16, fontWeight: "600" },
});
