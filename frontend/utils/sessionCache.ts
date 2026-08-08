import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const SESSION_KEY = "hairone_session_v1";

export type SessionCache = {
  token: string;
  user: any;
  onboardingSkipped?: boolean;
};

export async function readSessionCache(): Promise<SessionCache | null> {
  try {
    const raw =
      Platform.OS === "web"
        ? localStorage.getItem(SESSION_KEY)
        : await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token || !parsed?.user) return null;
    return parsed as SessionCache;
  } catch {
    return null;
  }
}

export async function writeSessionCache(session: SessionCache): Promise<void> {
  const raw = JSON.stringify(session);
  if (Platform.OS === "web") {
    localStorage.setItem(SESSION_KEY, raw);
    localStorage.setItem("token", session.token);
    localStorage.setItem("user", JSON.stringify(session.user));
    return;
  }
  // One primary write; keep legacy keys in parallel for older paths
  await Promise.all([
    SecureStore.setItemAsync(SESSION_KEY, raw),
    SecureStore.setItemAsync("token", session.token),
    SecureStore.setItemAsync("user", JSON.stringify(session.user)),
  ]);
}

export async function clearSessionCache(): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return;
  }
  await Promise.all([
    SecureStore.deleteItemAsync(SESSION_KEY),
    SecureStore.deleteItemAsync("token"),
    SecureStore.deleteItemAsync("user"),
  ]);
}
