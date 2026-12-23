import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import { usePathname, useRouter, useSegments } from "expo-router";
import { getServerFeatures, ServerFeatures } from "../services/features";
import {
  askPushPermission,
  clearShownMessages,
  getPushPermission,
  getTapTarget,
  onNewPushToken,
  onPushMessage,
  onPushTap,
  PushMessage,
  PushPermission,
  registerDevice,
} from "../services/notifications";
import { useAuth } from "./AuthContext";
import { useBooking } from "./BookingContext";

interface NotificationsContextType {
  /** null until the server has answered. */
  features: ServerFeatures | null;
  /** null until the phone has answered. */
  permission: PushPermission | null;
  /** Grows with every message, so an open list knows when to load again. */
  news: number;
  /** Looks again at the server and at the phone's settings. */
  refresh: () => void;
  /** Shows the phone's own question. */
  turnOn: () => Promise<PushPermission>;
}

const NotificationsContext = createContext<NotificationsContextType | null>(
  null,
);

const onReturn = (handle: () => void) => {
  const subscription = AppState.addEventListener("change", (state) => {
    if (state === "active") handle();
  });
  return () => subscription.remove();
};

export function NotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, token, isLoading, onboardingReady, needsOnboarding } =
    useAuth();
  const { fetchBookings } = useBooking();
  const router = useRouter();
  const pathname = usePathname();
  const group = useSegments()[0] as string | undefined;

  const [features, setFeatures] = useState<ServerFeatures | null>(null);
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [news, setNews] = useState(0);
  const [tapped, setTapped] = useState<PushMessage | null>(null);

  const userId = user?._id;
  const role = user?.role;

  const refresh = useCallback(() => {
    void getServerFeatures().then(setFeatures);
    void getPushPermission().then(setPermission);
  }, []);

  const turnOn = useCallback(async () => {
    const answer = await askPushPermission();
    setPermission(answer);
    return answer;
  }, []);

  // At the start, after a login, and on the way back from the phone's settings.
  useEffect(() => {
    if (!userId) return;
    refresh();
    return onReturn(refresh);
  }, [userId, refresh]);

  const previousUser = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (previousUser.current && previousUser.current !== userId) {
      clearShownMessages();
    }
    previousUser.current = userId;
  }, [userId]);

  const getsMessages =
    Boolean(features?.notifications) &&
    permission === "on" &&
    (role === "user" || role === "owner");

  useEffect(() => {
    if (!getsMessages || !token) return;
    const register = () => void registerDevice(token);
    register();
    // Does nothing once it has worked.
    const stopReturn = onReturn(register);
    const stopToken = onNewPushToken((device) => {
      void registerDevice(token, device);
    });
    return () => {
      stopReturn();
      stopToken();
    };
  }, [getsMessages, token]);

  useEffect(
    () =>
      onPushMessage(() => {
        setNews((count) => count + 1);
        void fetchBookings();
      }),
    [fetchBookings],
  );

  useEffect(() => onPushTap(setTapped), []);

  useEffect(() => {
    if (!tapped || isLoading || (user && !onboardingReady)) return;
    const target =
      user && !needsOnboarding ? getTapTarget(tapped, role) : null;
    // The first screen has to be there before another one opens on top of it.
    if (target && (!group || group === "(auth)")) return;

    setTapped(null);
    if (!target) return;
    setNews((count) => count + 1);
    void fetchBookings();
    if (target.startsWith("/(tabs)")) {
      // Back to the tabs below, instead of a second set of tabs on top.
      if (group === "(tabs)") router.navigate(target as any);
      else router.dismissTo(target as any);
    } else if (target.split("?")[0] === pathname) {
      router.replace(target as any);
    } else {
      router.push(target as any);
    }
  }, [
    tapped,
    isLoading,
    onboardingReady,
    needsOnboarding,
    user,
    role,
    group,
    pathname,
    router,
    fetchBookings,
  ]);

  const value = useMemo(
    () => ({ features, permission, news, refresh, turnOn }),
    [features, permission, news, refresh, turnOn],
  );

  return (
    <NotificationsContext.Provider value={value}>
      {children}
    </NotificationsContext.Provider>
  );
}

export const useNotifications = () => {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error(
      "useNotifications must be used within NotificationsProvider",
    );
  }
  return context;
};
