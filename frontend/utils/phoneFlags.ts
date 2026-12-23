import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/** Small things this phone remembers. Never fails: losing one does no harm. */
export async function readFlag(key: string): Promise<string | null> {
  try {
    return Platform.OS === "web"
      ? localStorage.getItem(key)
      : await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function removeFlag(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  } catch {
    // It stays, which readers have to expect anyway.
  }
}

export async function writeFlag(key: string, value = "true"): Promise<void> {
  try {
    if (Platform.OS === "web") localStorage.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // Asked or shown once more, nothing worse.
  }
}
