import React, { useEffect } from "react";
import { Platform, Pressable, StyleSheet, Text } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, CheckCircle2, Info } from "lucide-react-native";
import { DarkColors, LightColors } from "../constants/Colors";
import { useTheme } from "../context/ThemeContext";
import { EASE_OUT, PopIn } from "./AnimatedViews";

export type ToastType = "success" | "error" | "info";

/** How long the way out takes. */
export const TOAST_OUT = 200;

const ICONS = { success: CheckCircle2, error: AlertCircle, info: Info };

type ToastProps = {
  message: string;
  type: ToastType;
  leaving: boolean;
  onPress: () => void;
};

/** Drops in from the top with a soft bounce, then the icon pops. */
export function Toast({ message, type, leaving, onPress }: ToastProps) {
  const { theme, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const drop = useSharedValue(0); // goes a little past 1 and comes back
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (leaving) {
      drop.value = withTiming(0.4, { duration: TOAST_OUT, easing: EASE_OUT });
      opacity.value = withTiming(0, { duration: TOAST_OUT });
      return;
    }
    drop.value = withSpring(1, { damping: 12, stiffness: 190, mass: 0.8 });
    opacity.value = withTiming(1, { duration: 140 });
  }, [leaving, drop, opacity]);

  const motion = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: (drop.value - 1) * 72 },
      { scale: 0.86 + drop.value * 0.14 },
    ],
  }));

  const Icon = ICONS[type];
  // It is dark on a light page and light on a dark one, so are its colours.
  const other = theme === "dark" ? LightColors : DarkColors;
  const accent = {
    success: other.statusSuccess,
    error: other.statusDanger,
    info: other.textMuted,
  }[type];

  return (
    <Animated.View
      pointerEvents={leaving ? "none" : "box-none"}
      style={[styles.wrap, { top: insets.top + 8 }, motion]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={message}
        accessibilityHint="Tap to close"
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          { backgroundColor: colors.buttonBackground },
          Platform.select({
            android: { elevation: 6 },
            default: {
              shadowColor: colors.shadow,
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.14,
              shadowRadius: 18,
            },
          }),
        ]}
      >
        <PopIn delay={130}>
          <Icon size={22} color={accent} />
        </PopIn>
        <Text style={[styles.message, { color: colors.buttonText }]} numberOfLines={5}>
          {message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 20,
    right: 20,
    zIndex: 9999,
    alignItems: "center",
  },
  // As wide as its words, up to the width of the page.
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    maxWidth: "100%",
    minHeight: 50,
    paddingVertical: 13,
    paddingLeft: 16,
    paddingRight: 20,
    borderRadius: 25,
  },
  message: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" },
});
