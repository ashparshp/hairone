import { Stack } from "expo-router";
import CrashScreen from "../components/CrashScreen";
import { AuthProvider, useAuth } from "../context/AuthContext";
import { BookingProvider } from "../context/BookingContext";
import { ToastProvider } from "../context/ToastContext";
import { ThemeProvider, useTheme } from "../context/ThemeContext";
import { LocationProvider } from "../context/LocationContext";
import { NotificationsProvider } from "../context/NotificationsContext";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { Platform } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { usePaymentRecovery } from "../hooks/usePaymentRecovery";
import { checkForAppUpdate } from "../utils/updates";

SplashScreen.preventAutoHideAsync();

// Shown in place of a blank screen if anything in the app breaks while drawing.
export const ErrorBoundary = CrashScreen;

// Logging in or out swaps the whole app, so the one fades into the other.
const SWAP = { animation: "fade" } as const;
// What opens on top comes in from the side.
const PAGE = {
  animation: Platform.OS === "ios" ? "default" : "slide_from_right",
} as const;

function AppContent() {
  const { isLoading } = useAuth();
  const { theme, colors } = useTheme();
  usePaymentRecovery();

  useEffect(() => {
    if (
      Platform.OS === "web" &&
      typeof window !== "undefined" &&
      window.localStorage.getItem("TEST_MODE")
    ) {
      SplashScreen.hideAsync().catch(() => {});
      return;
    }

    if (!isLoading) {
      // Drop native splash as soon as session is ready — no second JS splash
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => {
          checkForAppUpdate();
        });
    }
  }, [isLoading]);

  // Keep native splash up; don't mount a second React splash screen
  if (isLoading) {
    return null;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "none",
        }}
      >
        <Stack.Screen name="(auth)" options={SWAP} />
        <Stack.Screen name="(tabs)" options={SWAP} />
        <Stack.Screen name="salon" options={PAGE} />
        <Stack.Screen name="wallet" options={PAGE} />
        <Stack.Screen name="notifications" options={PAGE} />
        <Stack.Screen name="support/index" options={PAGE} />
        <Stack.Screen name="support/[id]" options={PAGE} />
        <Stack.Screen name="admin" options={SWAP} />
      </Stack>
      <StatusBar style={theme === "dark" ? "light" : "dark"} />
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <ToastProvider>
          <BookingProvider>
            <NotificationsProvider>
              <LocationProvider>
                <AppContent />
              </LocationProvider>
            </NotificationsProvider>
          </BookingProvider>
        </ToastProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
