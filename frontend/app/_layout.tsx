import { Stack } from "expo-router";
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
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="salon" />
        <Stack.Screen name="wallet" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="support/index" />
        <Stack.Screen name="support/[id]" />
        <Stack.Screen name="admin" />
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
