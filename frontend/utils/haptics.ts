import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/** A light tick when a choice changes. */
export const tick = () => {
  if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
};

/** Felt once when something important went through. */
export const done = () => {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
    () => {},
  );
};
