import React, { useEffect } from "react";
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressProps = Omit<PressableProps, "style" | "children"> & {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Large surfaces move less than small ones. */
  scaleTo?: number;
  fadeTo?: number;
};

/** Something to press that gives way a little under the finger. */
export function Press({
  children,
  style,
  scaleTo = 0.97,
  fadeTo = 0.85,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: PressProps) {
  const down = useSharedValue(0);

  // A button that turns busy under the finger never hears that it was let go.
  useEffect(() => {
    if (disabled) down.value = withTiming(0, { duration: 160 });
  }, [disabled, down]);

  const motion = useAnimatedStyle(() => ({
    opacity: 1 - down.value * (1 - fadeTo),
    transform: [{ scale: 1 - down.value * (1 - scaleTo) }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        down.value = withTiming(1, { duration: 80 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.value = withTiming(0, { duration: 180 });
        onPressOut?.(e);
      }}
      style={[style, motion]}
    >
      {children}
    </AnimatedPressable>
  );
}
